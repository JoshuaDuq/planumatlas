import nibabel as nib
import numpy as np
import pytest

from brain_model.sources import ROOT, claim_cache, read_config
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


class Started(Exception):
    """FreeSurfer would run, or its outputs be read."""


def test_nextbrain_outputs_of_another_scan_or_option_are_not_reused(tmp_path, monkeypatch):
    segment = load_script("segment_nextbrain")
    config = read_config("mni152")
    config["source_directory"] = tmp_path / "subject"
    options = config["nextbrain"]["stiffer_registration"]
    mri = tmp_path / "subject/mri"
    mri.mkdir(parents=True)
    for name in ("orig.mgz", "brain.mgz"):
        nib.save(nib.MGHImage(np.ones((4, 4, 4), np.uint8), np.eye(4)), mri / name)

    def start(*_):
        raise Started

    monkeypatch.setattr(segment, "read_config", lambda _: config)
    monkeypatch.setattr(segment, "verify_runtime", lambda *_: None)
    monkeypatch.setattr(segment, "run_freesurfer", start)
    work = tmp_path / "work"
    monkeypatch.setattr("sys.argv", ["segment_nextbrain.py", "--work", str(work)])
    for _ in range(2):
        with pytest.raises(Started):
            segment.main()

    for settings, key, value in (
        (options, "smooth_grad_sigma", options["smooth_grad_sigma"] + 1),
        (options, "smooth_warp_sigma", options["smooth_warp_sigma"] + 1),
        (config["anatomy"]["reconstruction"], "freesurfer_build", "another"),
    ):
        with monkeypatch.context() as changed:
            changed.setitem(settings, key, value)
            with pytest.raises(SystemExit, match="other inputs"):
                segment.main()
    kept = (mri / "orig.mgz").read_bytes()
    nib.save(nib.MGHImage(np.zeros((4, 4, 4), np.uint8), np.eye(4)), mri / "orig.mgz")
    with pytest.raises(SystemExit, match="other inputs"):
        segment.main()
    (mri / "orig.mgz").write_bytes(kept)
    with pytest.raises(Started):
        segment.main()

    # The run is patched by these files; the bytecode Python leaves beside them is no input.
    runtime = tmp_path / "runtime"
    runtime.mkdir()
    monkeypatch.setattr(segment, "RUNTIME", runtime)
    kept = {name: (ROOT / "scripts/freesurfer" / name).read_bytes()
            for name in ("run_patched.py", "conv3d_slices.py")}
    for name, code in kept.items():
        (runtime / name).write_bytes(code)
    (runtime / "__pycache__").mkdir()
    (runtime / "__pycache__/conv3d_slices.pyc").write_bytes(b"bytecode")
    with pytest.raises(Started):
        segment.main()
    for name, code in kept.items():
        (runtime / name).write_bytes(code + b"# changed\n")
        with pytest.raises(SystemExit, match="other inputs"):
            segment.main()
        (runtime / name).write_bytes(code)

    # A folder from before the inputs were recorded is refused, and left as it is.
    (work / "inputs.json").unlink()
    (work / "seg.left.nii.gz").write_bytes(b"labels")
    before = sorted(work.rglob("*"))
    with pytest.raises(SystemExit, match="unrecorded inputs"):
        segment.main()
    assert sorted(work.rglob("*")) == before
