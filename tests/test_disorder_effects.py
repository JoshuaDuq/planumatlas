import json

import pytest
import yaml
from scipy.stats import false_discovery_control

from brain_model.layers import disorder_effects
from brain_model.sources import ROOT
from tests.regions import published_regions
from tests.script_support import load_script

fetch = load_script("fetch_disorder_effects")
STRUCTURES = yaml.safe_load(disorder_effects.DEFINITION.read_text(encoding="utf-8"))["structures"]


def write_table(path, header, rows, delimiter=","):
    path.write_text("\n".join(delimiter.join(row) for row in [header, *rows]) + "\n")
    return path


def test_a_table_with_fdr_on_every_row_is_decided_by_it(tmp_path):
    header = ["CorticalThickness", "Structure", "d_icv", "n_controls", "n_patients", "pobs", "fdr_p"]
    path = write_table(tmp_path / "t.csv", header, [
        # Uncorrected p alone would call both significant; the published FDR keeps only the first.
        ["X", "L_bankssts", "-0.2", "100", "90", "0.001", "0.01"],
        ["X", "R_cuneus_thickavg", "0.1", "110", "95", "0.004", "0.06"],
    ])
    table = fetch.read_table(path, "thickness", STRUCTURES, 0.05, {})
    assert table["route"] == "published FDR"
    assert [(row["region"], row["significant"]) for row in table["rows"]] == [
        (["left", "bankssts"], True), (["right", "cuneus"], False)]
    assert table["fdr_agreement"] == 0.5


def test_without_fdr_benjamini_hochberg_runs_over_the_published_p_and_reads_a_bound(tmp_path):
    header = ["SubcorticalVolume", "Structure", "d_icv", "n_controls", "n_patients", "pobs", "fdr_p"]
    p = ["<0.001", "0.02", "0.03", "0.5"]
    path = write_table(tmp_path / "v.csv", header, [
        ["X", "Lhippo", "-0.4", "\"1,465\"", "900", p[0], ""],
        ["X", "Rhippo", "-0.3", "\"1,465\"", "900", p[1], ""],
        ["X", "LLatVent", "0.2", "\"1,465\"", "900", p[2], ""],
        ["X", "RLatVent", "0.1", "\"1,465\"", "900", p[3], ""],
    ])
    table = fetch.read_table(path, "volume", STRUCTURES, 0.05, {})
    assert table["route"] == "Benjamini–Hochberg over the published p"
    expected = false_discovery_control([0.001, 0.02, 0.03, 0.5], method="bh") < 0.05
    assert [row["significant"] for row in table["rows"]] == expected.tolist() == [True, True, True, False]
    # A thousands separator is a count, not two columns.
    assert table["controls"] == 1465
    assert table["rows"][2]["region"] == ["left", "LatVent"]


def test_the_patient_count_is_read_whatever_the_table_names_it(tmp_path):
    header = ["SubcorticalVolume", "Structure", "d_icv", "n_controls", "n_typeI", "pobs", "fdr_p"]
    rows = [["X", "Lhippo", "-0.4", "2502", "1289", "0.01", "0.02"],
            ["X", "Rhippo", "-0.3", "2525", "1303", "0.02", "0.03"],
            ["X", "LLatVent", "0.2", "2521", "1305", "0.5", "0.6"]]
    table = fetch.read_table(write_table(tmp_path / "v.csv", header, rows), "volume", STRUCTURES, 0.05, {})
    assert (table["patients"], table["controls"]) == (1303, 2521)
    twice = write_table(tmp_path / "w.csv", [*header, "n_typeII"], [[*row, "50"] for row in rows])
    with pytest.raises(SystemExit, match="one patient count column"):
        fetch.read_table(twice, "volume", STRUCTURES, 0.05, {})


def test_a_table_with_neither_p_on_every_row_stops_the_fetch(tmp_path):
    header = ["SubcorticalVolume", "Structure", "d_icv", "pobs", "fdr_p"]
    path = write_table(tmp_path / "v.csv", header, [["X", "Lhippo", "-0.4", "0.01", ""], ["X", "Rhippo", "-0.3", "", ""]])
    with pytest.raises(SystemExit, match="neither an FDR p nor an uncorrected p"):
        fetch.read_table(path, "volume", STRUCTURES, 0.05, {})


def test_a_papers_stricter_correction_marks_each_row_and_must_give_the_papers_count(tmp_path):
    header = ["SubcorticalVolume", "Structure", "d_icv", "n_controls", "n_patients", "pobs", "fdr_p"]
    path = write_table(tmp_path / "v.csv", header, [
        ["X", "Lput", "-0.2", "9", "8", "<0.001", ""], ["X", "Rput", "-0.2", "9", "8", "0.001", ""],
        ["X", "Lthal", "-0.1", "9", "8", "0.5", ""], ["X", "Rthal", "-0.1", "9", "8", "0.5", ""]])
    table = fetch.read_table(path, "volume", STRUCTURES, 0.05, {"paper_p": {"below": 0.001, "regions": 1}})
    assert [(row["significant"], row["significant_in_paper"]) for row in table["rows"]] == [
        (True, True), (True, False), (False, False), (False, False)]
    with pytest.raises(SystemExit, match="1 rows have p below 0.001, the paper reports 2"):
        fetch.read_table(path, "volume", STRUCTURES, 0.05, {"paper_p": {"below": 0.001, "regions": 2}})
    # Both pairs carry one value: the study pooled the hemispheres.
    assert table["pooled"] and (table["patients"], table["controls"]) == (8, 9)
    swapped = fetch.read_table(path, "volume", STRUCTURES, 0.05, {"groups_swapped": True})
    assert (swapped["patients"], swapped["controls"]) == (9, 8)
    assert "significant_in_paper" not in swapped["rows"][0]


def test_a_p_printed_as_zero_is_read_from_the_effect_and_its_standard_error(tmp_path):
    header = ["CorticalThickness", "Structure", "d_icv", "se_icv", "n_controls", "n_patients", "pobs", "fdr_p"]
    path = write_table(tmp_path / "t.csv", header, [
        ["X", "L_insula", "-0.40", "0.111", "9", "8", "0", "0.001"],
        ["X", "R_insula", "-0.60", "0.111", "9", "8", "0", "0.001"]])
    # Two-sided, z = -3.60 gives p = 3.1e-4 and z = -5.41 gives 6.5e-8.
    table = fetch.read_table(path, "thickness", STRUCTURES, 0.05, {"paper_p": {"below": 1.49e-4, "regions": 1}})
    assert [row["significant_in_paper"] for row in table["rows"]] == [False, True]


def test_the_tables_stricter_papers_keep_the_regions_they_report():
    data = {d["id"]: d["measures"] for d in json.loads(disorder_effects.DATA.read_text(encoding="utf-8"))["disorders"]}

    def kept(disorder, measure):
        return {tuple(row["region"]) for row in data[disorder][measure]["rows"] if row["significant_in_paper"]}

    # Laansma et al. 2021: 20 left and 18 right cortical regions, and four volumes.
    cortex = kept("parkinson", "thickness")
    assert (sum(side == "left" for side, _ in cortex), sum(side == "right" for side, _ in cortex)) == (20, 18)
    assert kept("parkinson", "volume") == {("left", "amyg"), ("left", "put"), ("right", "put"), ("left", "thal")}
    # Whelan et al. 2018, Table 3: 15 regions, without the left superior temporal gyrus.
    left_tle = kept("tle-left", "thickness")
    assert len(left_tle) == 15 and ("left", "superiortemporal") not in left_tle
    # Hibar et al. 2016, bipolar I: hippocampus, amygdala and lateral ventricle.
    assert {name for _, name in kept("bipolar", "volume")} == {"hippo", "amyg", "LatVent"}


def test_a_withheld_measure_is_not_read_and_publishes_its_reason():
    data = {d["id"]: d["measures"] for d in json.loads(disorder_effects.DATA.read_text(encoding="utf-8"))["disorders"]}
    assert set(data["autism"]) == {"thickness"}
    autism = next(d for d in disorder_effects.partition(published_regions())["disorders"] if d["id"] == "autism")
    assert set(autism["measures"]) == {"thickness"} and set(autism["withheld"]) == {"volume"}
    assert not any(region.startswith("aseg:") for region in autism["effects"])


INTERVALS = ["SubcorticalVolume", "Structure", "d_icv", "low_ci_icv", "up_ci_icv", "n_controls", "n_patients", "pobs", "fdr_p"]


def test_an_interval_that_contradicts_its_p_stops_the_fetch_unless_the_p_is_moved_back(tmp_path):
    rows = [["X", "Lput", "0.05", "-0.11", "0.22", "9", "9", "0.0001", ""],
            ["X", "Lthal", "-0.3", "-0.44", "-0.16", "9", "9", "0.5", ""]]
    path = write_table(tmp_path / "v.csv", INTERVALS, rows)
    with pytest.raises(SystemExit, match=r"disagree for \['Lput', 'Lthal'\]"):
        fetch.read_table(path, "volume", STRUCTURES, 0.05, {})
    table = fetch.read_table(path, "volume", STRUCTURES, 0.05, {"p_from_row": {"Lput": "Lthal", "Lthal": "Lput"}})
    assert [row["significant"] for row in table["rows"]] == [False, True]
    assert table["intervals_checked"] and table["p_moved"] == ["Lput", "Lthal"]
    # A move may only rearrange the table's own p values, never drop or repeat one.
    with pytest.raises(SystemExit, match="rearrange"):
        fetch.read_table(path, "volume", STRUCTURES, 0.05, {"p_from_row": {"Lput": "Lthal"}})


def test_an_interval_in_other_units_than_d_is_not_read_against_p(tmp_path):
    path = write_table(tmp_path / "v.csv", INTERVALS, [
        ["X", "Lput", "0.4", "-9.5", "80.1", "9", "9", "0.0001", ""],
        ["X", "Lthal", "-0.3", "-60.2", "-20.4", "9", "9", "0.5", ""]])
    assert not fetch.read_table(path, "volume", STRUCTURES, 0.05, {})["intervals_checked"]


def test_schizophrenia_agrees_with_van_erp_2016_on_the_left():
    # Table 2 of the paper: thalamus smaller, pallidum and ventricle larger, putamen no difference.
    published = json.loads((ROOT / "public/models/cdmd/disorder-effects.json").read_text(encoding="utf-8"))
    effects = next(d for d in published["disorders"] if d["id"] == "schizophrenia")["effects"]
    assert effects["aseg:left:10"] == -0.3 and effects["aseg:left:13"] == 0.19 and effects["aseg:left:4"] == 0.35
    assert "aseg:left:12" not in effects


def test_an_unknown_structure_or_a_repeated_region_stops_the_fetch(tmp_path):
    header = ["SubcorticalVolume", "Structure", "d_icv", "pobs"]
    unknown = write_table(tmp_path / "u.csv", header, [["X", "Lbrainstem", "-0.4", "0.01"]])
    with pytest.raises(SystemExit, match="Unknown subcortical structure"):
        fetch.read_table(unknown, "volume", STRUCTURES, 0.05, {})
    twice = write_table(tmp_path / "t.csv", header, [["X", "L_cuneus", "-0.4", "0.01"], ["X", "L_cuneus_thickavg", "-0.3", "0.02"]])
    with pytest.raises(SystemExit, match="listed twice"):
        fetch.read_table(twice, "thickness", STRUCTURES, 0.05, {})


def table(rows):
    return {"rows": [{"region": region, "d": d, "significant": True} for region, d in rows], "fdr_agreement": None}


def test_a_check_fails_when_another_structure_loses_more(tmp_path):
    rule = {"disorder": "tle-left", "measure": "volume", "most_negative": ["left", "hippo"]}
    disorders = [{"id": "tle-left", "measures": {"volume": table([(["left", "hippo"], -1.2), (["left", "thal"], -0.4)])}}]
    assert fetch.check({"validation": [rule]}, disorders)[0]["passed"]
    disorders[0]["measures"]["volume"] = table([(["left", "hippo"], -0.3), (["left", "thal"], -0.4)])
    assert not fetch.check({"validation": [rule]}, disorders)[0]["passed"]
    sign = {"disorder": "tle-left", "measure": "volume", "positive": [["left", "thal"]]}
    assert not fetch.check({"validation": [sign]}, disorders)[0]["passed"]


@pytest.mark.parametrize("change, message", [
    (lambda d: d["disorders"][0]["name"].pop("fr"), "English and French"),
    (lambda d: d["d_scale"]["smaller"].append([0, 0, 0]), "two RGB colours"),
    (lambda d: d["disorders"][1].__setitem__("id", d["disorders"][0]["id"]), "listed twice"),
    (lambda d: d["disorders"][0]["volume"].__setitem__("pmid", "26033243"), "PMID"),
    (lambda d: d["disorders"][5]["volume"]["withheld"].pop("fr"), "withheld needs English and French"),
    (lambda d: d["disorders"][5]["volume"].__setitem__("pmid", 29145754), "names no table"),
    (lambda d: d["disorders"][10]["volume"].pop("note"), "a note on the paper's stricter correction"),
])
def test_a_definition_that_cannot_be_published_is_refused(tmp_path, change, message):
    definition = yaml.safe_load(disorder_effects.DEFINITION.read_text(encoding="utf-8"))
    change(definition)
    path = tmp_path / "definition.yaml"
    path.write_text(yaml.safe_dump(definition, allow_unicode=True), encoding="utf-8", newline="\n")
    with pytest.raises(ValueError, match=message):
        disorder_effects.read_definition(path)


def test_data_with_a_failed_check_is_refused(tmp_path):
    data = json.loads(disorder_effects.DATA.read_text(encoding="utf-8"))
    data["validation"][0]["passed"] = False
    path = tmp_path / "data.json"
    path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="failed check"):
        disorder_effects.read_data(path)


def test_every_row_reaches_its_region_and_only_significant_differences_are_published():
    published = json.loads((ROOT / "public/models/cdmd/disorder-effects.json").read_text(encoding="utf-8"))
    assert published == disorder_effects.partition(published_regions())
    data = {d["id"]: d for d in json.loads(disorder_effects.DATA.read_text(encoding="utf-8"))["disorders"]}
    desikan = {r["id"] for r in published_regions() if r["atlas"] == "desikan" and r["kind"] == "cortex"}
    assert len(desikan) == 68
    for disorder in published["disorders"]:
        rows = [row for table in data[disorder["id"]]["measures"].values() for row in table["rows"]]
        assert len(disorder["effects"]) == sum(row["significant"] for row in rows)
    tle = next(d for d in published["disorders"] if d["id"] == "tle-left")
    assert tle["effects"]["aseg:left:17"] == -1.728
    # Every Desikan region carries a tested difference in schizophrenia (66 of 68 significant).
    scz = next(d for d in published["disorders"] if d["id"] == "schizophrenia")
    assert len(desikan & scz["effects"].keys()) == 66


def test_a_row_without_a_region_stops_the_build():
    without_desikan = [region for region in published_regions() if region["atlas"] != "desikan"]
    with pytest.raises(ValueError, match="no region for"):
        disorder_effects.partition(without_desikan)
