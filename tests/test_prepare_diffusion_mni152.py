import gzip
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from prepare_diffusion_mni152 import (
    centre_correction,
    read_source,
    trimmed,
    vertex_layout,
)

# The atlas's grid: 1 mm LPS voxels (hcp1065_avg_tracts_trk.zip, every file).
LPS = np.array([[-1.0, 0, 0, 78], [0, -1, 0, 76], [0, 0, 1, -50], [0, 0, 0, 1]])


def test_the_correction_is_half_a_voxel_along_each_voxel_axis_in_ras():
    np.testing.assert_allclose(centre_correction({"voxel_to_rasmm": LPS}), [-0.5, -0.5, 0.5])
    scaled = np.diag([0.9, 0.9, 0.9, 1.0])
    np.testing.assert_allclose(centre_correction({"voxel_to_rasmm": scaled}), [0.45, 0.45, 0.45])


class Archive:
    """One member read by name, as zipfile.ZipFile.read does."""

    def __init__(self, members):
        self.members = members

    def read(self, name):
        return self.members[name]


def dsi_studio_trk(tmp_path, lines):
    """A gzipped TRK that stores each voxel's centre at its index, as DSI Studio writes it."""
    # NiBabel writes TrackVis's corner origin, half a voxel further: taking that half off the
    # points beforehand leaves the stored numbers DSI Studio's.
    half = LPS[:3, :3] @ np.full(3, 0.5)
    tractogram = nib.streamlines.Tractogram([line - half for line in lines], affine_to_rasmm=np.eye(4))
    path = tmp_path / "bundle.trk.gz"
    nib.streamlines.save(tractogram, str(tmp_path / "bundle.trk"), header={
        "dimensions": (157, 189, 136), "voxel_sizes": (1.0, 1.0, 1.0),
        "voxel_to_rasmm": LPS, "voxel_order": "LPS",
    })
    path.write_bytes(gzip.compress((tmp_path / "bundle.trk").read_bytes()))
    return path.read_bytes()


def test_a_dsi_studio_file_is_read_where_its_voxel_centres_are(tmp_path):
    line = np.array([[10.0, -20.0, 30.0], [11.0, -20.5, 30.25], [12.0, -21.0, 30.5]])
    archive = Archive({"association/AF_L.trk.gz": dsi_studio_trk(tmp_path, [line])})
    # As NiBabel alone reads it, every point is half a voxel off.
    raw = nib.streamlines.load(str(tmp_path / "bundle.trk")).streamlines[0]
    np.testing.assert_allclose(raw - line, np.tile([0.5, 0.5, -0.5], (3, 1)), atol=1e-4)
    (read,) = read_source(archive, "association/AF_L", [-0.5, -0.5, 0.5])
    np.testing.assert_allclose(read, line, atol=1e-4)
    with pytest.raises(ValueError, match="voxel-centre correction"):
        read_source(archive, "association/AF_L", [0.5, 0.5, 0.5])


def test_a_line_with_fewer_than_two_points_in_the_brain_is_left_out_and_counted():
    inside = np.zeros((10, 1, 1), bool)
    inside[2:6] = True
    affine = np.eye(4)
    through = np.array([[x, 0.0, 0.0] for x in range(9)])
    grazing = np.array([[x, 0.0, 0.0] for x in (0, 1, 2, 7)])
    astray = np.array([[x, 0.0, 0.0] for x in (7, 8, 9)])
    kept, removed, outside = trimmed([through, grazing, astray], inside, affine)
    assert outside == 2
    assert removed.tolist() == [5]
    np.testing.assert_array_equal(kept[0], through[2:6])


def template_trk(tmp_path, lines):
    path = tmp_path / "template.trk"
    affine = np.array([[0.9, 0, 0, -86.4], [0, 0.9, 0, -118.8], [0, 0, 0.9, -70.2], [0, 0, 0, 1]])
    nib.streamlines.save(nib.streamlines.Tractogram(lines, affine_to_rasmm=np.eye(4)), str(path), header={
        "dimensions": (193, 229, 193), "voxel_sizes": (0.9, 0.9, 0.9),
        "voxel_to_rasmm": affine, "voxel_order": "RAS",
    })
    return path.read_bytes()


def test_the_served_layout_holds_first_vertex_first_step_and_changes_of_step(tmp_path):
    # In 1/32 mm: two lines, the first with a step of (4, -2, 300) that then grows by (1, 0, -600).
    grid = [np.array([[10, -20, 30], [14, -22, 330], [19, -24, 30]]), np.array([[-1, 0, 5], [0, 0, 5]])]
    lines = [line / 32 * 0.9 for line in grid]
    layout = vertex_layout(lines, 0.9, 0.5, template_trk(tmp_path, lines))
    assert layout[:8] == b"PLTRACT2"
    assert np.frombuffer(layout, "<u4", 2, 8).tolist() == [2, 5]
    assert np.frombuffer(layout, "<f8", 3, 1016).tolist() == [32, 0.9, 0.5]
    # A TRK counts from the corner of the first voxel: half a voxel past the affine's origin.
    np.testing.assert_allclose(np.frombuffer(layout, "<f4", 3, 1040), [86.85, 119.25, 70.65], atol=1e-4)
    body = np.frombuffer(layout, np.uint8, offset=1056).astype(int)
    assert (body[:2] + 256 * body[2:4]).tolist() == [3, 2]
    zigzag = body[4:].reshape(3, 2, 5)
    zigzag = zigzag[:, 0] + 256 * zigzag[:, 1]
    changes = np.where(zigzag % 2, -(zigzag + 1) // 2, zigzag // 2)
    assert changes.tolist() == [[10, 4, 1, -1, 1], [-20, -2, 0, 0, 0], [30, 300, -600, 5, 0]]


def test_a_vertex_off_the_atlas_grid_is_refused(tmp_path):
    lines = [np.array([[0.0, 0, 0], [0.01, 0, 0]])]
    with pytest.raises(ValueError, match="grid"):
        vertex_layout(lines, 0.9, 0.5, template_trk(tmp_path, lines))
