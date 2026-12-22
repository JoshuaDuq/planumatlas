import sys
from pathlib import Path
from types import SimpleNamespace

import nibabel as nib
import numpy as np
import pytest
import trimesh
from nibabel.affines import apply_affine

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import fit_whole_shapes as fitting
from brain_model.build import build_structure_layer
from brain_model.labels import nextbrain, whole_shapes
from brain_model.labels.volumes import conformed_grid
from brain_model.sources import ROOT, read_config
from brain_model.surfaces.geometry import box_affine, label_boxes, misclassified_voxels
from brain_model.validate import read_meshes, validate_structure_layer

SMOOTHING = {"iterations": 16, "maximum_displacement_mm": 0.6}
TKR = np.array([[-1.0, 0, 0, 12], [0, 0, 1, -12], [0, -1, 0, 12], [0, 0, 0, 1]])


def write_warp(path, shift=0.0):
    """A bent but fold-free map from a 30-voxel brain grid to a 150-voxel atlas."""
    size = np.array([150, 150, 150])
    voxels = np.argwhere(np.ones((30, 30, 30), bool)).astype(float)
    bent = voxels + 0.8 * np.sin(voxels[:, [1, 2, 0]] / 4)
    field = (bent / 29 * 2 - 1).reshape(30, 30, 30, 3)
    matrix = nib.affines.from_matvec(np.diag([0.9, 0.95, 0.85]), [0.02, 0, -0.03])
    affine = nib.affines.from_matvec(np.diag([-1.0, 1, 1]), [12, -10, 5])
    coarse = field[::20, ::20, ::20].reshape(-1, 3)
    np.savez(path, field=field, T=matrix, atlas_size=size, aff=affine, aff_r=affine,
             check=(apply_affine(matrix, coarse) + shift).reshape(2, 2, 2, 3))


def test_a_surface_carried_through_the_registration_stays_whole_and_maps_back(tmp_path):
    write_warp(tmp_path / "warp.npz")
    registration = fitting.Registration(tmp_path / "warp.npz")
    # A sheet 0.4 mm thick in the atlas: thinner than one voxel of the brain's 1 mm grid.
    sheet = trimesh.creation.box([60, 60, 2]).subdivide().subdivide().subdivide()
    targets = sheet.vertices + 75
    carried = registration.scanner_of_atlas(targets)
    back = registration.atlas_of_scanner(carried)
    assert np.linalg.norm(back - targets, axis=1).max() * fitting.ATLAS_SPACING_MM < 0.05
    # The affine alone would leave the sheet flat.
    assert np.ptp(carried[:, 2]) > 1
    assert whole_shapes.main_piece(trimesh.Trimesh(carried, sheet.faces, process=False))[0] == 1


def test_a_registration_that_is_not_the_one_nextbrain_used_is_refused(tmp_path):
    write_warp(tmp_path / "warp.npz", shift=0.01)
    with pytest.raises(ValueError, match="not the one NextBrain resampled with"):
        fitting.Registration(tmp_path / "warp.npz")


def test_a_shape_grown_past_its_segmentation_does_not_agree_with_it():
    ball = trimesh.creation.icosphere(subdivisions=4, radius=6)
    inside = lambda points: np.linalg.norm(points, axis=1) <= 6
    voxels = np.argwhere(np.ones((25, 25, 25), bool)) * 0.5 - 6

    def share(radius):
        return fitting.agreement(
            voxels[np.linalg.norm(voxels, axis=1) <= radius], ball, inside, 1.0
        )

    assert min(share(6)) > 0.95
    covered, close = share(3)
    assert covered == 1
    assert close < 0.5


def test_a_broken_surface_is_told_from_a_whole_one():
    ball = trimesh.creation.icosphere(radius=2)
    crumb = trimesh.creation.icosphere(radius=1).apply_translation([9, 0, 0])
    pieces, main = whole_shapes.main_piece(trimesh.util.concatenate([ball, crumb]))
    assert pieces == 2
    assert main == pytest.approx(0.8, abs=0.01)


def test_a_label_drawn_whole_is_published_and_validated_as_that_shape(tmp_path):
    grid = np.indices((24, 24, 24)) - np.array([18.0, 12, 12])[:, None, None, None]
    volume = np.where((grid ** 2).sum(axis=0) < 20, 17, 0).astype(np.int32)
    image = nib.MGHImage(volume, TKR)
    affine = image.header.get_vox2ras_tkr()
    centre = apply_affine(affine, [18, 12, 12])
    shape = trimesh.creation.icosphere(radius=3).apply_translation(centre)
    shapes = {17: (shape, {"drawn_pieces": 1})}

    def describe(label):
        return {
            "id": f"aseg:left:{label}", "label": "Left Hippocampus",
            "source_name": "Left-Hippocampus", "atlas": "aseg", "hemisphere": "left",
            "source_label_id": label, "kind": "structure",
        }, [220, 216, 20]

    config = {"output_directory": tmp_path, "structures": {"smoothing": SMOOTHING}}
    _, regions = build_structure_layer(
        config, conformed_grid(image), [17], describe, "structures.glb", shapes=shapes
    )
    path = tmp_path / "structures.glb"
    drawn = read_meshes(path)["aseg:left:17"]
    np.testing.assert_allclose(
        drawn.vertices[:, [0, 2, 1]] * [1000, -1000, 1000], shape.vertices, atol=2e-5
    )
    # What is measured stays the segmentation's.
    assert regions[0]["voxel_count"] == np.count_nonzero(volume)
    assert regions[0]["whole_shape"] == {"drawn_pieces": 1}
    validate_structure_layer(path, volume, affine, [17], SMOOTHING, 2e-5, shapes=shapes)
    moved = {17: (shape.copy().apply_translation([0.01, 0, 0]), {})}
    with pytest.raises(ValueError, match="differs from its whole shape"):
        validate_structure_layer(path, volume, affine, [17], SMOOTHING, 2e-5, shapes=moved)


def test_an_anchor_lies_in_both_the_label_and_its_drawn_shape():
    mask = np.zeros((20, 20, 20), bool)
    mask[4:16, 9:11, 9:11] = True
    # The shape covers the label's upper end only, away from the label's centroid.
    shape = trimesh.creation.icosphere(radius=2.4).apply_translation([13, 9.5, 9.5])
    anchor = whole_shapes.enclosed_anchor(shape, mask, np.eye(4), np.array([9.5, 9.5, 9.5]))
    assert mask[tuple(np.rint(anchor).astype(int))]
    assert anchor[0] == 11


def tissue_side(tissue, labelled, **rule):
    rule = {"minimum_main_piece": 0.8, "agreement_distance_mm": 1.0, "minimum_agreement": 0.8,
            "minimum_shape_on_label": 0.5, **rule}
    label = np.zeros(tissue.shape, np.int32)
    label[labelled] = 199
    grid = SimpleNamespace(labels=label, voxel_to_surface=np.eye(4))
    source = SimpleNamespace(labels=tissue * 821, voxel_to_surface=np.eye(4))
    return fitting.tissue_side(source, 821, grid, 199, SMOOTHING, rule)


def test_a_tissue_shape_must_be_whole_and_hold_the_label_it_replaces():
    tissue = np.zeros((40, 20, 20), np.int32)
    tissue[5:35, 8:12, 8:12] = 1
    mesh, measured = tissue_side(tissue, np.s_[8:28, 9:11, 9:11])
    assert measured["drawn_pieces"] == 1
    assert measured["segmentation_near_shape"] == 1
    # 22 of its 30 slices, less the corners of each and of the slice beyond either end.
    assert 0.5 < measured["shape_near_segmentation"] < 22 / 30
    np.testing.assert_allclose(mesh.bounds.mean(axis=0), [19.5, 9.5, 9.5], atol=0.05)
    with pytest.raises(ValueError, match="^Tissue label 821 lies away from its label"):
        tissue_side(tissue, np.s_[8:28, 16:18, 9:11])
    with pytest.raises(ValueError, match="^Most of tissue label 821 lies away from its label"):
        tissue_side(tissue, np.s_[8:14, 9:11, 9:11])
    tissue[12:30] = 0
    with pytest.raises(ValueError, match="breaks into pieces"):
        tissue_side(tissue, np.s_[8:12, 9:11, 9:11])


@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_a_shape_away_from_its_label_is_refused(anatomy):
    config = read_config(anatomy)
    grid, _ = nextbrain.drawn(config, *nextbrain.load(config))
    rule = config[nextbrain.ATLAS_ID]["whole_shapes"]
    shapes = whole_shapes.load(config)
    whole_shapes.validate_placement(shapes, grid, rule)
    for label, (mesh, record) in shapes.items():
        moved = {label: (mesh.copy().apply_translation([0, 4, 0]), record)}
        with pytest.raises(ValueError, match="lies away from its segmentation"):
            whole_shapes.validate_placement(moved, grid, rule)


def test_shapes_made_from_other_labels_or_by_another_rule_are_refused():
    config = read_config("cdmd")
    shapes, labels = (file.relative_to(ROOT).as_posix()
                      for file in (whole_shapes.path(config), nextbrain.paths(config)[0]))
    source = {"path": shapes, "derived_from": [{"path": labels, "sha256": "a"}],
              "rule": whole_shapes.rule(config)}
    volume = {"path": labels, "sha256": "a"}
    whole_shapes.verify_source(config, {"sources": [source, volume]})
    for sources in ([volume], [source, {**volume, "sha256": "b"}],
                    [{**source, "rule": {**source["rule"], "blur_fwhm_mm": 2.0}}, volume]):
        with pytest.raises(ValueError, match="was not made from these labels"):
            whole_shapes.verify_source(config, {"sources": sources})


def test_a_shape_grown_past_its_label_is_refused():
    labels = np.zeros((40, 40, 40), np.int32)
    labels[18:22, 18:22, 18:22] = 7
    grid = SimpleNamespace(labels=labels, voxel_to_surface=np.eye(4))
    rule = {"agreement_distance_mm": 1.0, "minimum_agreement": 0.8, "minimum_shape_on_label": 0.5}
    near = trimesh.creation.box([4, 4, 4]).subdivide().subdivide()
    far = trimesh.creation.box([4, 4, 30]).subdivide().subdivide().subdivide().subdivide()
    grown = trimesh.util.concatenate([near, far])
    centre = lambda mesh: mesh.copy().apply_translation([19.5, 19.5, 19.5])
    whole_shapes.validate_placement({7: (centre(near), {})}, grid, rule)
    with pytest.raises(ValueError, match="^Most of label 7's whole shape"):
        whole_shapes.validate_placement({7: (centre(grown), {})}, grid, rule)


@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_the_published_shapes_meet_the_configured_rule(anatomy):
    config = read_config(anatomy)
    rule = config[nextbrain.ATLAS_ID]["whole_shapes"]
    shapes = whole_shapes.load(config)
    assert {record["method"] for _, record in shapes.values()} == {"atlas", "tissue"}
    grid, table = nextbrain.drawn(config, *nextbrain.load(config))
    minimum = config[nextbrain.ATLAS_ID]["minimum_mesh_volume_mm3"]
    meshed = set(nextbrain.meshed_indices(grid, table, minimum))
    boxes = label_boxes(grid.labels)
    for label, (mesh, record) in shapes.items():
        pieces, main = whole_shapes.main_piece(mesh)
        assert pieces == record["drawn_pieces"]
        assert main >= rule["minimum_main_piece"]
        assert record["segmentation_near_shape"] >= rule["minimum_agreement"]
        # The notes say how much of the segmentation each kind of shape leaves out.
        box = boxes[label]
        mask = grid.labels[box] == label
        wrong = misclassified_voxels(
            mesh.vertices, mesh.faces, mask, box_affine(grid.voxel_to_surface, box))
        wrong = wrong[np.all((wrong >= 0) & (wrong < mask.shape), axis=1)]
        left_out = mask[tuple(wrong.T)].sum() / mask.sum()
        if record["method"] == "tissue":
            assert label % nextbrain.HEMISPHERE_OFFSET in rule["tissue_labels"]
            assert record["shape_near_segmentation"] >= rule["minimum_shape_on_label"]
            assert shapes[nextbrain.partner_of(label)][1]["method"] == "tissue"
            continue
        assert mesh.volume >= minimum
        assert 0.25 < left_out < 0.67
        assert record["shape_near_segmentation"] >= rule["minimum_agreement"]
        pair = [shapes[side][1] for side in {label, nextbrain.partner_of(label)} & meshed]
        assert {side["method"] for side in pair} == {"atlas"}
        assert min(side["segmented_main_piece"] for side in pair) < rule["minimum_main_piece"]
