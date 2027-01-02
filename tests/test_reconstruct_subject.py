import io
import json

import nibabel as nib
import numpy as np
import pytest

from brain_model.sources import ROOT, read_config
from tests.script_support import load_script


@pytest.fixture
def reconstruct(monkeypatch):
    """scripts/ is not a package; the script imports prepare_subject beside it."""
    monkeypatch.syspath_prepend(str(ROOT / "scripts"))
    return load_script("reconstruct_subject")


def test_fetch_input_copies_a_whole_published_file(reconstruct, tmp_path):
    published = tmp_path / "published.nii.gz"
    published.write_bytes(bytes(range(256)) * 1000)
    target = tmp_path / "input/t1.nii.gz"

    reconstruct.fetch_input({"input": str(target), "input_download": {"url": published.as_uri()}})

    assert target.read_bytes() == published.read_bytes()
    assert not target.with_name("t1.nii.gz.part").exists()


class Interrupted(io.RawIOBase):
    """A download that delivers some bytes, then fails."""

    def __init__(self):
        self.reads = 0

    def readable(self):
        return True

    def readinto(self, buffer):
        self.reads += 1
        if self.reads > 1:
            raise ConnectionResetError("connection dropped")
        buffer[:4] = b"\x1f\x8b\x08\x00"
        return 4


def test_fetch_input_leaves_no_input_after_an_interrupted_download(reconstruct, tmp_path, monkeypatch):
    monkeypatch.setattr(reconstruct, "open_download", lambda download: Interrupted())
    target = tmp_path / "input/t1.nii.gz"

    with pytest.raises(ConnectionResetError):
        reconstruct.fetch_input({"input": str(target), "input_download": {"url": "https://example.invalid/t1"}})

    # main() fetches only when the input is missing; a truncated file there would be kept.
    assert not target.exists()


LINUX = "freesurfer-linux-centos7_x86_64-8.2.0-20260314-d932c45"
MACOS = "freesurfer-macOS-darwin_arm64-8.2.0-20260314-d932c45"


@pytest.mark.parametrize("script", ["reconstruct_subject", "segment_nextbrain"])
@pytest.mark.parametrize("anatomy, built, other", [("mni152", LINUX, MACOS), ("cdmd", MACOS, LINUX)])
def test_each_brain_runs_only_with_the_build_it_was_reconstructed_with(
    tmp_path, monkeypatch, script, anatomy, built, other
):
    monkeypatch.syspath_prepend(str(ROOT / "scripts"))
    module = load_script(script)
    # What each script checks next stops it before FreeSurfer starts.
    if script == "reconstruct_subject":
        monkeypatch.setattr(module, "SUBJECTS", tmp_path)
        (tmp_path / anatomy).mkdir()
        reached = "remove it to reconstruct again"
    else:
        monkeypatch.setattr(module, "SUPERSYNTH", {**module.SUPERSYNTH, "path": tmp_path / "build-stamp.txt"})
        reached = "SuperSynth model checksum mismatch"
    monkeypatch.setattr("sys.argv", [f"{script}.py", "--anatomy", anatomy, "--freesurfer", str(tmp_path)])
    (tmp_path / "build-stamp.txt").write_text(f"{built}\n")
    with pytest.raises(SystemExit, match=reached):
        module.main()
    (tmp_path / "build-stamp.txt").write_text(f"{other}\n")
    with pytest.raises(SystemExit, match=f"Expected FreeSurfer {built}, found {other}"):
        module.main()


def test_the_template_input_is_its_published_t1_scaled_about_the_mni_origin(reconstruct, tmp_path, monkeypatch):
    voxels = np.arange(60, dtype=np.int16).reshape(3, 4, 5)
    template = nib.Nifti1Image(voxels, np.array([[1, 0, 0, -96], [0, 1, 0, -132], [0, 0, 1, -78], [0, 0, 0, 1.0]]))
    template.set_sform(template.affine, 4)
    template.set_qform(template.affine, 4)
    nib.save(template, tmp_path / "template.nii.gz")
    asked = []

    def fetch(space, kind):
        asked.append((space["id"], kind))
        return tmp_path / "template.nii.gz", {}

    monkeypatch.setattr(reconstruct, "fetch", fetch)
    target = tmp_path / "input/t1.nii.gz"
    reconstruct.scale_template({"anatomy": {
        "reconstruction": {"input": str(target)},
        "template_space": {"space": "mni152nlin2009casym", "scale": 0.9},
    }})

    made = nib.load(target)
    assert asked == [("mni152nlin2009casym", "t1")]
    np.testing.assert_array_equal(np.asarray(made.dataobj), voxels)
    assert made.get_data_dtype() == np.int16
    expected = [[0.9, 0, 0, -86.4], [0, 0.9, 0, -118.8], [0, 0, 0.9, -70.2], [0, 0, 0, 1]]
    # At 0.9 the image is no longer in MNI space (4): both transforms say aligned (2).
    for matrix, code in (made.get_sform(coded=True), made.get_qform(coded=True)):
        np.testing.assert_allclose(matrix, expected, atol=1e-5)
        assert code == 2
    assert [path.name for path in target.parent.iterdir()] == ["t1.nii.gz"]


def test_the_template_record_describes_the_run_its_files_come_from():
    # data/cache/freesurfer-subjects/mni152: recon-all.log gives `-all -openmp 8`.
    config = read_config("mni152")
    settings = config["anatomy"]["reconstruction"]
    record = json.loads((config["source_directory"] / settings["provenance"]).read_text(encoding="utf-8"))
    assert record["threads"] == settings["threads"] == 8
    assert record["input_sha256"] == settings["input_sha256"]
    assert record["freesurfer_build"] == settings["freesurfer_build"]
