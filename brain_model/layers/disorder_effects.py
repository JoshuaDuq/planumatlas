"""Case–control differences in disorders, from the ENIGMA working groups' published tables.

scripts/fetch_disorder_effects.py reads each pinned table into data/disorder-effects.json and decides
which rows survive its false discovery rate. Here each row is carried to its region: a cortical row to
the Desikan-Killiany region of its name and hemisphere, a subcortical one to the aseg structure the
config names. A row with no region stops the build. Only significant differences are published. A
withheld measure publishes its reason in place of its study.
"""

import json

import yaml

from ..sources import ROOT, sha256
from ..sources import write_compact_json as write

ATLAS_ID = "disorder-effects"
FILENAME = "disorder-effects.json"
DEFINITION = ROOT / "config/disorder-effects.yaml"
DATA = ROOT / "data/disorder-effects.json"
# The repository's licence, which its BSD terms require be shipped with the tables' values.
LICENSE = ROOT / "public/models/licenses/ENIGMA-Toolbox-BSD-3-Clause.txt"
CORTICAL_ATLAS = "desikan"
MEASURES = ("thickness", "volume")


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
    scale = definition["d_scale"]
    if not 0 < scale["split"] < 1 or any(
        len(scale[side]) != 2 or any(len(color) != 3 or not all(0 <= v <= 255 for v in color) for color in scale[side])
        for side in ("smaller", "larger")
    ):
        raise ValueError("The d scale needs a split between 0 and 1 and two RGB colours each way")
    if not isinstance(definition["source"].get("pmid"), int):
        raise ValueError("The source needs a PMID")
    ids = [disorder["id"] for disorder in definition["disorders"]]
    if len(set(ids)) != len(ids):
        raise ValueError("A disorder is listed twice")
    for disorder in definition["disorders"]:
        # A YAML comma left unquoted cuts a name short; both languages must be present.
        if set(disorder["name"]) != {"en", "fr"} or not all(disorder["name"].values()):
            raise ValueError(f"{disorder['id']}: a name in English and French")
        for measure in MEASURES:
            table = disorder[measure]
            for text in ("population", "note", "withheld"):
                if text in table and (set(table[text]) != {"en", "fr"} or not all(table[text].values())):
                    raise ValueError(f"{disorder['id']} {measure}: {text} needs English and French")
            if "withheld" in table:
                if set(table) != {"withheld"}:
                    raise ValueError(f"{disorder['id']} {measure}: a withheld measure names no table")
                continue
            if not isinstance(table["pmid"], int) or len(table["file"]) != 2:
                raise ValueError(f"{disorder['id']} {measure}: a pinned file and its paper's PMID")
            if "paper_p" in table and "note" not in table:
                raise ValueError(f"{disorder['id']} {measure}: a note on the paper's stricter correction")
    return definition


def read_data(path=DATA):
    data = json.loads(path.read_text(encoding="utf-8"))
    if not all(check["passed"] for check in data["validation"]):
        raise ValueError("Disorder effects published despite a failed check")
    return data


def region_ids(regions, definition):
    """[side, name] of a table row to its region id: Desikan by name, aseg by the config's label."""
    cortical = {(region["hemisphere"], region["source_name"]): region["id"]
                for region in regions if region["atlas"] == CORTICAL_ATLAS and region["kind"] == "cortex"}
    labels = {(region["hemisphere"], region["source_label_id"]): region["id"]
              for region in regions if region["atlas"] == "aseg"}
    subcortical = {(side, name): labels.get((side, label))
                   for name, sides in definition["structures"].items() for side, label in sides.items()}
    return {"thickness": cortical, "volume": subcortical}


def partition(regions):
    definition = read_definition()
    data = {disorder["id"]: disorder for disorder in read_data()["disorders"]}
    ids = region_ids(regions, definition)
    disorders, reported = [], set()
    for record in definition["disorders"]:
        effects, measures, withheld, beyond_paper = {}, {}, {}, []
        for measure in MEASURES:
            if "withheld" in record[measure]:
                withheld[measure] = record[measure]["withheld"]
                continue
            table = data[record["id"]]["measures"][measure]
            for row in table["rows"]:
                region = ids[measure].get(tuple(row["region"]))
                if region is None:
                    raise ValueError(f"{record['id']} {measure}: no region for {row['region']}")
                reported.add(region)
                if row["significant"]:
                    effects[region] = row["d"]
                    if not row.get("significant_in_paper", True):
                        beyond_paper.append(region)
            measures[measure] = {
                "pmid": record[measure]["pmid"],
                "patients": table["patients"],
                "controls": table["controls"],
                "tested": len(table["rows"]),
                # One estimate for the two hemispheres, which both of a pair's regions then carry.
                **({"pooled": True} if table["pooled"] else {}),
                **{key: record[measure][key] for key in ("population", "note") if key in record[measure]},
            }
        disorders.append({
            "id": record["id"], "name": record["name"], "measures": measures, "effects": effects,
            **({"withheld": withheld} if withheld else {}),
            # Significant at this file's rate and not after the paper's own, stricter correction.
            **({"beyond_paper": beyond_paper} if beyond_paper else {}),
        })
    return {
        "id": ATLAS_ID,
        "source": {key: definition["source"][key] for key in ("short", "citation", "pmid", "repository", "commit")},
        "false_discovery_rate": definition["false_discovery_rate"],
        "d_scale": definition["d_scale"],
        # Every region some table reports, so a sheet can say none of them differs there.
        "regions": sorted(reported),
        "disorders": disorders,
    }


def metadata():
    definition = read_definition()
    source = definition["source"]
    return {
        "id": ATLAS_ID,
        "file": FILENAME,
        "label": definition["label"],
        "license": definition["license"],
        "license_file": f"../licenses/{LICENSE.name}",
        "citations": [f"{source['repository']}/tree/{source['commit']}/{source['directory']}",
                      f"https://pubmed.ncbi.nlm.nih.gov/{source['pmid']}/"],
        "method": (
            "Each ENIGMA working group's case–control Cohen's d (patients minus controls, with the study's own "
            "covariates) per Desikan-Killiany region's cortical thickness and per subcortical volume, as the ENIGMA "
            "Toolbox republishes it; a region carries a difference only where its table's false discovery rate "
            f"stays below {definition['false_discovery_rate']}"
        ),
    }


def export(config, regions):
    write(config["output_directory"] / FILENAME, partition(regions))
    return metadata()


def validate(config, manifest):
    if manifest["disorder_effects"] != metadata():
        raise ValueError("Manifest disorder effects metadata mismatch")
    published = json.loads((config["output_directory"] / FILENAME).read_text(encoding="utf-8"))
    if published != partition(manifest["regions"]):
        raise ValueError("Disorder effects assignments changed")
    if sha256(LICENSE) != read_definition()["source"]["license"][1]:
        raise ValueError(f"{LICENSE.name} is not the pinned repository licence")
    return {
        disorder["id"]: {
            "regions": len(disorder["effects"]),
            "smaller": sum(d < 0 for d in disorder["effects"].values()),
            "larger": sum(d > 0 for d in disorder["effects"].values()),
        }
        for disorder in published["disorders"]
    }


def limitations():
    return [
        ("Disorder effects are group differences between thousands of patients and controls scanned elsewhere, "
         "reported per Desikan-Killiany region and FreeSurfer structure, not measured in this brain. The groups "
         "overlap at every effect size shown, by about 92% at d 0.2 and 34% at d 1.9, so no difference describes "
         "one person. Some studies report one value for the two hemispheres together. Medication, illness duration and site differ between "
         "the cohorts and are only partly adjusted for."),
    ]
