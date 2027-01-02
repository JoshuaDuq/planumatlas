import hashlib

import pytest

from tests.script_support import load_script

T1 = "sub_013/anat/sub_013_t1w.nii.gz"


@pytest.fixture
def pilot(tmp_path, monkeypatch):
    monkeypatch.setenv("CDMD_PILOT_WORK", str(tmp_path / "pilot"))
    monkeypatch.setenv("DIPY_HOME", str(tmp_path / "dipy"))
    module = load_script("cdmd_pilot")
    checksums = tmp_path / "source.sha256"
    checksums.write_text(
        f"{hashlib.sha256(b'scan').hexdigest()}  {T1}\n{'0' * 64}  sub_013/dwi/sub_013_dwi.nii.gz\n"
    )
    monkeypatch.setattr(module, "SOURCE_SHA256", checksums)
    path = module.SOURCE / T1
    path.parent.mkdir(parents=True)
    path.write_bytes(b"scan")
    monkeypatch.setattr("sys.argv", ["cdmd_pilot.py", "frames"])
    return module


def test_a_stage_starts_on_the_released_files_alone(pilot, monkeypatch):
    # The cluster's copy holds only the files its stages read.
    started = []
    monkeypatch.setattr(pilot, "frames", started.append)
    pilot.main()
    assert len(started) == 1


def test_no_stage_starts_on_a_source_file_that_changed(pilot, monkeypatch):
    monkeypatch.setattr(pilot, "frames", lambda _: pytest.fail("the stage started"))
    (pilot.SOURCE / T1).write_bytes(b"another scan")
    with pytest.raises(SystemExit, match=T1):
        pilot.main()
    assert not pilot.DERIVED.exists()
