import urllib.request

import pytest

from scripts.download import download_file


def test_interrupted_download_leaves_only_the_partial_file(tmp_path, monkeypatch):
    path = tmp_path / "map.nii.gz"
    partial = tmp_path / "map.nii.gz.part"
    url = "https://example.invalid/map.nii.gz"

    def interrupt(source, target):
        assert (source, target) == (url, partial)
        target.write_bytes(b"incomplete")
        raise OSError("transfer interrupted")

    monkeypatch.setattr(urllib.request, "urlretrieve", interrupt)
    with pytest.raises(OSError, match="transfer interrupted"):
        download_file(url, path)
    assert not path.exists()
    assert partial.read_bytes() == b"incomplete"
