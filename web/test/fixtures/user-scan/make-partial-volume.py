"""Write partial-volume.json: a small label volume, the intensities on its grid, and each code's
Volume_mm3 as FreeSurfer 8.2's mri_segstats --pv prints it for them.

Needs FreeSurfer 8.2 and a licence, passed by path. Run from the repository root:
FREESURFER_HOME=/Applications/freesurfer/8.2.0 FS_LICENSE=~/.freesurfer/license.txt \
  .venv/bin/python -I web/test/fixtures/user-scan/make-partial-volume.py
"""

import base64
import json
import os
import subprocess
import tempfile
from pathlib import Path

import nibabel as nib
import numpy as np

# Unequal sides, so that an axis taken for another shows.
SHAPE = (30, 34, 38)
# A seed under which the white matter's volume summed in double precision prints 4492.7, a tenth
# above mri_segstats' single-precision 4492.6.
SEED = 20261433

# Each code's centre (voxels), radius (mm) and intensity, as on a T1: aseg's codes for white matter
# (2), cortex (3), a lateral ventricle (4), thalamus (10), caudate (11), putamen (12), hippocampus
# (17) and CSF (24). The hippocampus lies against two faces of the grid, whose edges the 15-voxel
# cube around a border voxel repeats.
BLOBS = (
    (3, (15, 17, 19), 13.0, 70),
    (2, (15, 17, 19), 10.5, 110),
    (24, (15, 17, 32), 5.0, 35),
    (4, (12, 15, 17), 3.2, 30),
    (10, (18, 19, 20), 3.6, 90),
    (11, (11, 21, 21), 2.6, 80),
    (12, (19, 13, 16), 3.0, 85),
    (17, (2, 3, 20), 4.0, 75),
)


def volumes():
    """Labels painted blob by blob, later over earlier, and intensities blurred across their borders."""
    rng = np.random.default_rng(SEED)
    grid = np.stack(np.indices(SHAPE), axis=-1).astype(float)
    labels = np.zeros(SHAPE, np.uint8)
    clean = np.full(SHAPE, 15.0)
    for code, centre, radius, intensity in BLOBS:
        # A lumpy edge, so that borders run at every angle to the grid.
        offset = grid - np.array(centre)
        distance = np.linalg.norm(offset, axis=-1)
        lumps = 0.9 * np.sin(offset[..., 0] * 0.7) * np.cos(offset[..., 1] * 0.5)
        inside = distance <= radius + lumps
        labels[inside] = code
        clean[inside] = intensity
    # Partial volume: each voxel the mean of its 3³ neighbourhood, then noise.
    padded = np.pad(clean, 1, mode="edge")
    blurred = (
        sum(
            padded[
                1 + i : 1 + i + SHAPE[0],
                1 + j : 1 + j + SHAPE[1],
                1 + k : 1 + k + SHAPE[2],
            ]
            for i in (-1, 0, 1)
            for j in (-1, 0, 1)
            for k in (-1, 0, 1)
        )
        / 27
    )
    noisy = blurred + rng.normal(0, 4, SHAPE)
    return labels, np.clip(np.rint(noisy), 0, 255).astype(np.uint8)


def segstats(labels, intensities):
    """mri_segstats --pv on the two volumes as .mgz: each code's printed Volume_mm3 and NVoxels."""
    home = Path(os.environ["FREESURFER_HOME"])
    with tempfile.TemporaryDirectory() as folder:
        seg, pv, out = (
            Path(folder) / name for name in ("seg.mgz", "pv.mgz", "out.stats")
        )
        nib.save(nib.MGHImage(labels, np.eye(4)), seg)
        nib.save(nib.MGHImage(intensities, np.eye(4)), pv)
        env = {**os.environ, "PATH": f"{home / 'bin'}:{os.environ['PATH']}"}
        subprocess.run(
            [
                "mri_segstats",
                "--seg",
                seg,
                "--pv",
                pv,
                "--sum",
                out,
                "--excludeid",
                "0",
            ],
            check=True,
            env=env,
            capture_output=True,
        )
        rows = [
            line.split()
            for line in out.read_text().splitlines()
            if not line.startswith("#")
        ]
    return {
        int(row[1]): {"voxels": int(row[2]), "volume_mm3": row[3]}
        for row in rows
        if row
    }


def main():
    labels, intensities = volumes()
    expected = segstats(labels, intensities)
    target = Path(__file__).with_name("partial-volume.json")
    with target.open("w", encoding="utf-8", newline="\n") as stream:
        json.dump(
            {
                "shape": list(SHAPE),
                # x fastest, the order the viewer reads a volume in.
                "labels": base64.b64encode(labels.tobytes(order="F")).decode("ascii"),
                "intensities": base64.b64encode(intensities.tobytes(order="F")).decode(
                    "ascii"
                ),
                "mri_segstats": expected,
            },
            stream,
            indent=1,
        )
        stream.write("\n")


if __name__ == "__main__":
    main()
