import hashlib
import urllib.request

import nibabel as nib
import numpy as np
import pytest

from scripts.atlas_registration import (
    check_freesurfer_build,
    fetch_atlas_file,
    load_registered_image,
    save_registered_volume,
)
from tests.script_support import load_script


def test_registration_checks_the_reconstruction_build_when_declared(tmp_path):
    (tmp_path / "build-stamp.txt").write_text("subject-build\n")
    config = {"freesurfer_build": "default-build", "anatomy": {"reconstruction": {}}}
    with pytest.raises(SystemExit, match="Expected FreeSurfer default-build, found subject-build"):
        check_freesurfer_build(tmp_path, config)

    config["anatomy"]["reconstruction"]["freesurfer_build"] = "subject-build"
    assert check_freesurfer_build(tmp_path, config) == "subject-build"


def test_atlas_cache_verifies_even_a_previously_downloaded_file(tmp_path, monkeypatch):
    cache = tmp_path / "cache"
    content = b"test atlas"
    source = {
        "repository": "https://example.invalid/atlas",
        "commit": "abc",
        "files": {"labels": ["data/labels.nii", hashlib.sha256(content).hexdigest()]},
    }
    downloads = []

    def retrieve(url, path):
        downloads.append((url, path))
        path.write_bytes(content)

    monkeypatch.setattr(urllib.request, "urlretrieve", retrieve)
    url = "https://example.invalid/atlas/abc/data/labels.nii"
    path = cache / "labels.nii"
    assert fetch_atlas_file(source, "labels", cache) == (path, url)
    assert fetch_atlas_file(source, "labels", cache) == (path, url)
    path.write_bytes(b"changed")
    with pytest.raises(SystemExit, match="labels.nii checksum mismatch"):
        fetch_atlas_file(source, "labels", cache)
    assert downloads == [(url, cache / "labels.nii.part")]


def test_registered_image_checks_the_first_three_dimensions_and_affine(tmp_path):
    aseg = nib.MGHImage(np.zeros((2, 3, 4), np.int16), np.eye(4))
    path = tmp_path / "carried.nii.gz"
    data = np.zeros((*aseg.shape, 1), np.float32)
    nib.save(nib.Nifti1Image(data, aseg.affine), path)
    assert load_registered_image(path, aseg).shape == data.shape

    shifted = aseg.affine.copy()
    shifted[0, 3] += 0.01
    for values, affine in [(data[:1], aseg.affine), (data, shifted)]:
        nib.save(nib.Nifti1Image(values, affine), path)
        with pytest.raises(SystemExit, match="SynthMorph's output is not on aseg's grid"):
            load_registered_image(path, aseg)


def test_registered_volume_keeps_values_and_leaves_the_subject_header_alone(tmp_path):
    aseg = nib.MGHImage(np.zeros((2, 3, 4), np.int16), np.eye(4))
    path = tmp_path / "confidence.mgz"
    values = np.full(aseg.shape, 0.25, np.float32)
    save_registered_volume(values, aseg, path, dtype=values.dtype)
    np.testing.assert_array_equal(np.asarray(nib.load(path).dataobj), values)
    assert aseg.header.get_data_dtype().kind == "i"

    with pytest.raises(SystemExit, match="Writing confidence.mgz changed a value"):
        save_registered_volume(values, aseg, path, dtype=np.int16)


def test_registration_fields_add_world_displacements_and_extend_the_edge(tmp_path):
    # A reflected, translated grid with two-millimetre spacing along x.
    affine = np.array([[-2, 0, 0, 10], [0, 1, 0, 4], [0, 0, 1, -3], [0, 0, 0, 1]])
    x, y, z = np.indices((3, 2, 2), dtype=np.float32)
    vectors = np.stack((x, 2 * y, -z), axis=-1)
    path = tmp_path / "field.nii.gz"
    nib.save(nib.Nifti1Image(vectors[..., None, :], affine), path)
    points = np.array([[9, 4.5, -2.75], [4, 6, -4]], dtype=np.float32)
    expected = np.array([[9.5, 5.5, -3], [6, 8, -4]], dtype=np.float64)
    for read in (
        load_script("register_coordinate_spaces").Field,
        load_script("register_stroke_cases").coordinate_spaces_field,
    ):
        move = read(path)
        np.testing.assert_array_equal(move(points), expected, strict=True)
