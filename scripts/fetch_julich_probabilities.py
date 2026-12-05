"""Fetch Julich-Brain 3.1's MNI152 probability maps and write them as one sparse file every anatomy shares.

Downloads each of the 207 areas' left and right MNI152 maps and area record, and the maximum-probability
maps, into data/cache/julich-brain; checks both folders against their pinned tree digests; checks that
each map lies on its side and that its argmax reproduces the published maximum-probability map; and
writes public/models/mni152nlin2009casym/julich-probabilities.{field,json}. Also writes the values at a
few points for the viewer's test (web/src/lib/core/coordinates/julich-probabilities-reference.json).
"""

import argparse
import gzip
import hashlib
import json
import sys
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.layers import julich_probabilities as layer
from brain_model.sources import ROOT, read_config, sha256, write_json

CACHE = ROOT / "data/cache/julich-brain"
LICENSE = ROOT / "public/models/licenses/Julich-Brain-CC-BY-NC-SA-4.0.pdf"
REFERENCE = ROOT / "web/src/lib/core/coordinates/julich-probabilities-reference.json"
# The viewer's test reads the published file at these MNI points: published coordinates the other
# tests use, a half-voxel point for the rounding, a grid corner outside the crop and one off the grid.
POINTS = [
    [0, 0, 0], [-42, 22, 6], [38, -22, 56], [-24, -4, -20], [-8, -90, 0], [10, -18, 8],
    [-50, -10, 30], [44, -60, -12], [-41.5, 22.5, 5.5], [-96, -132, -78], [100, 0, 0],
]


def listing(bucket, prefix, folders):
    query = urllib.parse.urlencode({"prefix": prefix, "limit": 1000, **({"delimiter": "/"} if folders else {})})
    with urllib.request.urlopen(f"{bucket}?{query}") as response:
        objects = json.load(response)["objects"]
    return [entry["subdir"] if folders else entry["name"] for entry in objects]


def download(bucket, remote):
    path = CACHE / remote
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        part = path.with_name(path.name + ".part")
        urllib.request.urlretrieve(f"{bucket}/{remote}?redirect=true", part)
        part.rename(path)
    return path


def tree_sha256(directory):
    """As scripts/segment_nextbrain.py pins a tree: sorted `<path>\\0<sha256>\\n` lines."""
    digest = hashlib.sha256()
    for path in sorted(p for p in directory.rglob("*") if p.is_file() and not p.name.startswith("._")):
        digest.update(f"{path.relative_to(directory)}\0{sha256(path)}\n".encode())
    return digest.hexdigest()


def fetch(definition):
    bucket, maps, mpm = definition["bucket"], definition["maps"]["folder"], definition["mpm"]["folder"]
    areas = [folder.removeprefix(f"{maps}/").rstrip("/") for folder in listing(bucket, f"{maps}/", True)]
    if len(areas) != definition["areas"]:
        raise SystemExit(f"The bucket lists {len(areas)} areas, not {definition['areas']}")
    with ThreadPoolExecutor(8) as pool:
        names = pool.map(lambda area: listing(bucket, f"{maps}/{area}/", False), areas)
        remotes = [name for listed in names for name in listed
                   if name.endswith(("_MNI152.nii.gz", ".json"))]
        remotes += [name for name in listing(bucket, f"{mpm}/", False) if "_MNI152." in name]
        list(pool.map(lambda remote: download(bucket, remote), remotes))
    for key in ("maps", "mpm"):
        folder = CACHE / definition[key]["folder"]
        files = sum(1 for p in folder.rglob("*") if p.is_file() and not p.name.startswith("._"))
        if files != definition[key]["files"] or tree_sha256(folder) != definition[key]["tree_sha256"]:
            raise SystemExit(f"{folder.name} does not match its pinned tree")
    licence = download(bucket, "Licence-CC-BY-NC-SA.pdf")
    if sha256(licence) != sha256(LICENSE):
        raise SystemExit("The bucket's licence is not the one Planum ships for Julich-Brain")
    return sorted(areas)


def area_table(definition, areas):
    folder = CACHE / definition["maps"]["folder"]
    table = []
    for area in areas:
        record = json.loads((folder / area / f"{area}.json").read_text())
        for _, side in layer.SIDES:
            table.append({
                "name": record["area"]["name"],
                "hemisphere": side,
                "kind": layer.area_kind(record),
                "brains": len(record["subjects"]),
            })
    return table


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true", help="add the results to data/sources.json")
    args = parser.parse_args()
    definition = layer.read_definition()
    areas = fetch(definition)
    table = area_table(definition, areas)
    maps = [(area, prefix) for area in areas for prefix, _ in layer.SIDES]
    affine = np.array(definition["grid"]["voxel_to_mni_mm"], float)
    folder = CACHE / definition["maps"]["folder"]

    def read_map(area, prefix):
        image = nib.load(folder / area / f"{area}_{prefix}_MNI152.nii.gz")
        if not np.allclose(image.affine, affine, atol=1e-3):
            raise SystemExit(f"{area} {prefix}: not on the pinned grid")
        return np.asarray(image.dataobj, np.float32)

    def read_mpm(prefix):
        stem = CACHE / definition["mpm"]["folder"] / f"JulichBrainAtlas_3.1_207areas_MPM_{prefix}_MNI152"
        image = nib.load(f"{stem}.nii.gz")
        if image.shape[:3] != tuple(definition["grid"]["shape"]) or not np.allclose(image.affine, affine, atol=1e-3):
            raise SystemExit(f"The {prefix} MPM is not on the pinned grid")
        side = dict(layer.SIDES)[prefix]
        index = {area["name"]: i for i, area in enumerate(table) if area["hemisphere"] == side}
        gray_to_map = {int(node.get("grayvalue")): index[node.text.strip()]
                       for node in ET.parse(f"{stem}.xml").iter("Structure")}
        return np.asarray(image.dataobj).reshape(image.shape[:3]).astype(np.int64), gray_to_map

    encoded, checks, sampled = layer.measure(definition, maps, read_map, read_mpm, POINTS)
    print(f"checks: {checks}")
    payload = encoded.pop("payload")
    compressed = gzip.compress(payload, compresslevel=9, mtime=0)
    directory = layer.shared_directory(read_config("cdmd"))
    directory.mkdir(parents=True, exist_ok=True)
    (directory / layer.FIELD).write_bytes(compressed)
    written = {
        "label": definition["label"],
        "version": definition["version"],
        "space": definition["space"],
        "dataset": definition["dataset"],
        "citations": [entry["doi"] for entry in definition["citations"]],
        "license": definition["license"],
        "grid": definition["grid"],
        "steps": layer.STEPS,
        "display_floor": definition["display_floor"],
        "field": {
            "file": layer.FIELD,
            "compression": "gzip",
            "byte_length": len(payload),
            "sha256": sha256(directory / layer.FIELD),
            "decoded_sha256": layer.sha256_bytes(payload),
            **encoded,
        },
        "areas": table,
        "checks": checks,
        "method": (
            f"Each of Julich-Brain {definition['version']}'s {definition['areas']} areas has a probability "
            "map per hemisphere on TemplateFlow's MNI152NLin2009cAsym 1 mm grid. Each map's values are "
            f"rounded to 1/{layer.STEPS}, and every value of at least 1/{layer.STEPS} is stored. A coordinate "
            "reads the voxel nearest to it (each voxel index rounded half up)."
        ),
    }
    write_json(directory / layer.TABLE, written)
    layer.check_table(definition, written, (directory / layer.FIELD).read_bytes())
    print(f"{layer.FIELD}: {len(compressed):,} bytes, {encoded['entries']:,} values; checks pass")
    write_json(REFERENCE, {
        "points": [
            {"mni_mm": point, "values": [[int(m), int(q)] for m, q in enumerate(row) if q]}
            for point, row in zip(POINTS, sampled.tolist())
        ],
    })
    if args.record:
        record_sources(definition, [directory / layer.FIELD, directory / layer.TABLE])
    else:
        print("Re-run with --record to register these files in data/sources.json.")


def record_sources(definition, paths):
    manifest = ROOT / "data/sources.json"
    provenance = json.loads(manifest.read_text())
    origin = [
        {"url": f"{definition['bucket']}/{definition[key]['folder']}/", "tree_sha256": definition[key]["tree_sha256"]}
        for key in ("maps", "mpm")
    ]
    for path in paths:
        relative = str(path.relative_to(ROOT))
        provenance["sources"] = [source for source in provenance["sources"] if source["path"] != relative] + [{
            "path": relative,
            "sha256": sha256(path),
            "derived_from": origin,
            "procedure": (
                "scripts/fetch_julich_probabilities.py: Julich-Brain 3.1's 207-area MNI152 probability maps, "
                "each value rounded to 1/255, stored sparse with their area table"
            ),
            "citation": definition["dataset"],
            "license": definition["license"],
        }]
        print(f"recorded {relative}")
    manifest.write_text(json.dumps(provenance, indent=2) + "\n")


if __name__ == "__main__":
    main()
