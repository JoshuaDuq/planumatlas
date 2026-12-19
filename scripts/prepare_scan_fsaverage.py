"""fsaverage's sphere and cortical atlases for a reader's scan, read in the browser through its sphere.reg.

Writes web/src/lib/core/user-scan/fsaverage/:
- sphere.bin: fsaverage's sphere.reg vertices, float32 x y z (one file: lh and rh are identical);
- labels.bin: int16 per atlas, per hemisphere, per fsaverage vertex: the source_label_id of the
  default anatomy's region with that name, so a scan's region ids are the default anatomy's;
- language.bin: the LanA language atlas, a byte per hemisphere, per fsaverage vertex: round(255 p),
  as brain_model/layers/language_network.py publishes it;
- body.bin: the body map's HCP group maps, a byte per hemisphere, per fsaverage vertex: in its low
  two bits the part whose z is largest where that z reaches the floor (brain_model/layers/body_map.py's
  codes, the strip not applied), then a bit per part whose own z reaches the floor;
- layers.json: the vertex count, the atlas order of labels.bin and the body map's strip labels;
- colortables.json: each annotation's colour table, which a scan's exported annotations carry.
"""

import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
from nibabel.freesurfer.io import read_annot, read_geometry

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.layers import body_map, language_network
from brain_model.sources import ROOT

FSAVERAGE = ROOT / "data/fsaverage"
MANIFEST = ROOT / "public/models/cdmd/manifest.json"
OUT = ROOT / "web/src/lib/core/user-scan/fsaverage"
HEMISPHERES = {"lh": "left", "rh": "right"}
ATLASES = ("desikan", "destrieux", "hcp-mmp", "julich", "schaefer")


def main():
    manifest = json.loads(MANIFEST.read_text(encoding="utf-8"))
    annotations = {atlas["id"]: atlas["annotation"] for atlas in manifest["atlases"]}
    spheres = [
        read_geometry(FSAVERAGE / f"surf/{hemi}.sphere.reg")[0] for hemi in HEMISPHERES
    ]
    if not np.array_equal(*spheres):
        raise ValueError("fsaverage's lh and rh sphere.reg differ")
    count = len(spheres[0])
    layers = np.empty((len(ATLASES), len(HEMISPHERES), count), dtype="<i2")
    tables = {}
    for a, atlas in enumerate(ATLASES):
        for h, (hemi, side) in enumerate(HEMISPHERES.items()):
            labels, table, names = read_annot(
                FSAVERAGE / f"label/{hemi}.{annotations[atlas]}.annot"
            )
            if len(names) != len(table):
                raise ValueError(f"{atlas} {hemi}: the colour table skips an index")
            tables.setdefault(atlas, {"annotation": annotations[atlas]})[hemi] = [
                f"{name.decode()} {' '.join(map(str, entry[:4]))}"
                for name, entry in zip(names, table)
            ]
            ids = {
                region["source_name"]: region["source_label_id"]
                for region in manifest["regions"]
                if region["atlas"] == atlas and region["hemisphere"] == side
            }
            lookup = np.empty(len(names) + 1, dtype="<i2")
            for index, raw in enumerate([*names, b"Unknown"]):
                name = raw.decode()
                # aparc's "unknown" entry is the default anatomy's unlabelled "Unknown" (-1).
                lookup[index] = (
                    ids[name]
                    if name in ids
                    else ids["Unknown"]
                    if name == "unknown"
                    else -9999
                )
            # export.ts writes a vertex's label as the table's entry of that index.
            moved = [
                names[index].decode()
                for index, label in enumerate(lookup[:-1])
                if label not in (index, -1, -9999)
            ]
            if moved:
                raise ValueError(f"{atlas} {hemi}: {moved} are not labelled by their index")
            mapped = lookup[np.where(labels < 0, len(names), labels)]
            if (mapped == -9999).any():
                missing = sorted(
                    {names[label].decode() for label in labels[mapped == -9999]}
                )
                raise ValueError(f"{atlas} {hemi}: no region named {missing}")
            layers[a, h] = mapped
    OUT.mkdir(parents=True, exist_ok=True)
    spheres[0].astype("<f4").tofile(OUT / "sphere.bin")
    layers.tofile(OUT / "labels.bin")
    definition = language_network.read_definition()
    np.stack(
        [
            language_network.to_bytes(language_network.read_map(definition, hemi))
            for hemi in HEMISPHERES
        ]
    ).tofile(OUT / "language.bin")
    body = body_map.read_definition()
    floor = body_map.floor_z(body)
    codes = []
    for hemi in HEMISPHERES:
        z = np.stack(
            [
                np.asarray(nib.load(body_map.fsaverage_path(hemi, entry)).dataobj, np.float64).ravel()
                for entry in body_map.candidates(body, hemi)
            ]
        )
        if z.shape != (len(body_map.PARTS), count) or not np.isfinite(z).all():
            raise ValueError(f"{hemi}: the body maps are not a finite value per fsaverage vertex")
        above = (z >= floor).astype(np.uint8)
        codes.append(
            body_map.assign(z, np.ones(count, bool), floor)
            | sum(above[part] << (2 + part) for part in range(len(body_map.PARTS)))
        )
    np.stack(codes).astype(np.uint8).tofile(OUT / "body.bin")
    # As prettier formats it.
    (OUT / "layers.json").write_text(
        f'{{\n  "vertices": {count},\n  "atlases": {json.dumps(list(ATLASES))},\n'
        f'  "hemispheres": {json.dumps(list(HEMISPHERES))},\n'
        '  "strip": [\n' + ",\n".join(f'    "{label}"' for label in body["strip"]) + "\n  ]\n}\n"
    , encoding="utf-8", newline="\n")
    # Each annotation's own colour table: an entry's name, then its red, green, blue and flag.
    (OUT / "colortables.json").write_text(
        json.dumps(tables, indent=2, ensure_ascii=False) + "\n"
    , encoding="utf-8", newline="\n")
    print(f"{count} vertices, {len(ATLASES)} atlases -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
