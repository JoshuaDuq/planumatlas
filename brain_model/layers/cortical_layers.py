"""Cell densities by cortical layer in BigBrain, carried to the Julich-Brain area of the same name.

EBRAINS publishes image patches of twelve Julich-Brain areas cut from one post-mortem brain's
sections, with the layers drawn by hand and the cell bodies segmented. An area's densities reach its
region by name alone, in both hemispheres, as receptor fingerprints do.
"""

import json
import re

import numpy as np
import yaml

from ..sources import HEMISPHERES, ROOT
from ..sources import write_compact_json as write

ATLAS_ID = "cortical-layers"
FILENAME = "cortical-layers.json"
DEFINITION = ROOT / "config/cortical-layers.yaml"
CELLS = ROOT / "data/cortical-layer-cells.json"
LAYERS = ("I", "II", "III", "IV", "V", "VI")
CELL_ATLAS = "julich"
DOI = re.compile(r"https://doi\.org/10\.\d{4,9}/\S+")
SHA256 = re.compile(r"[0-9a-f]{64}")


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
    for field in ("label", "license"):
        if not definition.get(field):
            raise ValueError(f"The layer cell densities need a {field}")
    source = definition["bigbrain"]
    if not (source.get("short") and source.get("citation") and DOI.fullmatch(source.get("doi", ""))
            and isinstance(source.get("pmid"), int)):
        raise ValueError("BigBrain needs a short name, citation, DOI and PMID")
    cells = definition["cells"]
    if not (DOI.fullmatch(cells["method_doi"]) and cells["section_thickness_um"] > 0
            and cells["volumetric_shrinkage"] >= 1):
        raise ValueError("The cell counts need their method's DOI, section thickness and shrinkage factor")
    keys = [dataset["key"] for dataset in cells["datasets"]]
    if len(set(keys)) != len(keys) or len({dataset["area"] for dataset in cells["datasets"]}) != len(keys):
        raise ValueError("Each cell dataset has its own key and area")
    for dataset in cells["datasets"]:
        if set(dataset) != {"key", "area", "doi", "patches"} or not DOI.fullmatch(dataset["doi"]):
            raise ValueError(f"Cell dataset {dataset.get('key')} has fields {sorted(dataset)}")
        patches = [(section, patch) for section, patch, *_ in dataset["patches"]]
        if not patches or len(set(patches)) != len(patches) or not all(
            len(entry) == 5 and all(re.fullmatch(r"\d{4}", part) for part in entry[:2])
            and all(SHA256.fullmatch(digest) for digest in entry[2:])
            for entry in dataset["patches"]
        ):
            raise ValueError(f"Cell dataset {dataset['key']}: each patch needs its section, id and three sha256")
    pinned = {(dataset["key"], section, patch)
              for dataset in cells["datasets"] for section, patch, *_ in dataset["patches"]}
    if any(tuple(entry) in pinned or entry[0] not in keys for entry in cells["unverified"]):
        raise ValueError("An unverified patch is pinned too or names no dataset")
    return definition


def read_cells(definition, path=CELLS):
    """The fetched patches, checked against the datasets and patches the definition pins."""
    data = json.loads(path.read_text(encoding="utf-8"))
    datasets = definition["cells"]["datasets"]
    if [dataset["key"] for dataset in data["datasets"]] != [dataset["key"] for dataset in datasets]:
        raise ValueError(f"{path.name} does not hold the configured datasets in order")
    for fetched, dataset in zip(data["datasets"], datasets):
        pinned = [[section, patch] for section, patch, *_ in dataset["patches"]]
        if [[patch["section"], patch["patch"]] for patch in fetched["patches"]] != pinned:
            raise ValueError(f"{dataset['key']}: the fetched patches are not the pinned ones")
        for patch in fetched["patches"]:
            if len(patch["cells"]) != len(LAYERS) or len(patch["area_um2"]) != len(LAYERS) or not all(
                count >= 0 for count in patch["cells"]
            ) or not all(area > 0 for area in patch["area_um2"]):
                raise ValueError(f"{dataset['key']} {patch['section']}/{patch['patch']}: six counts and six areas")
    return data


def densities(definition, patches):
    """Cells per (0.1 mm)³ in each layer of each patch, shrinkage corrected as the datasets' own reports are.

    A layer's volume is its area in the section times the section's thickness, the thickness alone
    corrected by the linear shrinkage (the cube root of the volumetric factor), as siibra reproduces
    the reports; (0.1 mm)³ is 10⁶ µm³.
    """
    cells = definition["cells"]
    depth = cells["section_thickness_um"] * np.cbrt(cells["volumetric_shrinkage"])
    counts = np.array([patch["cells"] for patch in patches], float)
    areas = np.array([patch["area_um2"] for patch in patches], float)
    return counts / (areas * depth) * 1e6


def assign_cells(regions, definition):
    """Each cell dataset's Julich-Brain area, in both hemispheres, by region id."""
    if not any(region["atlas"] == CELL_ATLAS for region in regions):
        return {}
    by_name = {}
    for region in regions:
        if region["atlas"] == CELL_ATLAS and region["kind"] == "cortex":
            by_name.setdefault((region["hemisphere"], region["source_name"]), []).append(region["id"])
    assigned = {}
    for dataset in definition["cells"]["datasets"]:
        for hemisphere in HEMISPHERES.values():
            found = by_name.get((hemisphere, dataset["area"]), [])
            if len(found) != 1:
                raise ValueError(f"{len(found)} {hemisphere} Julich-Brain regions are named {dataset['area']}")
            assigned[found[0]] = dataset["key"]
    return dict(sorted(assigned.items()))


def partition(regions):
    definition = read_definition()
    fetched = {dataset["key"]: dataset for dataset in read_cells(definition)["datasets"]}
    datasets = []
    for dataset in definition["cells"]["datasets"]:
        values = densities(definition, fetched[dataset["key"]]["patches"])
        datasets.append({
            "key": dataset["key"],
            "area": dataset["area"],
            "doi": dataset["doi"],
            "patches": len(values),
            "mean": np.round(values.mean(axis=0), 1).tolist(),
            "sd": np.round(values.std(axis=0, ddof=1), 1).tolist(),
        })
    return {
        "id": ATLAS_ID,
        "layers": list(LAYERS),
        "cells": {"datasets": datasets, "regions": assign_cells(regions, definition)},
    }


def metadata(definition):
    return {
        "id": ATLAS_ID,
        "file": FILENAME,
        "label": definition["label"],
        "license": definition["license"],
        "citations": [definition["bigbrain"]["doi"], definition["cells"]["method_doi"],
                      *(dataset["doi"] for dataset in definition["cells"]["datasets"])],
        "method": (
            "The EBRAINS patches' detected cells per layer over the layer's shrinkage-corrected volume, averaged "
            "over patches, carried to the Julich-Brain area of the same name in both hemispheres"
        ),
    }


def export(config, regions):
    write(config["output_directory"] / FILENAME, partition(regions))
    return metadata(read_definition())


def validate(config, manifest):
    """The published file and record are what the fetched patches give now."""
    value = partition(manifest["regions"])
    if manifest["cortical_layers"] != metadata(read_definition()):
        raise ValueError("Manifest cortical-layer metadata mismatch")
    if json.loads((config["output_directory"] / FILENAME).read_text(encoding="utf-8")) != value:
        raise ValueError("The published layer cell densities differ from the fetched patches")
    return {
        "areas": len(value["cells"]["datasets"]),
        "patches": sum(dataset["patches"] for dataset in value["cells"]["datasets"]),
        "regions": len(value["cells"]["regions"]),
    }


def limitations():
    patches = [len(dataset["patches"]) for dataset in read_definition()["cells"]["datasets"]]
    return [
        ("Layer cell densities are one brain's: BigBrain, a man of 65 examined post mortem. They count every "
         f"cell body a network detected in {min(patches)} to {max(patches)} patches per area, not neurons alone, "
         "and reach a region only by the name of the Julich-Brain area the patches were cut from; both "
         "hemispheres show the same values."),
        ("The BigBrain cell datasets are CC BY-NC-SA 4.0: non-commercial use only, and derived work is "
         "shared alike."),
    ]
