import importlib.util
import io

import pytest

from brain_model.sources import ROOT


@pytest.fixture
def reconstruct(monkeypatch):
    """scripts/ is not a package; the script imports prepare_subject beside it."""
    monkeypatch.syspath_prepend(str(ROOT / "scripts"))
    spec = importlib.util.spec_from_file_location("reconstruct_subject", ROOT / "scripts/reconstruct_subject.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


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
