"""Draw whole the NextBrain structures whose segmentation of one brain breaks into pieces.

A structure thinner than a voxel cannot survive one label per voxel. Its atlas probability has a whole
surface at the scan's resolution, and NextBrain has already registered that atlas to this brain. Each
vertex is carried through the inverse of that map, so the surface stays whole. It is taken where, on
every side drawn, the fitted surface is whole and large enough to draw, and it and the segmentation
lie close to each other. Left and right take it together, so that a difference between them is never
one of method.

The structures named in `tissue_labels` take the surface of SuperSynth's segmentation of the same scan
instead, on both sides, broken or not: NextBrain's atlas holds too little of them to be fitted.

Every other structure keeps its segmentation.

Needs the work directory of scripts/segment_nextbrain.py: SuperSynth's segmentation, NextBrain's
labels of each side and its registration (`warp.<side>.npz`). A work directory made before the
registration was saved takes it from another run of the same scan (`--registration`).
"""

import argparse
import json
import os
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import trimesh
import yaml
from nibabel.affines import apply_affine
from scipy import ndimage
from scipy.spatial import cKDTree
from skimage.measure import marching_cubes

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.labels import nextbrain, whole_shapes
from brain_model.labels.volumes import LabelGrid
from brain_model.sources import ROOT, read_config, replace_sources, sha256
from brain_model.surfaces.geometry import (
    box_affine,
    extract_structure,
    label_boxes,
    smooth_display,
)
from segment_nextbrain import (
    ATLAS,
    BUILD_STAMP,
    CACHE,
    CITATION,
    LICENSE,
    REGISTRATION,
    SUPERSYNTH,
)

ATLAS_SPACING_MM = 0.2
FWHM_PER_SIGMA = 2 * np.sqrt(2 * np.log(2))
# A vertex is placed once its atlas position is this close to the one asked for.
CONVERGED_MM = 0.005


def atlas_files(freesurfer):
    """Each left label's probability file: segment_fireants.py reads them in its label table's order."""
    table = yaml.safe_load(
        (freesurfer / "python/packages/ERC_bayesian_segmentation/data_simplified"
         / "atlas_names_and_labels.yaml").read_text(encoding="utf-8")
    )["Atlas Names and Labels"]
    return {
        label: ATLAS["path"] / f"label_{position:03d}.npz"
        for position, entry in enumerate(table, 1)
        for label in entry.values()
    }


def read_probability(path, size, fwhm_mm):
    """A structure's atlas probability at the scan's resolution, its corner, and its expected volume."""
    with np.load(path) as sparse:
        voxels = np.stack(np.unravel_index(sparse["row"], size))
        corner = voxels.min(axis=1) - 8
        probability = np.zeros(voxels.max(axis=1) - corner + 9, np.float32)
        probability[tuple(voxels - corner[:, None])] = sparse["data"]
    sigma = fwhm_mm / FWHM_PER_SIGMA / ATLAS_SPACING_MM
    blurred = ndimage.gaussian_filter(probability, sigma, truncate=3)
    return blurred, corner, float(probability.sum())


def enclosing_level(probability, voxels):
    """The level whose isosurface encloses this many voxels."""
    ranked = np.sort(probability[probability > 0])[::-1]
    return float(ranked[min(int(voxels), len(ranked) - 1)])


def atlas_surface(probability, corner, level):
    """The isosurface in atlas voxels. Meshed on a coarser lattice, thin parts drop out."""
    vertices, faces, _, _ = marching_cubes(probability, level, allow_degenerate=False)
    return trimesh.Trimesh(vertices + corner, faces, process=False)


def inside_level(probability, corner, level):
    """A test of which atlas points lie within the surface drawn at this level."""
    return lambda points: (
        ndimage.map_coordinates(probability, (points - corner).T, order=1, cval=0) >= level
    )


class Registration:
    """NextBrain's map from one side of a brain to the atlas, and its inverse."""

    def __init__(self, path):
        with np.load(path) as warp:
            self.field = warp["field"].astype(np.float64)
            self.matrix = warp["T"].astype(np.float64)
            self.half = (warp["atlas_size"] - 1) / 2
            self.voxel_to_scanner = warp["aff"]
            coordinates, scanner = warp["check"].astype(np.float64), warp["aff_r"]
        self._verify(coordinates, scanner)

    def _verify(self, coordinates, voxel_to_scanner):
        """The coordinates segment_fireants.py resampled the atlas at, every 20th voxel."""
        voxels = np.argwhere(np.ones(coordinates.shape[:3], bool)) * 20
        points = apply_affine(np.linalg.inv(self.voxel_to_scanner) @ voxel_to_scanner, voxels)
        inside = np.all((points >= 0) & (points <= np.array(self.field.shape[:3]) - 1), axis=1)
        mapped = self.atlas_voxels(points[inside]) / self.half - 1
        if np.abs(mapped - coordinates.reshape(-1, 3)[inside]).max() > 1e-3:
            raise ValueError("The saved registration is not the one NextBrain resampled with.")

    def atlas_voxels(self, voxels):
        normalized = np.column_stack([
            ndimage.map_coordinates(self.field[..., axis], voxels.T, order=1, mode="nearest")
            for axis in range(3)
        ])
        return (apply_affine(self.matrix, normalized) + 1) * self.half

    def atlas_of_scanner(self, points):
        return self.atlas_voxels(apply_affine(np.linalg.inv(self.voxel_to_scanner), points))

    def _jacobian(self, voxels, step=0.05):
        return np.stack([
            (self.atlas_voxels(voxels + step * axis) - self.atlas_voxels(voxels - step * axis))
            / (2 * step)
            for axis in np.eye(3)
        ], axis=-1)

    def _newton(self, voxels, targets):
        """Damped Newton on the piecewise trilinear map: a step is kept only where it helps."""
        residual = self.atlas_voxels(voxels) - targets
        error = np.linalg.norm(residual, axis=1)
        for _ in range(60):
            open_ = np.flatnonzero(error * ATLAS_SPACING_MM > CONVERGED_MM)
            if not len(open_):
                break
            step = np.linalg.solve(
                self._jacobian(voxels[open_]) + 1e-6 * np.eye(3), residual[open_][..., None]
            )[..., 0]
            step /= np.maximum(1, np.linalg.norm(step, axis=1))[:, None]
            for damping in (1, 0.5, 0.25, 0.1):
                trial = voxels[open_] - damping * step
                moved = self.atlas_voxels(trial) - targets[open_]
                better = np.linalg.norm(moved, axis=1) < error[open_]
                kept = open_[better]
                voxels[kept], residual[kept] = trial[better], moved[better]
                error[kept] = np.linalg.norm(moved[better], axis=1)
                open_, step = open_[~better], step[~better]
                if not len(open_):
                    break
        return voxels, error

    def scanner_of_atlas(self, targets):
        """Where the atlas points lie in the brain, in scanner RAS millimetres."""
        grid = np.argwhere(np.ones(self.field.shape[:3], bool)).astype(np.float64)
        mapped = (apply_affine(self.matrix, self.field.reshape(-1, 3)) + 1) * self.half
        near = np.all(
            (mapped > targets.min(axis=0) - 25) & (mapped < targets.max(axis=0) + 25), axis=1
        )
        grid, tree = grid[near], cKDTree(mapped[near])
        voxels, error = self._newton(grid[tree.query(targets)[1]], targets)
        stuck = np.flatnonzero(error * ATLAS_SPACING_MM > CONVERGED_MM)
        if len(stuck):
            # A kink of the map stopped the step: start again from the 40 nearest grid points.
            starts = grid[tree.query(targets[stuck], k=40)[1]].reshape(-1, 3)
            retried, errors = self._newton(starts, np.repeat(targets[stuck], 40, axis=0))
            best = np.arange(len(stuck)) * 40 + errors.reshape(-1, 40).argmin(axis=1)
            voxels[stuck], error[stuck] = retried[best], errors[best]
        if (error * ATLAS_SPACING_MM > 10 * CONVERGED_MM).any():
            raise ValueError("The registration has no inverse at some vertices.")
        turned = np.linalg.det(self._jacobian(voxels))
        if (turned * np.sign(np.median(turned)) <= 0).any():
            raise ValueError("The registration folds at some vertices.")
        return apply_affine(self.voxel_to_scanner, voxels)


class Segmentation:
    """One side as segment_fireants.py wrote it. The joined volume snaps it to another lattice, up to
    0.2 mm off along each axis, which is a fifth of the distance the agreement is judged on."""

    def __init__(self, path):
        image = nib.load(path)
        self.labels = np.asarray(image.dataobj).astype(np.int32)
        self.voxel_to_scanner = image.affine

    def points_of(self, label):
        return apply_affine(self.voxel_to_scanner, np.argwhere(self.labels == label))


def solid_points(mesh, inside, step_mm):
    """The points of a lattice that are inside the fitted solid."""
    axes = [np.arange(a, b + step_mm, step_mm) for a, b in zip(*mesh.bounds)]
    points = np.stack(np.meshgrid(*axes, indexing="ij"), axis=-1).reshape(-1, 3)
    return points[inside(points)]


def agreement(segmented, mesh, inside, distance_mm):
    """The share of the segmentation this close to the fitted solid, and of the solid to it.

    Both ways: a solid grown past its segmentation still lies close to all of it.
    """
    near_solid = inside(segmented) | (cKDTree(mesh.vertices).query(segmented)[0] <= distance_mm)
    near_segmented = cKDTree(segmented).query(solid_points(mesh, inside, 0.25))[0] <= distance_mm
    return float(near_solid.mean()), float(near_segmented.mean())


def published_surface(grid, box, label, smoothing):
    crop, local = grid.labels[box], box_affine(grid.voxel_to_surface, box)
    return smooth_display(extract_structure(crop, label, local), crop == label, local, smoothing)


def tissue_side(tissue, tissue_label, grid, label, smoothing, rule):
    """One side's surface from the tissue segmentation, and what it measured.

    Refused by an error, not passed over: the configuration says this structure is drawn from it.
    """
    mesh = published_surface(tissue, label_boxes(tissue.labels)[tissue_label], tissue_label, smoothing)
    pieces, main = whole_shapes.main_piece(mesh)
    if main < rule["minimum_main_piece"]:
        raise ValueError(f"Tissue label {tissue_label} breaks into pieces")
    labelled = apply_affine(grid.voxel_to_surface, np.argwhere(grid.labels == label))
    held = apply_affine(np.linalg.inv(tissue.voxel_to_surface), labelled)
    spacing = np.linalg.norm(tissue.voxel_to_surface[:3, :3], axis=0)
    distance = ndimage.distance_transform_edt(tissue.labels != tissue_label, sampling=spacing)
    near = ndimage.map_coordinates(distance, held.T, order=1, mode="nearest")
    covered = float(np.mean(near <= rule["agreement_distance_mm"]))
    if covered < rule["minimum_agreement"]:
        raise ValueError(f"Tissue label {tissue_label} lies away from its label, {label}")
    held = apply_affine(tissue.voxel_to_surface, np.argwhere(tissue.labels == tissue_label))
    close = float(np.mean(cKDTree(labelled).query(held)[0] <= rule["agreement_distance_mm"]))
    if close < rule["minimum_shape_on_label"]:
        raise ValueError(f"Most of tissue label {tissue_label} lies away from its label, {label}")
    return mesh, {
        "drawn_pieces": pieces,
        "drawn_main_piece": main,
        "drawn_volume_mm3": float(mesh.volume),
        "segmentation_near_shape": covered,
        "shape_near_segmentation": close,
    }


def fit_side(registration, segmentation, label, atlas, inside_atlas, rule, minimum_volume_mm3):
    """One side's fitted surface, what it measured, and why it is refused (None when it is not)."""
    mesh = trimesh.Trimesh(
        registration.scanner_of_atlas(atlas.vertices), atlas.faces, process=False
    )
    if mesh.volume < 0:
        mesh.invert()
    inside = lambda points: inside_atlas(registration.atlas_of_scanner(points))
    pieces, main = whole_shapes.main_piece(mesh)
    covered, close = agreement(
        segmentation.points_of(label), mesh, inside, rule["agreement_distance_mm"]
    )
    refusal = None
    if main < rule["minimum_main_piece"]:
        refusal = "broken once fitted"
    elif mesh.volume < minimum_volume_mm3:
        refusal = "too small to draw"
    elif min(covered, close) < rule["minimum_agreement"]:
        refusal = "too far from its segmentation"
    return mesh, {
        "drawn_pieces": pieces,
        "drawn_main_piece": main,
        "drawn_volume_mm3": float(mesh.volume),
        "segmentation_near_shape": covered,
        "shape_near_segmentation": close,
    }, refusal


def read_tissue(config, work):
    """SuperSynth's labels, in surface RAS."""
    image = nib.load(work / "SuperSynth/segmentation.mgz")
    return LabelGrid(
        np.asarray(image.dataobj).astype(np.int32),
        nextbrain.scanner_to_surface(config) @ image.affine,
        [float(size) for size in image.header.get_zooms()[:3]],
    )


def fit(config, freesurfer, work, registration):
    """Each broken structure's record, and the surfaces of those drawn whole, in scanner RAS."""
    settings = config[nextbrain.ATLAS_ID]
    rule = settings["whole_shapes"]
    grid, table = nextbrain.drawn(config, *nextbrain.load(config))
    tissue = read_tissue(config, work)
    smoothing = config["structures"]["smoothing"]
    files = atlas_files(freesurfer)
    size = np.load(ATLAS["path"] / "size.npy")
    to_scanner = np.linalg.inv(nextbrain.scanner_to_surface(config))
    sides = {
        side: (Registration(registration / REGISTRATION.format(side=side)),
               Segmentation(work / f"seg.{side}.nii.gz"))
        for side in ("left", "right")
    }
    boxes = label_boxes(grid.labels)
    meshed = nextbrain.meshed_indices(grid, table, settings["minimum_mesh_volume_mm3"])

    def fit_atlas(atlas_label, pair):
        probability, corner, expected = read_probability(
            files[atlas_label], size, rule["blur_fwhm_mm"]
        )
        level = enclosing_level(probability, expected)
        surface = atlas_surface(probability, corner, level)
        inside = inside_level(probability, corner, level)
        return {
            label: fit_side(
                *sides[nextbrain.hemisphere_of(label)], atlas_label, surface, inside, rule,
                settings["minimum_mesh_volume_mm3"],
            )
            for label in pair
        }

    records, arrays = [], {}
    for atlas_label in sorted({label % nextbrain.HEMISPHERE_OFFSET for label in meshed}):
        pair = [label for label in (atlas_label, nextbrain.partner_of(atlas_label)) if label in meshed]
        segmented = {
            label: whole_shapes.main_piece(
                published_surface(grid, boxes[label], label, smoothing)
            )
            for label in pair
        }
        broken = [label for label in pair if segmented[label][1] < rule["minimum_main_piece"]]
        if atlas_label in rule["tissue_labels"]:
            for label, tissue_label in zip(pair, rule["tissue_labels"][atlas_label], strict=True):
                mesh, measured = tissue_side(tissue, tissue_label, grid, label, smoothing, rule)
                pieces, main = segmented[label]
                records.append({"label": label, "name": table[label][0], "segmented_pieces": pieces,
                                "segmented_main_piece": main, "method": "tissue", **measured})
                arrays[f"vertices_{label}"] = apply_affine(to_scanner, mesh.vertices).astype(np.float32)
                arrays[f"faces_{label}"] = mesh.faces.astype(np.int32)
            continue
        if not broken:
            continue
        # A merged label has no single atlas probability, so it is not in the atlas's files.
        fitted = fit_atlas(atlas_label, pair) if atlas_label in files else {}
        refusals = {label: refusal for label, (*_, refusal) in fitted.items() if refusal}
        for label in pair:
            pieces, main = segmented[label]
            record = {"label": label, "name": table[label][0], "segmented_pieces": pieces,
                      "segmented_main_piece": main}
            if fitted and not refusals:
                mesh, measured, _ = fitted[label]
                record.update(method="atlas", **measured)
                arrays[f"vertices_{label}"] = mesh.vertices.astype(np.float32)
                arrays[f"faces_{label}"] = mesh.faces.astype(np.int32)
            elif label in broken:
                record["kept"] = refusals or "no atlas probability"
            else:
                continue
            records.append(record)
    return records, arrays


def record_source(config, output, registration):
    volume, _ = nextbrain.paths(config)
    replace_sources([(output, {
        "anatomy": config["anatomy"]["id"],
        "optional": True,
        "derived_from": [
            {"path": volume.relative_to(ROOT).as_posix(), "sha256": sha256(volume)},
            {"url": SUPERSYNTH["url"], "sha256": SUPERSYNTH["sha256"]},
            {"url": ATLAS["url"], "sha256": ATLAS["sha256"],
             "extracted_tree_sha256": ATLAS["tree_sha256"]},
        ],
        "procedure": (
            "scripts/fit_whole_shapes.py: the atlas surface of each structure whose labels break into "
            "pieces, carried through the inverse of NextBrain's registration, and SuperSynth's "
            "surface of the `tissue_labels`"
        ),
        "rule": whole_shapes.rule(config),
        "registration_build": (registration / BUILD_STAMP).read_text(encoding="utf-8").strip(),
        "citation": CITATION,
        "license": LICENSE,
    })])


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anatomy", required=True)
    parser.add_argument("--work", type=Path, help="default: data/cache/nextbrain-seg-<anatomy>")
    parser.add_argument("--registration", type=Path,
                        help="the directory of the registration and its build-stamp.txt; default: --work")
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")))
    parser.add_argument("--record", action="store_true", help="add the result to data/sources.json")
    arguments = parser.parse_args()
    config = read_config(arguments.anatomy)
    work = arguments.work or CACHE / f"nextbrain-seg-{arguments.anatomy}"
    registration = arguments.registration or work
    records, arrays = fit(config, arguments.freesurfer, work, registration)
    drawn = [record for record in records if "kept" not in record]
    for record in records:
        print(json.dumps(record))
    output = whole_shapes.path(config)
    np.savez_compressed(output, records=np.array(json.dumps(drawn)), **arrays)
    triangles = sum(len(array) for name, array in arrays.items() if name.startswith("faces_"))
    whole = config[nextbrain.ATLAS_ID]["whole_shapes"]["minimum_main_piece"]
    broken = [record for record in records if record["segmented_main_piece"] < whole]
    counts = {method: sum(record["method"] == method for record in drawn)
              for method in ("tissue", "atlas")}
    print(f"{len(broken)} broken structures, {sum('kept' in record for record in broken)} left; "
          f"drawn {counts} ({triangles:,} triangles) in {output.relative_to(ROOT)}")
    if arguments.record:
        record_source(config, output, registration)


if __name__ == "__main__":
    main()
