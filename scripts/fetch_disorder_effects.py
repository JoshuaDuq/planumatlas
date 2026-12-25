"""Fetch the ENIGMA case–control tables config/disorder-effects.yaml pins and decide their significance.

Each table is downloaded from the ENIGMA Toolbox repository at the pinned commit, checked against its
sha256 and read row by row: the region, Cohen's d, the table's patient and control counts and the
p value its significance is decided by (the table's own FDR-corrected p where every row has one,
else Benjamini–Hochberg over its uncorrected p). A row of a table whose paper corrected more strictly
also says whether it passes that correction. A withheld table is not fetched. The checks fixed in the config run on the result;
data/disorder-effects.json is written only when all pass. The repository's licence is copied, after
its checksum, to the published licences.

    uv run python scripts/fetch_disorder_effects.py [--record]
"""

import argparse
import csv
import json
import sys
from pathlib import Path

import numpy as np
from scipy.stats import false_discovery_control, norm

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.layers.disorder_effects import DATA, LICENSE, MEASURES, read_definition
from brain_model.sources import ROOT, replace_sources, sha256
from scripts.download import download_file

CACHE = ROOT / "data/cache/disorder-effects"


def fetch(definition, name, digest):
    source = definition["source"]
    path = CACHE / Path(name).name
    url =f"https://raw.githubusercontent.com/{source['repository'].removeprefix('https://github.com/')}/{source['commit']}/{name}"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        print(f"downloading {name}", flush=True)
        download_file(url, path)
    if sha256(path) != digest:
        raise SystemExit(f"{name} checksum mismatch")
    return path, url


def p_value(text):
    """A published p; "<0.001" is read as its bound, which only makes a test more conservative."""
    text = text.strip()
    return float(text.removeprefix("<")) if text else None


def count(rows, column):
    """The table's median count over its rows, or None where it publishes none. Some write "1,465"."""
    values = [float(row[column].replace(",", "")) for row in rows if row.get(column, "").strip()]
    return round(float(np.median(values))) if values else None


def patient_column(header, name):
    """The one count column besides the controls': most tables write n_patients, bipolar I n_typeI."""
    counted = [column for column in header if column.startswith("n_") and column != "n_controls"]
    if len(counted) != 1:
        raise SystemExit(f"{name}: expected one patient count column, found {counted}")
    return counted[0]


def region_of(structure, measure, structures):
    """A row's [side, name]: `L_bankssts`, `L_bankssts_thickavg` or `Lbankssts` for thickness, `Lhippo` for volume."""
    side = {"L": "left", "R": "right"}[structure[0]]
    name = structure[1:].removeprefix("_")
    if measure == "thickness":
        return [side, name.removesuffix("_thickavg")]
    if name not in structures:
        raise SystemExit(f"Unknown subcortical structure {structure}")
    return [side, name]


def observed_p(rows, moved):
    """Each row's uncorrected p, a misplaced one read from the row that carries it."""
    printed = {row["Structure"].strip(): p_value(row.get("pobs") or "") for row in rows}
    if set(moved) != set(moved.values()) or not set(moved) <= printed.keys():
        raise SystemExit(f"p_from_row must rearrange the table's own rows: {moved}")
    return [printed[moved.get(name, name)] for name in printed]


def paper_keeps(name, rows, rule):
    """Whether each row passes the paper's own correction; the run stops unless as many do as it reports."""
    kept = []
    for row in rows:
        printed = row["pobs"].strip()
        # No p is zero: a printed one was rounded, so it comes from the effect and its standard error.
        bound = float(printed.removeprefix("<")) or 2 * norm.sf(abs(float(row["d_icv"]) / float(row["se_icv"])))
        kept.append(bool(bound <= rule["below"] if printed.startswith("<") else bound < rule["below"]))
    if sum(kept) != rule["regions"]:
        raise SystemExit(f"{name}: {sum(kept)} rows have p below {rule['below']}, the paper reports {rule['regions']}")
    return kept


def pools_sides(rows):
    """Whether every region has one estimate for both hemispheres: the study measured them together."""
    sides = {}
    for row in rows:
        side, name = row["region"]
        sides.setdefault(name, {})[side] = row["d"]
    return all(len(pair) == 2 and pair["left"] == pair["right"] for pair in sides.values())


def check_intervals(name, rows, observed):
    """Stop where a 95% interval in units of d and the row's p disagree at 0.05."""
    try:
        d, low, high = (np.array([float(row[column]) for row in rows]) for column in ("d_icv", "low_ci_icv", "up_ci_icv"))
    except (KeyError, ValueError):
        return False
    # An interval in other units is not centred on d. Bounds are printed to two decimals.
    if None in observed or np.any(np.abs((low + high) / 2 - d) > 0.0151):
        return False
    p = np.array(observed)
    contradicted = ((low > 0.005) | (high < -0.005)) & (p >= 0.05) | (low < -0.005) & (high > 0.005) & (p < 0.05)
    if contradicted.any():
        raise SystemExit(f"{name}: the interval and p disagree for "
                         f"{[row['Structure'].strip() for row, bad in zip(rows, contradicted) if bad]}")
    return True


def read_table(path, measure, structures, rate, table):
    """`table` is the config's entry for this file: its corrections and its paper's own correction."""
    moved = table.get("p_from_row", {})
    with path.open(newline="", encoding="utf-8") as handle:
        sample = handle.readline()
        handle.seek(0)
        reader = csv.DictReader(handle, delimiter=";" if ";" in sample else ",")
        rows = [row for row in reader if row["Structure"].strip() and row["d_icv"].strip()]
    corrected = [p_value(row.get("fdr_p") or "") for row in rows]
    regions = [region_of(row["Structure"].strip(), measure, structures) for row in rows]
    if len({tuple(region) for region in regions}) != len(regions):
        raise SystemExit(f"{path.name}: a region is listed twice")
    observed = observed_p(rows, moved)
    intervals_checked = check_intervals(path.name, rows, observed)
    derived = list(false_discovery_control(observed, method="bh")) if None not in observed else None
    if None not in corrected:
        route, decided = "published FDR", corrected
    elif derived is not None:
        route, decided = "Benjamini–Hochberg over the published p", derived
    else:
        raise SystemExit(f"{path.name}: neither an FDR p nor an uncorrected p on every row")
    both = [(c, d) for c, d in zip(corrected, derived or []) if c is not None]
    kept = paper_keeps(path.name, rows, table["paper_p"]) if "paper_p" in table else None
    patients, controls = count(rows, patient_column(reader.fieldnames, path.name)), count(rows, "n_controls")
    if table.get("groups_swapped"):
        patients, controls = controls, patients
    read = [
        {"region": region, "d": round(float(row["d_icv"]), 3), "significant": bool(p < rate)}
        for region, row, p in zip(regions, rows, decided)
    ]
    if kept is not None:
        read = [{**row, "significant_in_paper": keeps} for row, keeps in zip(read, kept)]
    return {
        "route": route,
        "intervals_checked": intervals_checked,
        "p_moved": sorted(moved),
        "groups_swapped": table.get("groups_swapped", False),
        "pooled": pools_sides(read),
        "patients": patients,
        "controls": controls,
        "fdr_agreement": float(sum((c < rate) == (d < rate) for c, d in both) / len(both)) if both else None,
        "rows": read,
    }


def check(definition, disorders):
    by_id = {disorder["id"]: disorder for disorder in disorders}
    results = []
    for rule in definition["validation"]:
        if "fdr_agreement_at_least" in rule:
            shares = [table["fdr_agreement"] for disorder in disorders for table in disorder["measures"].values()
                      if table["fdr_agreement"] is not None]
            results.append({**rule, "found": min(shares), "passed": min(shares) >= rule["fdr_agreement_at_least"]})
            continue
        rows = {tuple(row["region"]): row["d"] for row in by_id[rule["disorder"]]["measures"][rule["measure"]]["rows"]}
        found, passed = {}, True
        if "most_negative" in rule:
            lowest = min(rows, key=rows.get)
            found["most_negative"] = list(lowest)
            passed &= lowest == tuple(rule["most_negative"])
        for sign, expected in (("negative", -1), ("positive", 1)):
            for region in rule.get(sign, []):
                found[" ".join(region)] = rows[tuple(region)]
                passed &= np.sign(rows[tuple(region)]) == expected
        results.append({**rule, "found": found, "passed": bool(passed)})
    return results


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--record", action="store_true", help="add the result to data/sources.json")
    args = parser.parse_args()
    definition = read_definition()
    directory, rate = definition["source"]["directory"], definition["false_discovery_rate"]
    origins, disorders = [], []
    for disorder in definition["disorders"]:
        measures = {}
        for measure in MEASURES:
            table = disorder[measure]
            if "withheld" in table:
                continue
            name, digest = table["file"]
            path, url = fetch(definition, f"{directory}/{name}", digest)
            origins.append({"url": url, "sha256": digest})
            measures[measure] = {"file": name, **read_table(path, measure, definition["structures"], rate, table)}
        disorders.append({"id": disorder["id"], "measures": measures})
        print(disorder["id"], {m: f"{sum(r['significant'] for r in t['rows'])}/{len(t['rows'])} ({t['route']})"
                               for m, t in measures.items()})
    validation = check(definition, disorders)
    for result in validation:
        print("PASS" if result["passed"] else "FAIL", {k: v for k, v in result.items() if k != "passed"})
    if not all(result["passed"] for result in validation):
        raise SystemExit("Not written: a check fixed in the config failed")
    licence, digest = definition["source"]["license"]
    path, url = fetch(definition, licence, digest)
    LICENSE.write_bytes(path.read_bytes())
    origins.append({"url": url, "sha256": digest})
    DATA.write_text(json.dumps({
        "derivation": {"commit": definition["source"]["commit"], "false_discovery_rate": rate},
        "disorders": disorders,
        "validation": validation,
    }, indent=1, ensure_ascii=False) + "\n", encoding="utf-8", newline="\n")
    print(f"{DATA.relative_to(ROOT)}: {len(disorders)} disorders")
    if args.record:
        record(origins)
    else:
        print("Re-run with --record to register the result in data/sources.json.")


def record(origins):
    definition = read_definition()
    replace_sources([
        (DATA, {
            "derived_from": origins[:-1],
            "procedure": (
                "scripts/fetch_disorder_effects.py: each pinned ENIGMA Toolbox table's Cohen's d per region, "
                "significant where its FDR-corrected p (published, else Benjamini–Hochberg) is below "
                f"{definition['false_discovery_rate']}"
            ),
            "citation": f"https://pubmed.ncbi.nlm.nih.gov/{definition['source']['pmid']}/",
            "license": definition["license"],
        }),
        (LICENSE, {
            "url": origins[-1]["url"],
            "license": definition["license"],
        }),
    ])


if __name__ == "__main__":
    main()
