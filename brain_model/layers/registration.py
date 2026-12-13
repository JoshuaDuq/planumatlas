"""Overlap, voxel counts and cut atlas records for registered templates."""

import nibabel as nib
import numpy as np


def dice(a, b):
    return float(2 * np.sum(a & b) / (np.sum(a) + np.sum(b)))


def grid_counts(labels, voxel_to_surface, index, surface_to_voxel, chunk=2_000_000):
    """For each grid label, count voxels by their nearest registered atlas index."""
    width = int(index.max()) + 1
    occupied = np.flatnonzero(labels)
    counts = np.zeros((int(labels.max()) + 1) * width, dtype=np.int64)
    matrix = surface_to_voxel @ voxel_to_surface
    for start in range(0, occupied.size, chunk):
        flat = occupied[start:start + chunk]
        voxels = np.column_stack(np.unravel_index(flat, labels.shape))
        target = np.rint(nib.affines.apply_affine(matrix, voxels)).astype(int)
        inside = np.all((target >= 0) & (target < index.shape), axis=1)
        codes = np.zeros(len(flat), dtype=np.int64)
        codes[inside] = index[tuple(target[inside].T)]
        counts += np.bincount(labels.reshape(-1)[flat].astype(np.int64) * width + codes,
                              minlength=counts.size)
    return counts.reshape(-1, width)


def cut_atlas_record(atlas_id, definition):
    return {
        "id": atlas_id,
        "label": definition["label"],
        "citation": definition["doi"],
        "surface": False,
        "procedure": "registered-template",
    }
