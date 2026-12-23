import copy
import gzip
import json

import numpy as np
import pytest

from brain_model.layers import julich_probabilities as layer
from brain_model.sources import ROOT

# Four voxels along x at -2..1 mm, three along y, two along z.
GRID = {"shape": [4, 3, 2], "voxel_to_mni_mm": [[1, 0, 0, -2], [0, 1, 0, 0], [0, 0, 1, 0], [0, 0, 0, 1]]}
MAPS = [("A", "lh"), ("A", "rh"), ("B", "lh"), ("B", "rh")]


def synthetic():
    """Two areas per side: A at y = 0, B at y = 1, each on its own side of x = 0; nothing at y = 2."""
    p = {key: np.zeros(GRID["shape"], np.float32) for key in MAPS}
    p["A", "lh"][:2, 0, :] = [[0.8, 0.2], [0.6, 0.001]]
    p["B", "lh"][:2, 1, :] = 0.4
    p["B", "lh"][1, 0, 0] = 0.4
    p["A", "rh"][2:, 0, :] = 0.6
    p["B", "rh"][3, 1, 1] = 1.0
    return p


def mpm(p, prefix):
    """The argmax label of a side's maps where any is above zero, as gray values 1 and 2."""
    stack = np.stack([p[area, prefix] for area in ("A", "B")])
    labels = np.where(stack.max(axis=0) > 0, stack.argmax(axis=0) + 1, 0)
    return labels, {1: MAPS.index(("A", prefix)), 2: MAPS.index(("B", prefix))}


def measured(p, points=((0, 0, 0),), read_mpm=None):
    definition = {"grid": GRID}
    return layer.measure(
        definition, MAPS, lambda area, prefix: p[area, prefix], read_mpm or (lambda prefix: mpm(p, prefix)),
        list(points),
    )


def dense(encoded):
    """Every stored value back on the full grid, one array per map."""
    counts, ids, values = layer.decode(encoded["payload"], encoded["shape"], encoded["entries"])
    grid = np.zeros((len(MAPS), *GRID["shape"]), np.uint8)
    cells = np.repeat(np.arange(len(counts)), counts)
    x, y, z = np.unravel_index(cells, encoded["shape"], order="F")
    cx, cy, cz = encoded["corner"]
    grid[ids, x + cx, y + cy, z + cz] = values
    return grid


def test_the_sparse_field_decodes_to_every_rounded_value_and_crops_to_the_stored_ones():
    p = synthetic()
    encoded, _, _ = measured(p)
    expected = np.stack([np.rint(p[key] * layer.STEPS) for key in MAPS]).astype(np.uint8)
    assert np.array_equal(dense(encoded), expected)
    # 0.001 rounds to nothing and is not stored; y = 2 holds nothing, so the crop stops at y = 1.
    assert encoded["entries"] == np.count_nonzero(expected)
    assert encoded["corner"] == [0, 0, 0] and encoded["shape"] == [4, 2, 2]


def test_a_point_reads_its_nearest_voxel_rounding_halves_up_and_none_off_the_grid():
    definition = {"grid": GRID}
    flat = layer.nearest_voxels(definition, [[-2.5, 0, 0], [-1.5, 0.49, 0.5], [1.4, 2.5, 1], [-2.51, 0, 0]])
    assert flat.tolist() == [0, 1 + 4 * (0 + 3 * 1), -1, -1]
    p = synthetic()
    _, _, sampled = measured(p, points=[[-1.5, 0.49, 0.5], [0.6, 5, 0]])
    assert sampled.tolist() == [[0, 0, 0, 0], [0, 0, 0, 0]]
    _, _, sampled = measured(p, points=[[-1.2, 0.3, -0.4], [0.5, 1, 1]])
    assert sampled.tolist() == [[153, 0, 102, 0], [0, 0, 0, 255]]


def test_the_side_and_mpm_checks_fall_for_a_map_on_the_wrong_side_or_a_mislabelled_mpm():
    p = synthetic()
    _, checks, _ = measured(p)
    assert checks == {"side_share": 1.0, "mpm_agreement": {"left": 1.0, "right": 1.0}}
    flipped = {**p, ("B", "rh"): p["B", "lh"]}
    assert measured(flipped)[1]["side_share"] == 0.75

    def swapped(prefix):
        labels, gray_to_map = mpm(p, prefix)
        return labels, {1: gray_to_map[2], 2: gray_to_map[1]} if prefix == "lh" else gray_to_map
    assert measured(p, read_mpm=swapped)[1]["mpm_agreement"] == {"left": 0.0, "right": 1.0}


def table_for(p):
    encoded, checks, _ = measured(p)
    payload = encoded.pop("payload")
    field_bytes = gzip.compress(payload, mtime=0)
    definition = {"grid": GRID, "areas": 2, "display_floor": 0.1,
                  "checks": {"side_share": 0.95, "mpm_agreement": 0.85}}
    table = {
        "grid": GRID, "steps": layer.STEPS, "display_floor": 0.1, "checks": checks,
        "areas": [{"name": area, "hemisphere": prefix} for area, prefix in MAPS],
        "field": {"byte_length": len(payload), "sha256": layer.sha256_bytes(field_bytes),
                  "decoded_sha256": layer.sha256_bytes(payload), **encoded},
    }
    return definition, table, field_bytes


def test_the_table_check_refuses_other_bytes_a_missing_area_or_a_failed_check():
    definition, table, field_bytes = table_for(synthetic())
    layer.check_table(definition, table, field_bytes)
    tampered = bytearray(field_bytes)
    tampered[-9] ^= 1
    with pytest.raises(ValueError, match="sha256"):
        layer.check_table(definition, table, bytes(tampered))
    short = copy.deepcopy(table)
    short["areas"] = short["areas"][:3]
    with pytest.raises(ValueError, match="names an area"):
        layer.check_table(definition, short, field_bytes)
    with pytest.raises(ValueError, match="display floor"):
        layer.check_table({**definition, "display_floor": 0.05}, table, field_bytes)
    failed = copy.deepcopy(table)
    failed["checks"]["mpm_agreement"]["right"] = 0.84
    with pytest.raises(ValueError, match="right maps fail"):
        layer.check_table(definition, failed, field_bytes)


def test_cortical_areas_must_be_on_the_surface_by_name_but_those_declared_absent_or_respelled():
    definition = {
        "not_on_surface": ["Area Pir"],
        "surface_spellings": [{"name": "Area X (A, B)", "hemisphere": "right", "surface": "Area X (A,B)"}],
    }
    table = {"areas": [
        {"name": name, "hemisphere": side, "kind": kind}
        for name, kind in (("Area X (A, B)", "cortical"), ("Area Y", "cortical"), ("Area Pir", "cortical"),
                           ("CA1", "subcortical"))
        for side in ("left", "right")
    ]}
    regions = [
        {"atlas": "julich", "source_name": name, "hemisphere": side}
        for name, side in (("Area X (A, B)", "left"), ("Area X (A,B)", "right"), ("Area Y", "left"),
                           ("Area Y", "right"))
    ]
    assert layer.surface_names(definition, table, regions) == 4
    with pytest.raises(ValueError, match="Area Y"):
        layer.surface_names(definition, table, [*regions[:3], {**regions[3], "atlas": "destrieux"}])
    with pytest.raises(ValueError, match="declared surface spelling"):
        layer.surface_names(definition, table, [regions[0], *regions[2:]])


def test_the_published_field_holds_the_source_maps_values_at_the_reference_points():
    definition = layer.read_definition()
    directory = ROOT / "public/models" / layer.SHARED
    table = json.loads((directory / layer.TABLE).read_text(encoding="utf-8"))
    counts = layer.check_table(definition, table, (directory / layer.FIELD).read_bytes())
    field = table["field"]
    _, ids, values = layer.decode(
        gzip.decompress((directory / layer.FIELD).read_bytes()), field["shape"], field["entries"]
    )
    start = np.concatenate([[0], np.cumsum(counts, dtype=np.int64)])
    shape, corner, crop = (np.array(definition["grid"]["shape"]), np.array(field["corner"]),
                           np.array(field["shape"]))
    reference = json.loads((ROOT / "web/src/lib/core/coordinates/julich-probabilities-reference.json").read_text(encoding="utf-8"))
    points = reference["points"]
    assert any(point["values"] for point in points) and any(not point["values"] for point in points)
    for point, flat in zip(points, layer.nearest_voxels(definition, [point["mni_mm"] for point in points])):
        stored = []
        if flat >= 0:
            voxel = np.array(np.unravel_index(flat, shape, order="F")) - corner
            if np.all((voxel >= 0) & (voxel < crop)):
                cell = np.ravel_multi_index(tuple(voxel), tuple(crop), order="F")
                stored = [[int(m), int(q)] for m, q in zip(ids[start[cell]:start[cell + 1]],
                                                          values[start[cell]:start[cell + 1]])]
        assert stored == point["values"], point["mni_mm"]
