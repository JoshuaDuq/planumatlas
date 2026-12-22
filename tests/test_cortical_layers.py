import numpy as np
import pytest

from brain_model.layers import cortical_layers
from tests.definitions import read_changed_definition
from tests.script_support import load_script

fetch = load_script("fetch_cortical_layers")
DEFINITION = cortical_layers.read_definition()


@pytest.mark.parametrize("change", [
    lambda d: d["cells"]["datasets"][0]["patches"].append(d["cells"]["datasets"][0]["patches"][0]),
    lambda d: d["cells"]["datasets"][0]["patches"][0].pop(),
    # Motor_4a's first pinned patch also listed as unverified.
    lambda d: d["cells"]["unverified"].append(["Motor_4a", "3121", "0001"]),
    lambda d: d["bigbrain"].pop("pmid"),
])
def test_definition_refuses_an_unpinned_file_or_a_patch_pinned_twice(tmp_path, change):
    with pytest.raises(ValueError):
        read_changed_definition(cortical_layers, tmp_path / "cortical-layers.yaml", change)


def test_a_layers_cells_per_volume_divide_its_count_by_its_area_times_the_shrinkage_corrected_section():
    patches = [{"cells": [50, 0, 0, 0, 0, 100], "area_um2": [5e5, 1, 1, 1, 1, 2e6]}]
    # A 20 µm section, 1.931^(1/3) = 1.2453 times thicker before shrinkage; (0.1 mm)³ = 10⁶ µm³.
    depth = 20 * 1.931 ** (1 / 3)
    expected = [50 / (5e5 * depth) * 1e6, 0, 0, 0, 0, 100 / (2e6 * depth) * 1e6]
    np.testing.assert_allclose(cortical_layers.densities(DEFINITION, patches)[0], expected)


def test_the_fetch_counts_cells_in_layers_one_to_six_and_reads_six_layer_areas_in_order(tmp_path):
    segments = tmp_path / "segments.txt"
    segments.write_text("# x y area(micron**2) layer label\n"
                        "1 2 30 0 1\n1 2 30 1 2\n1 2 30 4 3\n1 2 30 4 4\n1 2 30 7 5\n")
    assert fetch.count_cells(segments) == [1, 0, 0, 2, 0, 0]
    segments.write_text("# x y area layer label\n1 2 30 8 1\n")
    with pytest.raises(SystemExit, match="layer 8"):
        fetch.count_cells(segments)
    layers = tmp_path / "layerinfo.txt"
    rows = "\n".join(f"{index} {name} {index * 100}.5 10" for index, name in enumerate(cortical_layers.LAYERS, 1))
    layers.write_text(f"# Number Name Area(micron**2) AvgThickness(micron)\n{rows}\n")
    assert fetch.read_layer_areas(layers) == [100.5, 200.5, 300.5, 400.5, 500.5, 600.5]
    layers.write_text(rows.replace("4 IV", "4 V") + "\n")
    with pytest.raises(SystemExit, match="expected layers"):
        fetch.read_layer_areas(layers)


def julich(names):
    return [
        {"id": f"julich:{side}:{index}", "atlas": "julich", "hemisphere": side, "kind": "cortex", "source_name": name}
        for side in ("left", "right") for index, name in enumerate(names)
    ]


def test_an_areas_densities_reach_its_julich_brain_region_in_both_hemispheres_and_a_missing_area_stops_the_build():
    areas = [dataset["area"] for dataset in DEFINITION["cells"]["datasets"]]
    regions = cortical_layers.partition(julich([*areas, "Area without patches"]))["cells"]["regions"]
    first = DEFINITION["cells"]["datasets"][0]["key"]
    assert regions["julich:left:0"] == regions["julich:right:0"] == first
    assert len(regions) == 2 * len(areas)
    with pytest.raises(ValueError, match="0 left Julich-Brain regions"):
        cortical_layers.partition(julich(areas[1:]))
