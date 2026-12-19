"""What the Statistics sheet checks a reader's registration against: the browser surface route on two test scans.

The scans are the second-subject gate's, AOMIC-PIOP1 sub-0022 and FreeSurfer's bert. CDMD sub_013 is left
out: the route's registration settings and surface model were chosen on it. The registration mesh's edge
length was chosen on the two test scans themselves. Every atlas must pass the gate's G2 on both scans
(verdict.py --route remesh).

Writes web/src/lib/core/user-scan/statistics-reference.json: per hemisphere, mris_sphere's final distance
error (its own log) and the folds (inward-facing triangles) left on the remeshed surface's sphere.reg, from
the WebAssembly chain.
"""

import json
import re
import sys
from pathlib import Path

import numpy as np
from nibabel.freesurfer.io import read_geometry

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.sources import ROOT

GATE = ROOT / "data/cache/second-subject-gate"
OUT = ROOT / "web/src/lib/core/user-scan/statistics-reference.json"
SUBJECTS = ("aomic", "bert")
# The gate's names of the five atlases.
ATLASES = ("desikan", "destrieux", "hcp-mmp", "julich", "schaefer-400")
DISTANCE = re.compile(r"^final distance error %([\d.]+)$", re.MULTILINE)


def folds(path):
    vertices, faces = read_geometry(path)
    a, b, c = (vertices[faces[:, i]] for i in range(3))
    return int((np.einsum("ij,ij->i", np.cross(b - a, c - a), a + b + c) < 0).sum())


def main():
    verdicts = json.loads((GATE / "results-remesh.json").read_text(encoding="utf-8"))["subjects"]
    failed = [
        f"{key} on {s}"
        for key in ATLASES
        for s in SUBJECTS
        if not verdicts[s]["verdict"]["G2_atlases"][key]
    ]
    if failed:
        raise ValueError(f"the route fails the gate's G2: {', '.join(failed)}")
    registration = {"distance_error_percent": {}, "folds": {}}
    for hemi, side in (("lh", "left"), ("rh", "right")):
        runs = [GATE / f"candidate/{s}/remesh" for s in SUBJECTS]
        logs = [
            DISTANCE.findall((run / f"wasm-{hemi}-sphere.log").read_text(encoding="utf-8"))
            for run in runs
        ]
        if any(len(found) != 1 for found in logs):
            raise ValueError(
                f"{hemi}: each sphere log must give one final distance error"
            )
        registration["distance_error_percent"][side] = [
            float(found[0]) for found in logs
        ]
        registration["folds"][side] = [
            folds(run / f"{hemi}.sphere.reg") for run in runs
        ]
    reference = {"registration": registration}
    # Prettier's form: arrays of numbers and names on one line.
    text = re.sub(
        r"\[\s+([^\[\]{}]*?)\s+\]",
        lambda m: "[" + ", ".join(v.strip() for v in m[1].split(",")) + "]",
        json.dumps(reference, indent=2),
    )
    OUT.write_text(text + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(reference))


if __name__ == "__main__":
    main()
