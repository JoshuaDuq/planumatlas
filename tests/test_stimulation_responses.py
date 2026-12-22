import csv
import json
from types import SimpleNamespace

import numpy as np
import pytest

from brain_model.layers import stimulation_responses
from brain_model.sources import ROOT
from tests.definitions import read_changed_definition
from tests.regions import published_regions
from tests.script_support import load_script

fetch = load_script("fetch_stimulation_responses")


def parcel(channels, subjects):
    return {"parcel": "G_test", "channels": channels, "subjects": subjects}


@pytest.mark.parametrize(
    ("channels", "subjects", "assigned"),
    [
        ({"LFC": 6, "MFC": 4}, 3, True),
        ({"LFC": 9}, 3, False),
        ({"LFC": 10}, 2, False),
        ({"LFC": 5, "MFC": 5}, 3, False),  # 50% share
    ],
)
def test_a_parcel_takes_a_label_only_past_every_threshold(channels, subjects, assigned):
    definition = stimulation_responses.read_definition()
    labels = stimulation_responses.parcel_labels({"destrieux": [parcel(channels, subjects)]}, definition)
    assert ("G_test" in labels) is assigned
    if assigned:
        assert labels["G_test"] == {"label": "LFC", "channels": 10, "subjects": 3, "share": 0.6}


def test_cdmd_regions_take_the_measured_and_named_labels_in_both_hemispheres():
    definition = stimulation_responses.read_definition()
    regions = published_regions()
    assigned = stimulation_responses.assign(regions, definition, stimulation_responses.read_data(definition))
    by_name = {(r["atlas"], r["hemisphere"], r["source_name"]): r["id"] for r in regions}

    def labels(atlas, hemisphere, name):
        return assigned.get(by_name[(atlas, hemisphere, name)], {}).get("labels")

    thalamus = ["antTH", "midTH", "pstTH"]
    for side, prefix in (("left", "Left-"), ("right", "Right-")):
        assert labels("destrieux", side, "G_front_inf-Triangul") == ["LFC"]
        assert labels("destrieux", side, "G_insular_short") == ["INS"]
        # The lateral sulcus mixes insula, parietal and temporal channels and takes none.
        assert labels("destrieux", side, "Lat_Fis-post") is None
        assert labels("aseg", side, f"{prefix}Thalamus-Proper") == thalamus
        assert labels("nextbrain", side, "anteroventral_nucleus_of_thalamus") == thalamus
        assert labels("nextbrain", side, "claustrum") == ["CLT"]
        assert labels("aseg", side, f"{prefix}Accumbens-area") is None
    assert not any(id.split(":")[0] in {"hcp-mmp", "julich", "schaefer"} for id in assigned)


def test_a_region_given_two_different_labels_is_refused(tmp_path):
    # Contacts give this parcel the insula; a target naming it gives it the hippocampus too.
    def clash(definition):
        definition["targets"].append({"labels": ["HPC"], "regions": [{"atlas": "destrieux", "name": "G_insular_short"}]})

    definition = read_changed_definition(stimulation_responses, tmp_path / "d.yaml", clash)
    with pytest.raises(ValueError, match="two different labels"):
        stimulation_responses.assign(published_regions(), definition, stimulation_responses.read_data(definition))


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda d: d["targets"].append({"labels": ["LFC"], "regions": [{"atlas": "aseg", "name": "Insula"}]}),
         "cortical label"),
        (lambda d: d["targets"].append({"labels": ["AMY"], "regions": [{"atlas": "aseg", "name": "Amygdala"}]}),
         "named by two targets"),
        (lambda d: d["assignment"].update(min_share=0.5), "one label per parcel"),
    ],
)
def test_a_definition_that_would_misassign_is_refused(tmp_path, change, message):
    with pytest.raises(ValueError, match=message):
        read_changed_definition(stimulation_responses, tmp_path / "d.yaml", change)


def test_counts_that_cannot_be_are_refused(tmp_path):
    definition = stimulation_responses.read_definition()
    data = json.loads(stimulation_responses.DATA.read_text(encoding="utf-8"))
    data["pairs"][0]["responded"] = data["pairs"][0]["tested"] + 1
    path = tmp_path / "data.json"
    path.write_text(json.dumps(data))
    with pytest.raises(ValueError, match="impossible counts"):
        stimulation_responses.read_data(definition, path)


def write_table(path, rows):
    fields = ["aSubID", "stim_chan", "record_chan", "JP_label_out", "JP_label_in",
              "MNIout_coord_1", "MNIin_coord_1", "umapAct", "eudDist"]
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fields)
        writer.writeheader()
        writer.writerows(dict(zip(fields, row)) for row in rows)
    return path


def test_the_table_counts_responses_by_side_and_keeps_excluded_pairs_out(tmp_path):
    table = write_table(tmp_path / "t.csv", [
        ("S1", "A1-A2", "B1-B2", "LFC", "INS", "-30", "-35", "1", "20"),
        ("S1", "A1-A2", "C1-C2", "LFC", "INS", "-30", "-36", "0", "5.1"),
        # The authors exclude a site 5 mm or nearer, though the table classes it.
        ("S1", "A1-A2", "A2-A3", "LFC", "LFC", "-30", "-31", "1", "5"),
        ("S2", "D1-D2", "E1-E2", "LFC", "INS", "-28", "40", "1", "70"),
        ("S2", "D1-D2", "F1-F2", "LFC", "INS", "-28", "41", "NaN", "71"),
        # No pair of this person's is classed: they are not in the cohort, nor are their channels.
        ("S3", "G1-G2", "H1-H2", "LFC", "INS", "-28", "-41", "NaN", "15"),
    ])
    channels, pairs, excluded, subjects = fetch.read_table(table, {"LFC", "INS"}, 5)
    assert excluded == 3 and subjects == ["S1", "S2"]
    assert pairs == [
        {"from": "LFC", "to": "INS", "side": "opposite", "tested": 1, "responded": 1, "subjects": 1},
        {"from": "LFC", "to": "INS", "side": "same", "tested": 2, "responded": 1, "subjects": 1},
    ]
    assert channels[("S2", "E1-E2")] == ("INS", "rh")
    assert {person for person, _ in channels} == {"S1", "S2"}


@pytest.mark.parametrize(
    ("row", "message"),
    [
        (("S1", "A1-A2", "B1-B2", "OFC", "INS", "-30", "-35", "1", "20"), "labelled or placed two ways"),
        (("S1", "G1-G2", "B1-B2", "LFC", "INS", "-30", "-35", "2", "20"), "Unknown response class"),
    ],
)
def test_a_table_that_contradicts_itself_stops_the_fetch(tmp_path, row, message):
    table = write_table(tmp_path / "t.csv", [("S1", "A1-A2", "B1-B2", "LFC", "INS", "-30", "-35", "1", "20"), row])
    with pytest.raises(SystemExit, match=message):
        fetch.read_table(table, {"LFC", "INS", "OFC"}, 5)


def test_a_channel_on_the_unlabelled_medial_wall_lands_in_no_parcel(tmp_path, monkeypatch):
    # fsaverage's aparc.a2009s gives the medial wall -1, which indexes the last name.
    sphere = np.eye(3, dtype=np.float32)
    monkeypatch.setattr(fetch, "read_geometry", lambda path: (sphere, None))
    monkeypatch.setattr(
        fetch, "read_annot", lambda path: (np.array([0, -1, 1]), None, [b"G_first", b"S_last"])
    )
    monkeypatch.setattr(
        fetch.nib, "load", lambda path: SimpleNamespace(darrays=[SimpleNamespace(data=sphere)])
    )
    electrodes = tmp_path / "S1.csv"
    electrodes.write_text("elec,vI32k\nA1-A2,0\nB1-B2,1\nC1-C2,2\n")
    channels = {("S1", "A1-A2"): ("LFC", "lh"), ("S1", "B1-B2"): ("PHG", "lh"),
                ("S1", "C1-C2"): ("STG", "lh")}
    landed = fetch.destrieux(channels, {"S1": electrodes}, {"lh": "sphere"}, {"LFC", "PHG", "STG"})
    assert landed == [
        {"parcel": "G_first", "channels": {"LFC": 1}, "subjects": 1},
        {"parcel": "S_last", "channels": {"STG": 1}, "subjects": 1},
    ]


def test_the_published_file_is_the_layer_output():
    published = json.loads((ROOT / "public/models/cdmd/stimulation-responses.json").read_text(encoding="utf-8"))
    assert published == stimulation_responses.partition(published_regions())
