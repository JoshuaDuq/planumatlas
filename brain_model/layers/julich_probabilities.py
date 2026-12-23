"""Julich-Brain probabilities: each cytoarchitectonic area's probability at an MNI coordinate.

scripts/fetch_julich_probabilities.py reads Julich-Brain 3.1's 207-area MNI152 probability maps into
one sparse file and its area table under public/models/mni152nlin2009casym. Every anatomy shares
them, because the values belong to the coordinate, not to the brain it lands on. Each anatomy's
manifest points to the table; the build checks the files and that the table's cortical areas are the
anatomy's Julich parcels by name.

The file holds, for each 1 mm voxel of a crop of the maps' grid (x fastest), the number of areas
stored there (uint8), then every stored area's map index (uint16, little-endian) and then its value
(uint8), voxel by voxel and in map order within a voxel. A value is round(255 p); 0 is not stored.
"""

import gzip
import hashlib
import json
import re

import numpy as np
import yaml

from ..sources import ROOT, declares, sha256

LAYER = "julich_probabilities"
DEFINITION = ROOT / "config/julich-probabilities.yaml"
SHARED = "mni152nlin2009casym"
TABLE = "julich-probabilities.json"
FIELD = "julich-probabilities.field"
SIDES = (("lh", "left"), ("rh", "right"))
STEPS = 255
SHA256 = re.compile(r"[0-9a-f]{64}")


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
    for field in ("label", "version", "bucket", "space", "dataset", "license"):
        if not definition.get(field):
            raise ValueError(f"The Julich-Brain probabilities need a {field}")
    for folder in ("maps", "mpm"):
        entry = definition[folder]
        if not entry.get("folder") or not SHA256.fullmatch(entry["tree_sha256"]) or entry["files"] < 1:
            raise ValueError(f"{folder} needs its folder, file count and tree_sha256")
    affine = np.array(definition["grid"]["voxel_to_mni_mm"], float)
    if (
        len(definition["grid"]["shape"]) != 3
        or affine.shape != (4, 4)
        or not np.array_equal(affine[3], [0, 0, 0, 1])
        or np.count_nonzero(affine[:3, :3] - np.diag(np.diag(affine[:3, :3]))) != 0
        or not np.all(np.diag(affine)[:3] > 0)
    ):
        raise ValueError("The grid needs a shape and a positive axis-aligned voxel-to-MNI affine")
    if not 0 < definition["display_floor"] < 1:
        raise ValueError("The display floor is a probability")
    if not all(0 < value <= 1 for value in definition["checks"].values()):
        raise ValueError("Each check's bar is a share")
    citations = definition["citations"]
    if not citations or not all(
        entry.get("citation") and str(entry.get("doi")).startswith("https://doi.org/")
        and isinstance(entry.get("pmid"), int)
        for entry in citations
    ):
        raise ValueError("Each citation needs its reference, DOI URL and PMID")
    return definition


def sha256_bytes(data):
    return hashlib.sha256(data).hexdigest()


def is_declared(config):
    return declares(config, LAYER)


def shared_directory(config):
    return config["output_directory"].parent / SHARED


def inputs(config):
    return [DEFINITION, shared_directory(config) / TABLE, shared_directory(config) / FIELD]


def area_kind(record):
    """`gap` for a gap map, which marks cortex not yet mapped; else the area record's own type."""
    name, kind = record["area"]["name"], record["area"]["type"]
    if name.endswith("(GapMap)"):
        return "gap"
    if kind not in ("cortical", "subcortical", "transition"):
        raise ValueError(f"{name}: unknown area type {kind}")
    return kind


def nearest_voxels(definition, points):
    """Each MNI point's nearest voxel as an index into the grid's x-fastest order, or -1 off the grid."""
    shape = np.array(definition["grid"]["shape"])
    affine = np.array(definition["grid"]["voxel_to_mni_mm"], float)
    homogeneous = np.column_stack([np.asarray(points, float), np.ones(len(points))])
    voxels = np.floor((homogeneous @ np.linalg.inv(affine).T)[:, :3] + 0.5).astype(int)
    inside = np.all((voxels >= 0) & (voxels < shape), axis=1)
    flat = voxels[:, 0] + shape[0] * (voxels[:, 1] + shape[1] * voxels[:, 2])
    return np.where(inside, flat, -1)


def measure(definition, maps, read_map, read_mpm, points):
    """One pass over every map: the sparse encoding, the checks, and the stored values at `points`.

    maps: (area, prefix) pairs in map order. read_map(area, prefix): its probabilities on the grid.
    read_mpm(prefix): that side's maximum-probability labels on the grid and the map index of each.
    """
    shape = tuple(definition["grid"]["shape"])
    affine = np.array(definition["grid"]["voxel_to_mni_mm"], float)
    size = int(np.prod(shape))
    x_mm = affine[0, 0] * np.arange(shape[0]) + affine[0, 3]
    best = {prefix: (np.zeros(size, np.float32), np.full(size, -1, np.int32)) for prefix, _ in SIDES}
    lateral, voxels, ids, values = [], [], [], []
    at = nearest_voxels(definition, points)
    sampled = np.zeros((len(points), len(maps)), np.uint8)
    for index, (area, prefix) in enumerate(maps):
        p = np.asarray(read_map(area, prefix), np.float32)
        if p.shape != shape:
            raise ValueError(f"{area} {prefix}: grid {p.shape}, not {shape}")
        if p.min() < 0 or p.max() > 1:
            raise ValueError(f"{area} {prefix}: a value outside [0, 1]")
        weight = p.sum(axis=(1, 2), dtype=np.float64)
        centroid = (weight * x_mm).sum() / weight.sum()
        lateral.append(centroid < 0 if prefix == "lh" else centroid > 0)
        flat = p.ravel(order="F")
        value, argmax = best[prefix]
        better = flat > value
        value[better] = flat[better]
        argmax[better] = index
        q = np.rint(flat * STEPS)
        keep = np.flatnonzero(q >= 1)
        voxels.append(keep)
        ids.append(np.full(len(keep), index, np.uint16))
        values.append(q[keep].astype(np.uint8))
        sampled[:, index] = np.where(at >= 0, q[np.maximum(at, 0)], 0)
    agreement = {}
    for prefix, side in SIDES:
        labels, gray_to_map = read_mpm(prefix)
        labels = np.asarray(labels).ravel(order="F")
        lookup = np.full(int(labels.max()) + 1, -2)
        for gray, index in gray_to_map.items():
            lookup[gray] = index
        labelled = labels > 0
        agreement[side] = round(float(np.mean(best[prefix][1][labelled] == lookup[labels[labelled]])), 4)
    checks = {"side_share": round(float(np.mean(lateral)), 4), "mpm_agreement": agreement}
    voxels, ids, values = (np.concatenate(array) for array in (voxels, ids, values))
    order = np.lexsort((ids, voxels))
    return encode(shape, voxels[order], ids[order], values[order]), checks, sampled


def encode(shape, voxels, ids, values):
    """The crop and payload for entries sorted by voxel (x-fastest index), then map."""
    counts = np.bincount(voxels, minlength=int(np.prod(shape))).reshape(shape, order="F")
    if counts.max() > np.iinfo(np.uint8).max:
        raise ValueError("More areas at one voxel than a byte counts")
    occupied = np.argwhere(counts > 0)
    corner, end = occupied.min(axis=0), occupied.max(axis=0) + 1
    crop = counts[tuple(slice(a, b) for a, b in zip(corner, end))]
    payload = (crop.astype(np.uint8).tobytes(order="F") + ids.astype("<u2").tobytes()
               + values.astype(np.uint8).tobytes())
    return {"corner": corner.tolist(), "shape": (end - corner).tolist(), "entries": len(values),
            "payload": payload}


def decode(payload, crop_shape, entries):
    cells = int(np.prod(crop_shape))
    if len(payload) != cells + 3 * entries:
        raise ValueError("The probability field's length does not match its crop and entries")
    counts = np.frombuffer(payload, np.uint8, cells)
    if int(counts.sum(dtype=np.int64)) != entries:
        raise ValueError("The probability field's counts do not add up to its entries")
    ids = np.frombuffer(payload, "<u2", entries, cells)
    values = np.frombuffer(payload, np.uint8, entries, cells + 2 * entries)
    return counts, ids, values


def check_table(definition, table, field_bytes):
    """The table's own record of the field holds, and the field decodes to it."""
    field = table["field"]
    if sha256_bytes(field_bytes) != field["sha256"]:
        raise ValueError(f"{FIELD} does not match its table's sha256")
    payload = gzip.decompress(field_bytes)
    if len(payload) != field["byte_length"] or sha256_bytes(payload) != field["decoded_sha256"]:
        raise ValueError(f"{FIELD} decodes to other bytes than its table records")
    counts, ids, values = decode(payload, field["shape"], field["entries"])
    if ids.max() >= len(table["areas"]) or values.min() < 1:
        raise ValueError("The probability field names an area or holds a value its table lacks")
    end = np.add(field["corner"], field["shape"])
    if min(field["corner"]) < 0 or np.any(end > definition["grid"]["shape"]):
        raise ValueError("The probability field's crop leaves the grid")
    if table["grid"] != definition["grid"] or table["steps"] != STEPS:
        raise ValueError("The table's grid or steps differ from the definition")
    if table["display_floor"] != definition["display_floor"]:
        raise ValueError("The table's display floor differs from the definition")
    if len(table["areas"]) != 2 * definition["areas"]:
        raise ValueError(f"The table lists {len(table['areas'])} maps, not two per area")
    if table["checks"]["side_share"] < definition["checks"]["side_share"]:
        raise ValueError(f"The maps fail the side check: {table['checks']['side_share']}")
    for side, agreement in table["checks"]["mpm_agreement"].items():
        if agreement < definition["checks"]["mpm_agreement"]:
            raise ValueError(f"The {side} maps fail the MPM check: {agreement}")
    return counts


def surface_names(definition, table, regions):
    """Each cortical area on this anatomy's Julich parcels by name and side, but those declared absent;
    a declared spelling stands for the surface atlas's own."""
    parcels = {(region["source_name"], region["hemisphere"]) for region in regions
               if region["atlas"] == "julich"}
    spelled = {(entry["name"], entry["hemisphere"]): entry["surface"]
               for entry in definition["surface_spellings"]}
    if not all((surface, side) in parcels for (_, side), surface in spelled.items()):
        raise ValueError("A declared surface spelling names no parcel on this anatomy")
    cortical = {(spelled.get((area["name"], area["hemisphere"]), area["name"]), area["hemisphere"])
                for area in table["areas"] if area["kind"] == "cortical"}
    missing = {name for name, _ in cortical - parcels}
    if missing != set(definition["not_on_surface"]):
        raise ValueError(f"Cortical areas off this anatomy's Julich parcels: {sorted(missing)}")
    return len(cortical & parcels)


def export(config, regions):
    definition = read_definition()
    directory = shared_directory(config)
    table = json.loads((directory / TABLE).read_text(encoding="utf-8"))
    check_table(definition, table, (directory / FIELD).read_bytes())
    named = surface_names(definition, table, regions)
    return {
        "label": definition["label"],
        "table_file": f"../{SHARED}/{TABLE}",
        "sha256": sha256(directory / TABLE),
        "space": definition["space"],
        "named_on_surface": named,
    }


def validate(config, manifest):
    """The shared files decode as their table says, and this anatomy's parcels carry its cortical names."""
    if manifest[LAYER] != export(config, manifest["regions"]):
        raise ValueError("Manifest Julich-Brain probabilities metadata mismatch")
    table = json.loads((shared_directory(config) / TABLE).read_text(encoding="utf-8"))
    return {**table["checks"], "named_on_surface": manifest[LAYER]["named_on_surface"]}


def limitations():
    definition = read_definition()
    return [
        (
            "Julich-Brain probabilities belong to the MNI152NLin2009cAsym coordinate, not to this brain: each "
            "is the share of the post-mortem brains mapped for an area in which the area covered that point "
            "after their registration to the template. They are read at the nearest 1 mm voxel and stored to "
            f"1/{STEPS}. Julich-Brain's surface map on this brain, which the sphere's shares count, was made from "
            "the same brains by another route, so the area it gives the largest share can differ from the most "
            f"probable one. A coordinate in SPM12's space has none. Version {definition['version']}."
        ),
    ]
