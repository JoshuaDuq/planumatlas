"""Segment one brain with the NextBrain atlas at 0.4 mm, using FreeSurfer 8.2 on the CPU.

Runs SuperSynth, then NextBrain's Bayesian segmentation once per hemisphere, on
the subject's own orig.mgz. An anatomy that declares `stiffer_registration` takes
the labels it names from a second run. The two hemispheres are then joined on one 0.4 mm
grid in the subject's surface RAS, with a near-tie volume from the posteriors
behind each label and NextBrain's own volume of it. A FreeSurfer step whose output is
already in the work directory is not run again; a directory made from another scan, model,
FreeSurfer build or registration option is refused.
"""

import argparse
import csv
import itertools
import os
import re
import shutil
import subprocess
import sys
import time
from pathlib import Path

import nibabel as nib
import numpy as np
from nibabel.affines import apply_affine
from scipy.ndimage import map_coordinates

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.labels import boundary_certainty, nextbrain
from brain_model.labels.volumes import offset_by, resample_nearest
from brain_model.sources import (
    ROOT,
    claim_cache,
    read_config,
    replace_sources,
    sha256,
    tree_sha256,
)

CACHE = ROOT / "data/cache"
RUNTIME = Path(__file__).resolve().parent / "freesurfer"
CITATION = (
    "https://doi.org/10.1038/s41586-025-09708-2; "
    "https://doi.org/10.1162/imag.a.1244"
)
LICENSE = "Distributed with FreeSurfer; the NextBrain paper names no separate licence for the atlas."
DIST = "https://ftp.nmr.mgh.harvard.edu/pub/dist/lcnpublic/dist"
SUPERSYNTH = {
    "path": CACHE / "supersynth/SuperSynth_August_2025.pth",
    "url": f"{DIST}/SuperSynth_Iglesias_2025/SuperSynth_August_2025.pth",
    "sha256": "7f75926757070f53e1e43c4bf31dafe2e599ef56438ce60347f12e9133bffd1d",
}
ATLAS = {
    "path": CACHE / "nextbrain-atlas/atlas_simplified",
    "url": f"{DIST}/Histo_Atlas_Iglesias_2023/atlas_simplified.zip",
    "sha256": "8ea7c5aa8f162007e2405f6bdbb4a74013e2e296bc4790ba21344ffa37e78f19",
    # The zip is not kept once extracted; this pins what was extracted from it.
    "tree_sha256": "20d9c58f370755a9b9fb8c137274d76e150f29be6966c10965f13082133235e2",
}
CROP_MARGIN_VOXELS = 20
# What NextBrain writes per hemisphere: its labels and, through run_patched.py,
# each voxel's winning posterior and runner-up.
NEXTBRAIN_OUTPUTS = ("seg", "max_p", "second_p", "second_seg")
# Its map from the brain to the atlas, which run_patched.py saves for fit_whole_shapes.py.
REGISTRATION = "warp.{side}.npz"
# The work directory's folder for the second run, with the stiffer registration.
STIFFER = "stiffer"
BUILD_STAMP = "build-stamp.txt"
WORKAROUNDS = {
    "conv3d_slices": (
        "FreeSurfer 8.2's arm64 torch 2.1.2 has no oneDNN, so CPU conv3d builds a "
        "whole-volume im2col buffer (about 90 GB for SuperSynth). "
        "scripts/freesurfer/conv3d_slices.py computes the same stride-1 convolution "
        "as a sum over kernel depth of 2D convolutions of shifted slices: the same "
        "products in a different summation order, matching torch conv3d to 1e-5 "
        "relative. Only a convolution whose im2col buffer would reach 1 GiB is "
        "sliced; smaller ones run in torch itself, so NextBrain's bias field fit "
        "keeps the exact zeros it takes logs of. FireANTs keeps the builtin "
        "F.conv3d, which its TorchScript functions bind when they compile."
    ),
    "supersynth_memory_releases": (
        "SuperSynth's inference.py drops its first-pass network outputs before the "
        "flipped pass, and the flipped outputs once they are averaged in. Only when "
        "memory is freed changes."
    ),
    "opencv_stand_in": (
        "FreeSurfer 8.2's macOS Python has no OpenCV, yet ERC_bayesian_segmentation's "
        "ext/my_functions.py imports cv2 at module level for one helper that asserts "
        "False on entry. A stand-in module lets the import succeed and raises if any "
        "attribute of it is used."
    ),
}


def verify_runtime(config, freesurfer):
    stamp = (freesurfer / "build-stamp.txt").read_text(encoding="utf-8").strip()
    if stamp != config["freesurfer_build"]:
        raise SystemExit(f"Expected FreeSurfer {config['freesurfer_build']}, found {stamp}.")
    if sha256(SUPERSYNTH["path"]) != SUPERSYNTH["sha256"]:
        raise SystemExit(f"SuperSynth model checksum mismatch: {SUPERSYNTH['path']}")
    if tree_sha256(ATLAS["path"]) != ATLAS["tree_sha256"]:
        raise SystemExit(f"NextBrain atlas checksum mismatch: {ATLAS['path']}")


def claim_runs(config, work):
    """Refuse a run made from anything else, before hours are spent on the one beside it."""
    directory = config["source_directory"] / "mri"
    inputs = {
        "orig_sha256": sha256(directory / "orig.mgz"),
        # Its extent sets the crop.
        "brain_sha256": sha256(directory / "brain.mgz"),
        "crop_margin_voxels": CROP_MARGIN_VOXELS,
        "supersynth_sha256": SUPERSYNTH["sha256"],
        "atlas_tree_sha256": ATLAS["tree_sha256"],
        "freesurfer_build": config["freesurfer_build"],
        "patched_runtime_sha256": {
            name: sha256(RUNTIME / name) for name in ("run_patched.py", "conv3d_slices.py")
        },
    }
    claim_cache(work, inputs)
    stiffer = nextbrain.stiffer_registration(config)
    if stiffer:
        claim_cache(work / STIFFER, {
            **inputs, **{key: stiffer[key] for key in ("smooth_grad_sigma", "smooth_warp_sigma")},
        })


def crop_input(config, work):
    """orig.mgz cropped to brain.mgz's extent plus a margin; values untouched."""
    directory = config["source_directory"] / "mri"
    orig = nib.load(directory / "orig.mgz")
    occupied = np.argwhere(np.asarray(nib.load(directory / "brain.mgz").dataobj) > 0)
    lower = np.maximum(occupied.min(axis=0) - CROP_MARGIN_VOXELS, 0)
    upper = np.minimum(occupied.max(axis=0) + 1 + CROP_MARGIN_VOXELS, orig.shape)
    data = np.asarray(orig.dataobj)[tuple(slice(a, b) for a, b in zip(lower, upper))]
    affine = orig.affine @ offset_by(lower)
    path = work / "input.mgz"
    if path.exists():
        existing = nib.load(path)
        if not (
            np.array_equal(np.asarray(existing.dataobj), data)
            and np.allclose(existing.affine, affine, atol=1e-4)
        ):
            raise SystemExit(f"{path} is not this crop of orig.mgz; remove the work directory.")
    else:
        work.mkdir(parents=True, exist_ok=True)
        nib.save(nib.MGHImage(data, affine, header=orig.header.copy()), path)
    return path, {
        "source": "orig.mgz",
        "rule": f"bounding box of brain.mgz > 0, plus {CROP_MARGIN_VOXELS} voxels, within the grid",
        "corner_voxel": lower.tolist(),
        "shape": list(data.shape),
    }


def run_freesurfer(freesurfer, work, image, threads, stiffer):
    env = {**os.environ, "FREESURFER_HOME": str(freesurfer)}
    packages = freesurfer / "python/packages"

    def fspython(folder, name, script, *arguments):
        command = [
            "bash", "-c",
            'source "$FREESURFER_HOME/SetUpFreeSurfer.sh" > /dev/null && exec fspython "$@"',
            "fspython", str(RUNTIME / "run_patched.py"), str(script), *map(str, arguments),
        ]
        print(f"== {name} {time.strftime('%H:%M:%S')} (log: {folder / f'{name}.log'})", flush=True)
        with open(folder / f"{name}.log", "w") as log:
            subprocess.run(command, env=env, stdout=log, stderr=subprocess.STDOUT, check=True)
        shutil.copyfile(freesurfer / BUILD_STAMP, folder / BUILD_STAMP)

    if not (work / "SuperSynth/segmentation.mgz").exists():
        fspython(
            work, "supersynth", packages / "SuperSynth/scripts/inference.py",
            "--i", image, "--o", f"{work}/SuperSynth/", "--mode", "invivo",
            "--threads", threads, "--device", "cpu",
            "--model_file", SUPERSYNTH["path"], "--test_time_flipping",
        )
    runs = [(work, [])]
    if stiffer:
        second = work / STIFFER
        second.mkdir(exist_ok=True)
        if not (second / "SuperSynth").exists():
            (second / "SuperSynth").symlink_to(Path("..") / "SuperSynth")
        runs.append((second, ["--smooth_grad_sigma", stiffer["smooth_grad_sigma"],
                              "--smooth_warp_sigma", stiffer["smooth_warp_sigma"]]))
    for folder, options in runs:
        for side in ("left", "right"):
            outputs = [f"{name}.{side}.nii.gz" for name in NEXTBRAIN_OUTPUTS]
            if folder == work:
                outputs.append(REGISTRATION.format(side=side))
            if not all((folder / name).exists() for name in outputs):
                fspython(
                    folder, f"nextbrain-{side}",
                    packages / "ERC_bayesian_segmentation/scripts/segment_fireants.py",
                    "--i", image, "--o", folder, "--atlas_dir", ATLAS["path"],
                    "--mode", "invivo", "--side", side, "--device", "cpu", "--threads", threads,
                    *options,
                )


def logged_threads(work):
    """CPU thread counts NextBrain reported; SuperSynth does not log its own."""
    found = set()
    for log in work.glob("*.log"):
        found.update(map(int, re.findall(r"Using (\d+) CPU thread", log.read_text(errors="replace"))))
    return sorted(found)


def supersynth_qc(work):
    """SuperSynth's predicted Dice for each tissue class of its segmentation.

    NextBrain starts from that segmentation and its MNI deformation.
    """
    path = work / "SuperSynth/qc.csv"
    with open(path, newline="", encoding="utf-8") as file:
        rows = list(csv.reader(file))
    if len(rows) != 2 or len(rows[0]) != len(rows[1]) or len(set(rows[0])) != len(rows[0]):
        raise ValueError(f"{path} is not one row of distinct tissue classes over one of scores")
    scores = dict(zip(rows[0], map(float, rows[1])))
    if not all(0 <= score <= 1 for score in scores.values()):
        raise ValueError(f"{path} holds a score outside [0, 1]")
    return {
        "method": (
            "SuperSynth/qc.csv: Dice of each tissue class of SuperSynth's segmentation, "
            "predicted from the label map alone by SynthSeg 2.0's QC regressor (Billot et "
            "al. 2023, https://doi.org/10.1073/pnas.2216399120), whose weights SuperSynth "
            "ships unchanged"
        ),
        "predicted_dice": scores,
    }


def read_run(folder, side, names):
    """One run's outputs for one side, which share a grid; its labels as integers."""
    image = nib.load(folder / f"seg.{side}.nii.gz")
    labels = np.asarray(image.dataobj)
    if not np.all(labels == np.rint(labels)) or labels.min() < 0:
        raise ValueError(f"seg.{side}.nii.gz must hold nonnegative integer labels.")
    volumes = {"seg": labels.astype(np.int32)}
    for name in names:
        volume = nib.load(folder / f"{name}.{side}.nii.gz")
        if volume.shape != image.shape or not np.allclose(volume.affine, image.affine):
            raise ValueError(f"{name}.{side}.nii.gz is not on seg.{side}.nii.gz's grid")
        volumes[name] = np.asarray(volume.dataobj)
    return image, volumes


def read_hemisphere(config, work, side, names=()):
    """One side's labels and named posteriors.

    Wherever either run has a label `stiffer_registration` names, every output is the
    second run's: the labels move there whole, and what they left is labelled again.
    """
    image, volumes = read_run(work, side, names)
    stiffer = nextbrain.stiffer_registration(config)
    if not stiffer:
        return image, volumes
    second, moved = read_run(work / STIFFER, side, names)
    if second.shape != image.shape or not np.allclose(second.affine, image.affine):
        raise ValueError(f"The two runs of the {side} side are not on one grid")
    taken = np.isin(volumes["seg"], stiffer["labels"]) | np.isin(moved["seg"], stiffer["labels"])
    return image, {name: np.where(taken, moved[name], volumes[name]) for name in volumes}


def grid_spacing(settings):
    """The joined grid's spacing and origin step, which must be whole cut blocks.

    Origins on that step put the build's cut-label blocks on one fixed lattice
    whatever the labelled extent.
    """
    spacing, lattice = settings["segmentation_spacing_mm"], settings["segmentation_lattice_mm"]
    block = nextbrain.block_size(spacing, settings["cut_label_spacing_mm"])
    blocks = lattice / (block * spacing)
    if round(blocks) < 1 or not np.isclose(blocks, round(blocks)):
        raise ValueError(
            f"A {lattice} mm lattice is not a whole number of {block}-voxel cut blocks"
        )
    return spacing, lattice


def joined_grid(boxes, spacing, lattice):
    """A surface-RAS grid covering every labelled voxel of both sides."""
    corners = np.vstack([
        apply_affine(affine, [[i, j, k] for i in (lo[0], hi[0]) for j in (lo[1], hi[1])
                              for k in (lo[2], hi[2])])
        for affine, lo, hi in boxes
    ])
    lower = np.floor((corners.min(axis=0) - spacing) / lattice) * lattice
    upper = corners.max(axis=0) + spacing
    shape = np.ceil((upper - lower) / spacing).astype(int) + 1
    grid = np.diag([spacing, spacing, spacing, 1.0])
    grid[:3, 3] = lower
    return grid, tuple(shape)


def right_of_midline(work, points):
    """FreeSurfer's hemisphere rule: right where SuperSynth's MNI x is not negative."""
    grid = nib.load(work / "SuperSynth/input_resampled.mgz")
    field = nib.load(work / "SuperSynth/mni_deformation.mgz")
    if field.shape[:3] != grid.shape[:3]:
        raise ValueError("SuperSynth's deformation is not on its resampled input grid.")
    matrix = np.loadtxt(work / "SuperSynth/mni_affine.txt", delimiter=",")
    voxels = apply_affine(np.linalg.inv(grid.affine), points)
    x = map_coordinates(np.asarray(field.dataobj[..., 0], dtype=np.float64), voxels.T, order=1)
    return x + points @ matrix[0, :3] + matrix[0, 3] >= 0


def join_hemispheres(config, work):
    to_surface = nextbrain.scanner_to_surface(config)
    sides = {}
    for side in ("left", "right"):
        image, volumes = read_hemisphere(config, work, side)
        sides[side] = image, volumes["seg"]
    boxes = []
    for image, data in sides.values():
        occupied = np.argwhere(data > 0)
        boxes.append((to_surface @ image.affine, occupied.min(axis=0), occupied.max(axis=0)))
    spacing, lattice = grid_spacing(config[nextbrain.ATLAS_ID])
    grid, shape = joined_grid(boxes, spacing, lattice)
    resampled, shifts = {}, {}
    for side, (image, data) in sides.items():
        resampled[side], shifts[side] = resample_nearest(
            data, to_surface @ image.affine, grid, shape
        )
    left, right = resampled["left"], resampled["right"]
    labels = np.where(right > 0, right + nextbrain.HEMISPHERE_OFFSET, left)
    labels = np.where(left > 0, left, labels)
    both = np.argwhere((left > 0) & (right > 0))
    if len(both):
        points = apply_affine(np.linalg.inv(to_surface) @ grid, both)
        to_right = right_of_midline(work, points)
        chosen = tuple(both[to_right].T)
        labels[chosen] = right[chosen] + nextbrain.HEMISPHERE_OFFSET
    return labels, grid, {
        "spacing_mm": spacing,
        "method": "nearest neighbour from each hemisphere's own grid onto one surface-RAS grid",
        "maximum_nearest_neighbour_shift_mm": {s: round(v, 4) for s, v in shifts.items()},
        "voxels_labelled_by_both_sides": len(both),
        "overlap_rule": "sign of SuperSynth's MNI x coordinate at the voxel centre, the rule FreeSurfer splits hemispheres by",
        "right_hemisphere_label_offset": nextbrain.HEMISPHERE_OFFSET,
    }


def join_near_ties(config, work, labels, grid):
    """The runner-up label wherever NextBrain's winner led it by less than the margin.

    0 elsewhere, and where the runner-up is background. Each joined voxel reads the
    hemisphere its label came from, through the same nearest-neighbour placement.
    """
    to_surface = nextbrain.scanner_to_surface(config)
    margin = config[nextbrain.ATLAS_ID]["near_tie_margin"]
    near_ties = np.zeros(labels.shape, np.int32)
    for side, offset in (("left", 0), ("right", nextbrain.HEMISPHERE_OFFSET)):
        image, volumes = read_hemisphere(config, work, side, NEXTBRAIN_OUTPUTS[1:])
        own, winner, second = volumes["seg"], volumes["max_p"], volumes["second_p"]
        runner = volumes["second_seg"].astype(np.int32)
        labelled = own > 0
        if np.any(second[labelled] > winner[labelled]) or np.any(
            (runner == own)[labelled & (second > 0)]
        ):
            raise ValueError(f"{side}: a runner-up outranks or repeats its winner")
        tied = labelled & (runner > 0) & (winner - second < margin)
        placement = (to_surface @ image.affine, grid, labels.shape)
        placed, _ = resample_nearest(np.where(tied, runner + offset, 0), *placement)
        source, _ = resample_nearest(own, *placement)
        taken = (source > 0) & (labels == source + offset)
        near_ties[taken] = placed[taken]
    return near_ties, {
        "margin": margin,
        "rule": (
            "the runner-up label wherever NextBrain's winning posterior led it by less "
            "than the margin; 0 elsewhere and where the runner-up is background"
        ),
        "posteriors": (
            "written by scripts/freesurfer/run_patched.py from segment_fireants.py's "
            "label loop, beside a label update it leaves unchanged"
        ),
        "near_tie_voxels": int(np.count_nonzero(near_ties)),
    }


def read_freesurfer_lut(path):
    entries = {}
    for line in path.read_text(encoding="utf-8").splitlines():
        fields = line.split()
        if fields and not fields[0].startswith("#"):
            entries[int(fields[0])] = (fields[1], [int(x) for x in fields[2:6]])
    return entries


def write_lut(entries, path):
    lines = [
        "# NextBrain labels for both hemispheres, from FreeSurfer's per-hemisphere lut.txt",
        f"# Right-hemisphere indices are offset by {nextbrain.HEMISPHERE_OFFSET}",
        "# index  name  R  G  B  A",
        "0  Unknown  0  0  0  0",
    ]
    for index, (name, rgba) in sorted(entries.items()):
        if index == nextbrain.BACKGROUND:
            continue
        for side, offset in (("Left", 0), ("Right", nextbrain.HEMISPHERE_OFFSET)):
            lines.append(f"{index + offset}  {side}-{name}  {' '.join(map(str, rgba))}")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def write_volume(config, labels, grid, path):
    scanner = np.linalg.inv(nextbrain.scanner_to_surface(config)) @ grid
    path.parent.mkdir(parents=True, exist_ok=True)
    nib.save(nib.MGHImage(labels.astype(np.int32), scanner), path)
    written = np.asarray(nib.load(path).dataobj)
    if not np.array_equal(written, labels):
        raise SystemExit(f"Writing {path.name} did not preserve every label id.")


def write_volumes(work, table, path, stiffer=None):
    """NextBrain's own volume of every label: the sum of its posteriors, not a count of its voxels.

    `table` is the joined LUT. segment_fireants.py writes one vols.<side>.csv per hemisphere, a row
    of label names over a row of mm³; the figures are copied as written. The labels `stiffer` names
    take the second run's.
    """
    second = stiffer["labels"] if stiffer else []
    rows = []
    for side, folder in itertools.product(("left", "right"), (work, work / STIFFER) if stiffer else (work,)):
        with open(folder / f"vols.{side}.csv", newline="", encoding="utf-8") as file:
            names, volumes = csv.reader(file)
        prefix = f"{side.capitalize()}-"
        indices = {
            name.removeprefix(prefix): index
            for index, (name, _) in table.items() if name.startswith(prefix)
        }
        if len(names) != len(volumes) or sorted(names) != sorted(indices):
            raise ValueError(f"vols.{side}.csv does not name the LUT's labels, each once")
        rows += [
            (indices[name], prefix + name, volume) for name, volume in zip(names, volumes)
            if (indices[name] % nextbrain.HEMISPHERE_OFFSET in second) == (folder != work)
        ]
    with open(path, "w", newline="", encoding="utf-8") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(nextbrain.VOLUME_FIELDS)
        writer.writerows(sorted(rows))


def record_sources(config, work, paths, details):
    orig = config["source_directory"] / "mri/orig.mgz"
    derived_from = [
        {"path": orig.relative_to(ROOT).as_posix(), "sha256": sha256(orig)},
        {"url": SUPERSYNTH["url"], "sha256": SUPERSYNTH["sha256"]},
        {"url": ATLAS["url"], "sha256": ATLAS["sha256"],
         "extracted_tree_sha256": ATLAS["tree_sha256"]},
    ]
    replace_sources((path, {
        "anatomy": config["anatomy"]["id"],
        "optional": True,
        "derived_from": derived_from,
        "procedure": (
            "scripts/segment_nextbrain.py: SuperSynth, then NextBrain Bayesian "
            "segmentation (segment_fireants.py --mode invivo --device cpu) of each "
            "hemisphere at 0.4 mm, joined on one 0.4 mm surface-RAS grid"
        ),
        "freesurfer_build": (work / BUILD_STAMP).read_text(encoding="utf-8").strip(),
        **details,
        "runtime_workarounds": WORKAROUNDS,
        "citation": CITATION,
        "license": LICENSE,
    }) for path in paths)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anatomy", help="segment this declared anatomy instead of the selected one")
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")))
    parser.add_argument("--work", type=Path, help="default: data/cache/nextbrain-seg-<anatomy>")
    parser.add_argument("--threads", type=int, default=min(10, os.cpu_count() or 1))
    parser.add_argument("--record", action="store_true", help="add the results to data/sources.json")
    args = parser.parse_args()

    config = read_config(args.anatomy)
    if config[nextbrain.ATLAS_ID]["procedure"] != nextbrain.SUBJECT_SEGMENTATION:
        raise SystemExit(f"{config['anatomy']['id']} does not take a subject NextBrain segmentation.")
    work = args.work or CACHE / f"nextbrain-seg-{config['anatomy']['id']}"
    verify_runtime(config, args.freesurfer)
    claim_runs(config, work)
    image, crop = crop_input(config, work)
    stiffer = nextbrain.stiffer_registration(config)
    run_freesurfer(args.freesurfer, work, image, args.threads, stiffer)
    qc = supersynth_qc(work)

    labels, grid, join = join_hemispheres(config, work)
    near_ties, near_join = join_near_ties(config, work, labels, grid)
    volume_path, lut_path = nextbrain.paths(config)
    near_path = boundary_certainty.path(config)
    write_volume(config, labels, grid, volume_path)
    write_volume(config, near_ties, grid, near_path)
    write_lut(read_freesurfer_lut(work / "lut.txt"), lut_path)
    volumes_path = nextbrain.volumes_path(config)
    write_volumes(work, nextbrain.read_lut(lut_path), volumes_path, stiffer)

    # Read back through the build's own loader, which asserts integrality, LUT
    # coverage and placement, so a bad join fails here rather than in a build.
    regions = nextbrain.build_regions(config)
    kept = sum(region["voxel_count"] for region in regions)
    print(f"{volume_path.relative_to(ROOT)}: {len(regions)} regions, {kept:,} labelled "
          f"voxels, {join['voxels_labelled_by_both_sides']:,} resolved at the midline, "
          f"{near_join['near_tie_voxels']:,} near ties")
    if args.record:
        second_run = {"stiffer_registration": {
            **stiffer,
            "rule": (
                "a second run of segment_fireants.py with these options; wherever either run "
                "has one of the labels, the label and its posteriors are the second run's"
            ),
            "freesurfer_build": (work / STIFFER / BUILD_STAMP).read_text(encoding="utf-8").strip(),
        }} if stiffer else {}
        record_sources(config, work, [volume_path, lut_path, near_path, volumes_path], {
            "crop": crop,
            "hemisphere_join": join,
            "near_ties": near_join,
            "supersynth_qc": qc,
            "nextbrain_cpu_threads": logged_threads(work),
            **second_run,
        })
    else:
        print("Re-run with --record to register these files in data/sources.json.")


if __name__ == "__main__":
    main()
