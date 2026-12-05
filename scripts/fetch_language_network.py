"""Unpack the LanA surface atlas config/language-network.yaml pins into fsaverage's surf directory.

The figshare archive is downloaded once into data/cache/lana and checked against its md5 and sha256.
Each hemisphere's map is written unchanged, checked against its sha256, where the build reads it.

    uv run python scripts/fetch_language_network.py --record
"""

import argparse
import hashlib
import json
import sys
import urllib.request
import zipfile
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.layers import language_network
from brain_model.sources import ROOT, sha256

ARCHIVE = ROOT / "data/cache/lana/source/fs-atlas.zip"
PROCEDURE = "scripts/fetch_language_network.py: the hemisphere's map unpacked unchanged from the figshare archive"


def archive(definition):
    """The archive at its cache path, downloaded once, with its pinned md5 and sha256."""
    pinned = definition["archive"]
    if not ARCHIVE.exists():
        ARCHIVE.parent.mkdir(parents=True, exist_ok=True)
        print(f"downloading {pinned['url']}", flush=True)
        # Renamed only once complete, so an interrupted download leaves nothing at the path.
        partial = ARCHIVE.with_name(ARCHIVE.name + ".part")
        urllib.request.urlretrieve(pinned["url"], partial)
        partial.rename(ARCHIVE)
    if hashlib.md5(ARCHIVE.read_bytes()).hexdigest() != pinned["md5"] or sha256(ARCHIVE) != pinned["sha256"]:
        raise SystemExit(f"{ARCHIVE.name} checksum mismatch")
    return ARCHIVE


def record(written, definition):
    path = ROOT / "data/sources.json"
    provenance = json.loads(path.read_text())
    for target in written:
        relative = str(target.relative_to(ROOT))
        provenance["sources"] = [entry for entry in provenance["sources"] if entry["path"] != relative] + [{
            "path": relative,
            "sha256": sha256(target),
            "derived_from": [{"url": definition["archive"]["url"], "sha256": definition["archive"]["sha256"]}],
            "procedure": PROCEDURE,
            "citation": definition["citations"][0]["doi"],
            "license": definition["license"],
        }]
        print(f"recorded {relative}")
    path.write_text(json.dumps(provenance, indent=2) + "\n")


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    parser.add_argument("--record", action="store_true", help="add the written files to data/sources.json")
    arguments = parser.parse_args()
    definition = language_network.read_definition()
    written = []
    with zipfile.ZipFile(archive(definition)) as members:
        for prefix, entry in definition["maps"].items():
            target = language_network.fsaverage_path(prefix)
            target.write_bytes(members.read(entry["member"]))
            if sha256(target) != entry["sha256"]:
                raise SystemExit(f"{entry['member']} checksum mismatch")
            written.append(target)
    if arguments.record:
        record(written, definition)
    else:
        print("Re-run with --record to register these files in data/sources.json.")


if __name__ == "__main__":
    main()
