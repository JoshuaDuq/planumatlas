import json
import os
import subprocess
from pathlib import Path

import nibabel as nib
import numpy as np
import pytest

from brain_model.labels import nextbrain
from brain_model.labels.volumes import resample_nearest
from brain_model.sources import ROOT, read_config
from tests.script_support import load_script

segment = load_script("segment_nextbrain")


def grid(spacing, origin):
    affine = np.diag([spacing, spacing, spacing, 1.0])
    affine[:3, 3] = origin
    return affine


def test_nearest_neighbour_follows_permuted_and_flipped_axes():
    rng = np.random.default_rng(0)
    data = rng.integers(0, 50, (6, 7, 8))
    # Conformed-like: voxel axes run left, inferior and anterior.
    source = np.array([[-1.0, 0, 0, 3], [0, 0, 1, -4], [0, -1, 0, 3.5], [0, 0, 0, 1]])
    target = grid(1.0, nib.affines.apply_affine(source, [5, 6, 0]))
    values, shift = resample_nearest(data, source, target, (6, 8, 7))
    for index in np.ndindex(values.shape):
        point = nib.affines.apply_affine(target, index)
        voxel = np.rint(nib.affines.apply_affine(np.linalg.inv(source), point)).astype(int)
        assert values[index] == data[tuple(voxel)]
    assert shift == pytest.approx(0)


def test_a_finer_target_reports_how_far_values_moved():
    data = np.arange(4 * 4 * 4).reshape(4, 4, 4)
    values, shift = resample_nearest(data, grid(1.0, [0, 0, 0]), grid(0.4, [0, 0, 0]), (8, 8, 8))
    assert values[5, 0, 0] == data[2, 0, 0]  # 2.0 mm is voxel 2 exactly
    assert values[1, 0, 0] == data[0, 0, 0]  # 0.4 mm is nearer voxel 0
    # 0.4 mm steps land at most 0.4 mm from a 1 mm centre on each axis.
    assert shift == pytest.approx(np.sqrt(3) * 0.4)


def test_skewed_grids_are_refused():
    skewed = grid(1.0, [0, 0, 0])
    skewed[0, 1] = 0.01
    with pytest.raises(ValueError, match="skewed"):
        resample_nearest(np.zeros((10, 10, 10)), skewed, grid(1.0, [0, 0, 0]), (10, 10, 10))


def test_the_joined_grid_starts_on_the_cut_label_lattice_and_covers_both_sides():
    boxes = [
        (grid(0.3989, [-66.3, -109.3, -61.7]), np.array([2, 3, 4]), np.array([180, 300, 400])),
        (grid(0.4010, [-6.3, -109.3, -61.2]), np.array([0, 5, 1]), np.array([190, 330, 470])),
    ]
    spacing, lattice = segment.grid_spacing(read_config()["nextbrain"])
    assert (spacing, lattice) == (0.4, 0.8)
    affine, shape = segment.joined_grid(boxes, spacing, lattice)
    lower = affine[:3, 3]
    np.testing.assert_allclose(lower / lattice, np.round(lower / lattice))
    upper = nib.affines.apply_affine(affine, np.array(shape) - 1)
    for source, lo, hi in boxes:
        for corner in (lo, hi):
            point = nib.affines.apply_affine(source, corner)
            assert np.all(point >= lower) and np.all(point <= upper)


@pytest.mark.parametrize("lattice", [0.4, 1.2])
def test_a_lattice_of_partial_cut_blocks_is_refused(lattice):
    settings = {**read_config()["nextbrain"], "segmentation_lattice_mm": lattice}
    with pytest.raises(ValueError, match="cut blocks"):
        segment.grid_spacing(settings)


def test_the_lut_names_each_side_and_offsets_the_right(tmp_path):
    source = tmp_path / "lut.txt"
    source.write_text("0  Unknown  0  0  0  0\n48  head_of_caudate  145 160 110 0\n"
                      "2035  ctx-rh-insula  255 192 32 0\n")
    segment.write_lut(segment.read_freesurfer_lut(source), tmp_path / "both.txt")
    table = nextbrain.read_lut(tmp_path / "both.txt")
    assert table[48] == ("Left-head_of_caudate", [145, 160, 110])
    assert table[10048] == ("Right-head_of_caudate", [145, 160, 110])
    assert table[12035][0] == "Right-ctx-rh-insula"
    assert table[0][0] == "Unknown"


def test_nextbrains_own_volumes_are_copied_under_each_sides_label(tmp_path):
    table = {0: ("Unknown", [0] * 3), 48: ("Left-head_of_caudate", [0] * 3), 654: ("Left-olive", [0] * 3),
             10048: ("Right-head_of_caudate", [0] * 3), 10654: ("Right-olive", [0] * 3)}
    (tmp_path / "vols.left.csv").write_text("olive,head_of_caudate\n42.115894,2325.8296\n")
    (tmp_path / "vols.right.csv").write_text("olive,head_of_caudate\n44.24538,2210.5\n")
    path = tmp_path / "volumes.csv"
    segment.write_volumes(tmp_path, table, path)
    assert path.read_text().splitlines() == [
        "index,name,volume_mm3",
        "48,Left-head_of_caudate,2325.8296", "654,Left-olive,42.115894",
        "10048,Right-head_of_caudate,2210.5", "10654,Right-olive,44.24538",
    ]
    (tmp_path / "vols.right.csv").write_text("olive,putamen\n44.24538,2210.5\n")
    with pytest.raises(ValueError, match="vols.right.csv does not name"):
        segment.write_volumes(tmp_path, table, path)


def test_a_label_taken_from_the_second_run_takes_that_runs_volume(tmp_path):
    table = {315: ("Left-core", [0] * 3), 385: ("Left-red", [0] * 3),
             10315: ("Right-core", [0] * 3), 10385: ("Right-red", [0] * 3)}
    for folder, volumes in ((tmp_path, "1,2"), (tmp_path / segment.STIFFER, "3,4")):
        folder.mkdir(exist_ok=True)
        for side in ("left", "right"):
            (folder / f"vols.{side}.csv").write_text(f"core,red\n{volumes}\n")
    path = tmp_path / "volumes.csv"
    segment.write_volumes(tmp_path, table, path, STIFFER)
    assert path.read_text().splitlines()[1:] == [
        "315,Left-core,3", "385,Left-red,2", "10315,Right-core,3", "10385,Right-red,2"]


def test_voxels_both_sides_label_go_where_freesurfer_splits_the_hemispheres(tmp_path):
    """FreeSurfer keeps SuperSynth's MNI x < 0 for the left, >= 0 for the right."""
    mri = tmp_path / "subject/mri"
    mri.mkdir(parents=True)
    orig = np.eye(4)
    orig[:3, 3] = -16
    nib.save(nib.MGHImage(np.zeros((32, 32, 32), np.uint8), orig), mri / "orig.mgz")
    config = {"source_directory": tmp_path / "subject", "nextbrain": read_config()["nextbrain"]}
    work = tmp_path / "work"
    (work / "SuperSynth").mkdir(parents=True)
    # Each side's grid reaches 2 mm past the midline, as FreeSurfer's do.
    for side, low, value in (("left", -10.0, 7), ("right", -2.0, 8)):
        affine = grid(0.4, [low, -4, -4])
        nib.save(nib.Nifti1Image(np.full((31, 21, 21), value, np.float32), affine),
                 work / f"seg.{side}.nii.gz")
    field = grid(1.0, [-20, -20, -20])
    nib.save(nib.MGHImage(np.zeros((40, 40, 40), np.float32), field),
             work / "SuperSynth/input_resampled.mgz")
    nib.save(nib.MGHImage(np.zeros((40, 40, 40, 3), np.float32), field),
             work / "SuperSynth/mni_deformation.mgz")
    # MNI x is scanner x shifted 1 mm left, so the split is at scanner x = 1.
    np.savetxt(work / "SuperSynth/mni_affine.txt",
               [[1, 0, 0, -1], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]], delimiter=",")

    labels, affine, join = segment.join_hemispheres(config, work)
    to_scanner = np.linalg.inv(nextbrain.scanner_to_surface(config)) @ affine
    x = nib.affines.apply_affine(to_scanner, np.argwhere(labels > 0))[:, 0]
    values = labels[labels > 0]
    assert set(values.tolist()) == {7, 8 + nextbrain.HEMISPHERE_OFFSET}
    assert np.all(x[values == 7] < 1 + 1e-6)
    assert np.all(x[values != 7] >= 1 - 1e-6)
    assert join["voxels_labelled_by_both_sides"] > 0


def test_a_near_tie_names_the_runner_up_of_the_hemisphere_its_label_came_from(tmp_path):
    mri = tmp_path / "subject/mri"
    mri.mkdir(parents=True)
    nib.save(nib.MGHImage(np.zeros((32, 32, 32), np.uint8), grid(1.0, [-16] * 3)), mri / "orig.mgz")
    config = read_config()
    config = {"source_directory": tmp_path / "subject",
              "nextbrain": {**config["nextbrain"], "near_ties": "ties.mgz", "directory": tmp_path}}
    margin = config["nextbrain"]["near_tie_margin"]
    work = tmp_path / "work"
    work.mkdir()
    # Each side: label 7 everywhere; the first slab led 9 by just under the margin,
    # the second by just over it, the third led background by just under it.
    for side, low in (("left", -10.0), ("right", 2.0)):
        affine = grid(0.4, [low, -4, -4])
        shape = (21, 21, 21)
        winner = np.full(shape, 0.9, np.float32)
        second = np.zeros(shape, np.float32)
        runner = np.zeros(shape, np.uint16)
        second[:5], runner[:5] = 0.9 - margin + 0.01, 9
        second[5:10], runner[5:10] = 0.9 - margin - 0.01, 9
        second[10:15] = 0.9 - margin + 0.01
        for name, values in (("seg", np.full(shape, 7, np.float32)), ("max_p", winner),
                             ("second_p", second), ("second_seg", runner)):
            nib.save(nib.Nifti1Image(values, affine), work / f"{name}.{side}.nii.gz")

    labels, affine, _ = segment.join_hemispheres(config, work)
    near_ties, record = segment.join_near_ties(config, work, labels, affine)
    for label, runner_up in ((7, 9), (7 + nextbrain.HEMISPHERE_OFFSET, 9 + nextbrain.HEMISPHERE_OFFSET)):
        side = labels == label
        # The joined grid's voxels coincide with each side's, so exactly the first slab.
        assert set(np.unique(near_ties[side]).tolist()) == {0, runner_up}
        assert np.count_nonzero(near_ties[side]) == 5 * 21 * 21
    assert record["near_tie_voxels"] == 2 * 5 * 21 * 21


STIFFER = {"labels": [315], "smooth_grad_sigma": 3, "smooth_warp_sigma": 1}


def test_a_stiffer_run_moves_its_labels_and_relabels_what_they_left(tmp_path):
    config = {"nextbrain": {"stiffer_registration": {**STIFFER, "labels": [315, 316]}}}
    (tmp_path / segment.STIFFER).mkdir()
    # One row of voxels: 315 moves two to the right, over 9; the runs also differ on 8, far from it.
    first, second = [1, 315, 315, 7, 9, 8], [1, 5, 5, 315, 316, 6]
    for folder, labels, posterior in ((tmp_path, first, 0.5), (tmp_path / segment.STIFFER, second, 0.9)):
        for name, values in (("seg", labels), ("max_p", np.full(6, posterior))):
            nib.save(nib.Nifti1Image(np.reshape(values, (6, 1, 1)).astype(np.float32), np.eye(4)),
                     folder / f"{name}.left.nii.gz")
    _, volumes = segment.read_hemisphere(config, tmp_path, "left", ("max_p",))
    assert volumes["seg"].ravel().tolist() == [1, 5, 5, 315, 316, 8]
    np.testing.assert_allclose(volumes["max_p"].ravel(), [0.5, 0.9, 0.9, 0.9, 0.9, 0.5])


def test_a_stiffer_run_on_another_grid_is_refused(tmp_path):
    config = {"nextbrain": {"stiffer_registration": STIFFER}}
    (tmp_path / segment.STIFFER).mkdir()
    for folder, spacing in ((tmp_path, 0.4), (tmp_path / segment.STIFFER, 0.5)):
        nib.save(nib.Nifti1Image(np.ones((4, 4, 4), np.float32), grid(spacing, [0, 0, 0])),
                 folder / "seg.left.nii.gz")
    with pytest.raises(ValueError, match="one grid"):
        segment.read_hemisphere(config, tmp_path, "left")


@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_the_recorded_supersynth_qc_is_the_file_supersynth_wrote(anatomy):
    work = segment.CACHE / f"nextbrain-seg-{anatomy}"
    if not (work / "SuperSynth/qc.csv").exists():
        pytest.skip(f"{work} is not on this machine")
    recorded = [
        source["supersynth_qc"]
        for source in json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))["sources"]
        if source.get("anatomy") == anatomy
        and source.get("procedure", "").startswith("scripts/segment_nextbrain.py:")
    ]
    assert len(recorded) == 4
    assert all(record == segment.supersynth_qc(work) for record in recorded)


@pytest.mark.parametrize("text", [
    "white,grey\n0.8,0.7\n0.8,0.7\n",
    "white,grey\n0.8\n",
    "white,white\n0.8,0.7\n",
    "white,grey\n0.8,1.2\n",
])
def test_a_qc_file_that_is_not_one_score_per_class_is_refused(tmp_path, text):
    (tmp_path / "SuperSynth").mkdir()
    (tmp_path / "SuperSynth/qc.csv").write_text(text)
    with pytest.raises(ValueError, match="qc.csv"):
        segment.supersynth_qc(tmp_path)


FREESURFER =Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0"))


@pytest.mark.skipif(not (FREESURFER / "bin/fspython").exists(), reason="needs FreeSurfer 8.2")
def test_the_sliced_convolution_matches_torch():
    result = subprocess.run(
        [FREESURFER / "bin/fspython", ROOT / "scripts/freesurfer/check_conv3d_slices.py"],
        env={**os.environ, "FREESURFER_HOME": str(FREESURFER)},
        capture_output=True, text=True, check=False,
    )
    assert result.returncode == 0, result.stdout + result.stderr
