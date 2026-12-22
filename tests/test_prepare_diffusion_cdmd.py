import json
import sys

import nibabel as nib
import numpy as np
import pytest
import yaml

from brain_model.sources import ROOT

sys.path.insert(0, str(ROOT / "scripts"))
from prepare_diffusion_cdmd import (
    OPPOSITE_LABELS,
    TRACTSEG_NOTICE,
    deviation,
    length_in,
    points_in,
    resample,
    streamline_lengths,
    trim,
)


def test_streamline_lengths_keep_a_short_last_segment_below_float32_precision():
    line = np.array([[0, 0, 0], [3, 4, 0], [3, 4, 2**-24]], dtype=np.float32)
    lengths = streamline_lengths([line[:2], line])
    np.testing.assert_array_equal(lengths, [5.0, 5.0 + 2**-24])


def test_resampling_keeps_the_ends_and_spaces_points_at_the_step():
    t = np.linspace(0, np.pi, 400)
    line = np.column_stack([40 * np.cos(t), 40 * np.sin(t), np.zeros_like(t)]).astype(np.float32)
    resampled = resample(line, 0.5)
    np.testing.assert_allclose(resampled[[0, -1]], line[[0, -1]], atol=1e-5)
    steps = np.linalg.norm(np.diff(resampled, axis=0), axis=1)
    assert abs(np.median(steps) - 0.5) < 0.01 and steps.max() - steps.min() < 1e-4
    assert deviation(line, resampled) < 0.01


def test_a_line_shorter_than_the_step_keeps_its_two_ends():
    line = np.array([[0, 0, 0], [0.1, 0, 0], [0.2, 0, 0]], dtype=np.float32)
    np.testing.assert_allclose(resample(line, 0.5), line[[0, -1]])


def test_trimming_drops_only_the_runs_outside_the_brain_at_each_end():
    inside = np.zeros((10, 1, 1), bool)
    inside[2:5] = inside[6:8] = True
    # 1 mm voxels shifted by 0.5 mm, so x mm lies in voxel x - 0.5, rounded.
    affine = np.eye(4)
    affine[0, 3] = 0.5
    line = np.array([[x, 0.5, 0.5] for x in (0.5, 1.5, 2.5, 3.5, 5.5, 6.5, 7.5, 8.5, 9.5)])
    # Voxel 5 is outside but between kept points, so the crossing stays.
    np.testing.assert_array_equal(trim(line, inside, affine), line[2:7])
    with pytest.raises(ValueError, match="outside the brain"):
        trim(line[[0, 1, 7, 8]], inside, affine)


def test_a_length_in_a_volume_counts_each_segment_by_its_midpoint():
    inside = np.zeros((10, 1, 1), bool)
    inside[4:7] = True
    # Midpoints at voxels 2, 5.5 (rounded to 6) and 8.
    line = np.array([[0, 0, 0], [4, 0, 0], [7, 0, 0], [9, 0, 0]], dtype=np.float32)
    assert length_in(line, inside, np.eye(4)) == 3
    assert length_in(line[:2], inside, np.eye(4)) == 0


def test_the_published_provenance_credits_tractseg_for_the_bundles_it_segmented():
    provenance = json.loads(
        (ROOT / "public/diffusion/cdmd-sub-013/provenance.json").read_text(encoding="utf-8")
    )
    files = [record["file"] for record in provenance["files"] if record.get("method") == "TractSeg"]
    assert len(files) == 18
    assert provenance["attribution"] == TRACTSEG_NOTICE.format(count=len(files))
    assert "CC BY 4.0" in TRACTSEG_NOTICE


@pytest.mark.parametrize("name", ["cdmd", "mni152"])
def test_no_published_streamline_of_a_sided_bundle_runs_in_the_other_hemisphere(name):
    limit = yaml.safe_load((ROOT / "data/diffusion-cdmd.yaml").read_text(encoding="utf-8"))["other_hemisphere_limit_mm"]
    catalog = yaml.safe_load((ROOT / f"data/diffusion-{name}.yaml").read_text(encoding="utf-8"))
    ribbon = nib.load(ROOT / f"data/{name}/mri/ribbon.mgz")
    labels = np.asarray(ribbon.dataobj)
    hemispheres = {side: np.isin(labels, opposite) for side, opposite in OPPOSITE_LABELS.items()}
    checked = 0
    for bundle in catalog["bundles"]:
        side = bundle["id"].rpartition("-")[2]
        if side not in hemispheres:
            continue
        streamlines = nib.streamlines.load(ROOT / "public/diffusion" / bundle["file"]).streamlines
        points = streamlines.get_data().astype(np.float64)
        line = np.repeat(np.arange(len(streamlines)), [len(part) for part in streamlines])
        within = line[1:] == line[:-1]
        segments = np.linalg.norm(np.diff(points, axis=0), axis=1)[within]
        midpoints = ((points[1:] + points[:-1]) / 2)[within]
        other, own = (
            np.bincount(line[1:][within], segments * points_in(midpoints, volume, ribbon.affine))
            for volume in (hemispheres[side], hemispheres["right" if side == "left" else "left"])
        )
        assert other.max() < limit, bundle["id"]
        assert (other <= own).all(), bundle["id"]
        checked += 1
    assert checked == {"cdmd": 26, "mni152": 22}[name]
