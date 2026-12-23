import pytest

from brain_model.sources import claim_cache
from tests.script_support import load_script


def test_a_work_directory_is_reused_only_for_the_inputs_it_was_made_from(tmp_path):
    work = tmp_path / "work"
    claim_cache(work, {"t1": "a", "spacing": 0.5})
    (work / "cord.nii.gz").write_bytes(b"")
    claim_cache(work, {"t1": "a", "spacing": 0.5})
    with pytest.raises(SystemExit, match="other inputs"):
        claim_cache(work, {"t1": "b", "spacing": 0.5})
    (work / "inputs.json").unlink()
    with pytest.raises(SystemExit, match="unrecorded inputs"):
        claim_cache(work, {"t1": "a", "spacing": 0.5})


def test_fastsurfer_output_of_another_scan_is_not_reused(tmp_path):
    segment = load_script("segment_cerebellum")
    orig = tmp_path / "orig.mgz"
    orig.write_bytes(b"first")
    output = tmp_path / "subjects/one/mri/cerebellum.CerebNet.nii.gz"
    claim_cache(output.parents[1], {
        "orig_sha256": segment.sha256(orig), "fastsurfer": segment.FASTSURFER["commit"],
        "checkpoints": segment.CHECKPOINTS, "options": segment.OPTIONS, "threads": 4,
    })
    output.parent.mkdir()
    output.write_bytes(b"")
    assert segment.run_fastsurfer(orig, tmp_path / "subjects", "one", 4) == output
    orig.write_bytes(b"second")
    with pytest.raises(SystemExit, match="other inputs"):
        segment.run_fastsurfer(orig, tmp_path / "subjects", "one", 4)
