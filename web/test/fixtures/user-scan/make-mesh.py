"""Write mesh.json: brain_model's structure mesher on two small masks, with a normalised Laplacian.

Run from the repository root:
.venv/bin/python -I web/test/fixtures/user-scan/make-mesh.py
"""

import json
import sys
from pathlib import Path

import numpy as np
import trimesh.smoothing
from scipy.sparse import coo_matrix
from trimesh.smoothing import filter_taubin

ROOT = Path(__file__).resolve().parents[6]
sys.path.insert(0, str(ROOT))
from brain_model.surfaces import geometry

SMOOTHING = {"iterations": 16, "maximum_displacement_mm": 0.6}


def mean_of_neighbours(mesh):
    """Equal weights over unique neighbours.

    trimesh 5.2's own operator builds a boolean matrix from directed face edges,
    so at an edge shared by four faces the row sums to less than one and pulls
    the vertex towards the origin. The port takes the plain mean.
    """
    edges = np.vstack([mesh.edges_unique, mesh.edges_unique[:, ::-1]])
    degree = np.bincount(edges[:, 0], minlength=len(mesh.vertices))
    return coo_matrix(
        (1.0 / degree[edges[:, 0]], edges.T), shape=(len(mesh.vertices),) * 2
    )


trimesh.smoothing.laplacian_calculation = mean_of_neighbours

centre = np.indices((14, 14, 14)).transpose(1, 2, 3, 0) - 6.5
sphere = np.linalg.norm(centre, axis=-1) < 3.6
# Random enough that the smoothing crosses voxel centres and is pulled back.
noise = np.zeros((14, 14, 14), bool)
noise[3:10, 3:10, 3:10] = np.random.default_rng(5).random((7, 7, 7)) > 0.35

crossings = []
count = geometry.misclassified_voxels
geometry.misclassified_voxels = lambda *a: crossings.append(len(r := count(*a))) or r

cases = {}
for name, mask in {"sphere": sphere, "noise": noise}.items():
    occupied = np.argwhere(mask)
    # The first voxel is 3 from the edge, so smooth_display's crop starts at 0 and voxel = local.
    assert (occupied.min(axis=0) == 3).all()
    crop = mask[tuple(slice(0, u) for u in occupied.max(axis=0) + 4)]
    raw = geometry.extract_structure(mask.astype(np.int16), 1, np.eye(4))
    smoothed = raw.copy()
    filter_taubin(smoothed, lamb=0.5, nu=0.53, iterations=SMOOTHING["iterations"])
    crossings.clear()
    display = geometry.smooth_display(raw, mask, np.eye(4), SMOOTHING)
    cases[name] = {
        "size": list(crop.shape),
        "mask": crop.ravel(order="F").astype(int).tolist(),  # x fastest
        "positions": raw.vertices.ravel().tolist(),
        "index": raw.faces.ravel().tolist(),
        "taubin": smoothed.vertices.ravel().tolist(),
        "display": display.vertices.ravel().tolist(),
        "crossings": crossings[:],
    }

out = Path(__file__).with_name("mesh.json")
out.write_text(json.dumps(cases, separators=(",", ":")))
print({k: (len(v["index"]) // 3, v["crossings"]) for k, v in cases.items()})
