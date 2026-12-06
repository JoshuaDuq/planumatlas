"""fsaverage's sphere and cortical atlases for a reader's scan, read in the browser through its sphere.reg.

Writes web/src/lib/core/user-scan/fsaverage/:
- sphere.bin: fsaverage's sphere.reg vertices, float32 x y z (one file: lh and rh are identical);
- labels.bin: int16 per atlas, per hemisphere, per fsaverage vertex: the source_label_id of the
  default anatomy's region with that name, so a scan's region ids are the default anatomy's;
- layers.json: the vertex count and the atlas order of labels.bin.
"""

import json
import sys
from pathlib import Path

import numpy as np
from nibabel.freesurfer.io import read_annot, read_geometry

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.sources import ROOT

FSAVERAGE = ROOT / "data/fsaverage"
MANIFEST = ROOT / "public/models/cdmd/manifest.json"
OUT = ROOT / "web/src/lib/core/user-scan/fsaverage"
HEMISPHERES = {"lh": "left", "rh": "right"}
ATLASES = ("desikan", "destrieux", "hcp-mmp", "julich", "schaefer")


def main():
    manifest = json.loads(MANIFEST.read_text())
    annotations = {atlas["id"]: atlas["annotation"] for atlas in manifest["atlases"]}
    spheres = [
        read_geometry(FSAVERAGE / f"surf/{hemi}.sphere.reg")[0] for hemi in HEMISPHERES
    ]
    if not np.array_equal(*spheres):
        raise ValueError("fsaverage's lh and rh sphere.reg differ")
    count = len(spheres[0])
    layers = np.empty((len(ATLASES), len(HEMISPHERES), count), dtype="<i2")
    for a, atlas in enumerate(ATLASES):
        for h, (hemi, side) in enumerate(HEMISPHERES.items()):
            labels, _, names = read_annot(
                FSAVERAGE / f"label/{hemi}.{annotations[atlas]}.annot"
            )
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
    # As prettier formats it.
    (OUT / "layers.json").write_text(
        f'{{\n  "vertices": {count},\n  "atlases": {json.dumps(list(ATLASES))},\n'
        f'  "hemispheres": {json.dumps(list(HEMISPHERES))}\n}}\n'
    )
    print(f"{count} vertices, {len(ATLASES)} atlases -> {OUT.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
