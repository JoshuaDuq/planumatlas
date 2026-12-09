"""What the Statistics sheet compares a reader's scan with: the browser surface route on two test scans.

The scans are the second-subject gate's, AOMIC-PIOP1 sub-0022 and FreeSurfer's bert. CDMD sub_013 is left
out: the route's registration settings and surface model were chosen on it. The registration mesh's edge
length was chosen on the two test scans themselves.

Writes web/src/lib/core/user-scan/statistics-reference.json:
- agreement: per atlas, the median Dice of its regions against FreeSurfer 8.2 recon-all on the same T1,
  for the route and for FastSurfer 2.6 (v2c-flow-gate/scripts/score.py --labels sphere-reg). Every
  atlas must pass the gate's G2 on both scans (verdict.py --route remesh);
- registration: per hemisphere, mris_sphere's final distance error (its own log) and the folds
  (inward-facing triangles) left on the remeshed surface's sphere.reg, from the WebAssembly chain.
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
ATLASES = {
    "desikan": "desikan",
    "destrieux": "destrieux",
    "hcp-mmp": "hcp-mmp",
    "julich": "julich",
    "schaefer": "schaefer-400",
}
DISTANCE = re.compile(r"^final distance error %([\d.]+)$", re.MULTILINE)


def folds(path):
    vertices, faces = read_geometry(path)
    a, b, c = (vertices[faces[:, i]] for i in range(3))
    return int((np.einsum("ij,ij->i", np.cross(b - a, c - a), a + b + c) < 0).sum())


def main():
    verdicts = json.loads((GATE / "results-remesh.json").read_text())["subjects"]
    scores = {
        (s, pipeline): json.loads((GATE / f"scores/{s}-{file}.json").read_text())[
            "atlases"
        ]
        for s in SUBJECTS
        for pipeline, file in (("route", "remesh"), ("fastsurfer", "floor"))
    }
    failed = [
        f"{key} on {s}"
        for key in ATLASES.values()
        for s in SUBJECTS
        if not verdicts[s]["verdict"]["G2_atlases"][key]
    ]
    if failed:
        raise ValueError(f"the route fails the gate's G2: {', '.join(failed)}")
    agreement = {
        atlas: {
            pipeline: [
                round(scores[s, pipeline][key]["median_area_dice"], 3) for s in SUBJECTS
            ]
            for pipeline in ("route", "fastsurfer")
        }
        for atlas, key in ATLASES.items()
    }
    registration = {"distance_error_percent": {}, "folds": {}}
    for hemi, side in (("lh", "left"), ("rh", "right")):
        runs = [GATE / f"candidate/{s}/remesh" for s in SUBJECTS]
        logs = [
            DISTANCE.findall((run / f"wasm-{hemi}-sphere.log").read_text())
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
    reference = {"agreement": agreement, "registration": registration}
    # Prettier's form: arrays of numbers and names on one line.
    text = re.sub(
        r"\[\s+([^\[\]{}]*?)\s+\]",
        lambda m: "[" + ", ".join(v.strip() for v in m[1].split(",")) + "]",
        json.dumps(reference, indent=2),
    )
    OUT.write_text(text + "\n")
    print(json.dumps(reference))


if __name__ == "__main__":
    main()
