"""The brainstem sections: the order check, the donor it picks, and where a plate puts its outlines."""

import hashlib
import json
import sys
from pathlib import Path

import numpy as np
import pytest
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import build_brainstem_sections as brainstem

ROOT = Path(__file__).resolve().parents[1]
PLATE = {"pixels": 200, "field_factor": 1.0, "outline_blur_px": 0.5, "min_piece_px": 4,
         "min_outline_iou": 0.85, "min_on_tissue": 0.9, "min_tissue_dice": 0.95}
IDENTITY = np.eye(2)[::-1]  # display (right, down) from (row, column)


def test_lateral_points_away_from_the_midline_on_either_side():
    labels = np.zeros((40, 40), int)
    labels[5:8, 30:33] = 1  # front, at the right of the picture
    structures = {"a": [1], "absent": [2]}
    right = brainstem.centroids(labels, structures, 0.1, IDENTITY, "right")
    left = brainstem.centroids(labels, structures, 0.1, IDENTITY, "left")
    assert right["a"] == pytest.approx([3.1, -0.6])
    assert left["a"] == pytest.approx([-3.1, -0.6])
    assert "absent" not in right


@pytest.mark.parametrize(("relation", "first", "holds"), [
    ("lateral", (1.0, 0.0), True), ("lateral", (0.3, 0.0), False), ("medial", (-1.0, 0.0), True),
    ("medial", (1.0, 0.0), False), ("anterior", (0.0, 1.0), True), ("posterior", (0.0, -1.0), True),
    ("posterior", (0.0, 1.0), False)])
def test_a_relation_holds_by_more_than_the_margin(relation, first, holds):
    at = {"a": np.array(first), "b": np.zeros(2)}
    assert (brainstem.failures([["a", relation, "b", ""]], at, 0.3) == []) is holds


def test_between_is_measured_along_the_line_that_joins_the_two():
    at = {"start": np.zeros(2), "end": np.array([0.0, 4.0]), "inside": np.array([1.0, 2.0]), "past": np.array([0.0, 5.0])}
    assert brainstem.failures([["inside", "between", ["start", "end"], ""]], at, 0.3) == []
    assert brainstem.failures([["past", "between", ["start", "end"], ""]], at, 0.3)


def test_one_donor_gives_every_level_and_too_few_levels_give_none():
    results = {"A": {"x": {"failed": []}, "y": {"failed": ["wrong"]}},
               "B": {"x": {"failed": []}, "y": {"failed": []}}}
    assert brainstem.donor_of(results, 2) == ("B", ["x", "y"])
    assert brainstem.donor_of(results, 3) == (None, [])


def section(offset=0):
    """A 0.1 mm label map and its high-resolution image, ten times finer, both of one square of tissue."""
    labels = np.zeros((60, 60), int)
    labels[10:20, 30:36] = 1  # in front and to the right, taller than wide
    tissue = np.zeros((60, 60), bool)
    tissue[5:55, 5:55] = True
    image = np.zeros((600, 600, 3), np.uint8)
    image[50 + offset:550 + offset, 50:550] = (90, 140, 220)
    return Image.fromarray(image), tissue, labels


def to_high(points):
    return points * 10 + 4.5


def test_a_structure_is_outlined_where_the_section_holds_it():
    image, tissue, labels = section()
    _, drawn, field, evidence = brainstem.plate(image, tissue, labels, {"a": [1]}, to_high, 0.01, IDENTITY, PLATE)
    assert field == pytest.approx(5.0, abs=0.1)
    points = np.array([[float(v) for v in p.split(",")] for p in drawn[0]["outline"].strip("MZ").split("L")])
    # The tissue fills the 200-pixel plate, so 0.1 mm is 4 pixels: columns 30-36 and rows 10-20 less the 5 of the edge.
    assert points.min(0) == pytest.approx([100, 20], abs=2)
    assert points.max(0) == pytest.approx([124, 60], abs=2)
    x, y = drawn[0]["at"]
    assert 100 < x < 124 and 20 < y < 60
    assert evidence["structures"]["a"]["area_mm2"] == 0.6


def test_a_structure_off_the_tissue_is_left_out_and_said_so():
    image, tissue, labels = section()
    labels[53:58, 10:20] = 2  # rows 55 to 57 lie past the tissue's edge
    _, drawn, _, evidence = brainstem.plate(image, tissue, labels, {"a": [1], "b": [2]}, to_high, 0.01, IDENTITY, PLATE)
    assert [structure["id"] for structure in drawn] == ["a"]
    assert list(evidence["not_drawn"]) == ["b"]


def test_two_resolutions_that_show_the_tissue_in_different_places_are_refused():
    image, tissue, labels = section(offset=40)
    with pytest.raises(ValueError, match="tissue overlaps"):
        brainstem.plate(image, tissue, labels, {"a": [1]}, to_high, 0.01, IDENTITY, PLATE)


def test_the_definition_refuses_a_region_on_an_unknown_level(tmp_path):
    text = brainstem.DEFINITION.read_text(encoding="utf-8")
    path = tmp_path / "definition.yaml"
    path.write_text(text.replace("learning:pons: trigeminal", "learning:pons: nowhere"), encoding="utf-8")
    with pytest.raises(ValueError, match="nowhere"):
        brainstem.read_definition(path)


SELECTION = {"min_area_mm2": 0.2, "min_on_tissue": 0.9, "min_neighbour_agreement": 0.5, "min_piece_share": 0.1,
             "neighbour_margin_mm": 0.3}


def others(change=lambda labels, tissue, beside: None, also=(("b", "posterior", "a", ""),)):
    """`others` on a section that holds `a` in front of `b`, with b's neighbour the same as it."""
    labels = np.zeros((60, 60), int)
    labels[10:20, 30:36], labels[40:46, 30:36] = 1, 2
    tissue, beside = np.ones(labels.shape, bool), labels.copy()
    change(labels, tissue, beside)
    definition = {"structures": {"a": [1], "b": [2], "elsewhere": [3]}, "selection": SELECTION,
                  "order": {"margin_mm": 0.3}}
    level = {"id": "x", "anchors": ["a"], "needs": [], "also": [list(relation) for relation in also]}
    at = brainstem.centroids(labels, definition["structures"], 0.1, IDENTITY, "right")
    return brainstem.others(level, labels, tissue, [beside], at, definition)


def test_a_structure_the_level_does_not_need_is_drawn_when_it_passes_every_check():
    assert others() == (["b"], {})


@pytest.mark.parametrize(("change", "reason"), [
    (lambda labels, tissue, beside: np.place(labels, labels == 2, [2] * 19 + [0] * 17), "0.19 mm²"),
    (lambda labels, tissue, beside: tissue.__setitem__((slice(44, 46), slice(None)), False), "on tissue 0.67"),
    (lambda labels, tissue, beside: beside.__setitem__(beside == 2, 0), "neighbour agreement 0.00")])
def test_a_structure_that_fails_a_threshold_of_the_selection_is_left_out(change, reason):
    drawn, refused = others(change)
    assert drawn == []
    assert reason in refused["b"]


def test_a_structure_out_of_place_or_with_no_place_in_the_source_is_left_out():
    drawn, refused = others(also=[["b", "anterior", "a", ""]])
    assert (drawn, list(refused)) == ([], ["b"])
    assert "b anterior a" in refused["b"]
    assert others(also=[]) == ([], {"b": "no relation in the source"})


def test_the_definition_refuses_a_second_entry_for_a_structure_the_level_needs(tmp_path):
    path = tmp_path / "definition.yaml"
    text = brainstem.DEFINITION.read_text(encoding="utf-8")
    path.write_text(text.replace("[mlf, anterior, oculomotor,", "[red_nucleus, anterior, oculomotor,"), encoding="utf-8")
    with pytest.raises(ValueError, match="red_nucleus"):
        brainstem.read_definition(path)


def test_the_published_sections_are_the_levels_that_passed():
    definition = brainstem.read_definition()
    facts = json.loads(brainstem.FACTS.read_text(encoding="utf-8"))
    index = json.loads((brainstem.OUTPUT / "index.json").read_text(encoding="utf-8"))
    found = facts["donors"][facts["donor"]]
    passed = [level["id"] for level in definition["levels"] if found[level["id"]] and not found[level["id"]]["failed"]]
    assert index["levels"] == passed
    assert len(passed) >= definition["order"]["min_levels"]
    for level in definition["levels"]:
        if level["id"] not in passed:
            continue
        plate = json.loads((brainstem.OUTPUT / f"{level['id']}.json").read_text(encoding="utf-8"))
        drawn = {structure["id"] for structure in plate["structures"]}
        also = {name for name, *_ in level["also"]}
        refused = set(facts["plates"][level["id"]]["not_drawn"])
        assert {*level["anchors"], *level["needs"], *also} <= drawn | refused
        assert not drawn & refused
        assert set(level["anchors"]) <= drawn
        # Every structure drawn had its place checked.
        checked = {name for first, _, second, _ in (*level["order"], *level["also"])
                   for name in (first, *(second if isinstance(second, list) else [second]))}
        assert drawn <= checked


def test_every_published_section_is_the_one_its_build_recorded():
    plates = json.loads(brainstem.FACTS.read_text(encoding="utf-8"))["plates"]
    found = {path.name: hashlib.sha256(path.read_bytes()).hexdigest()
             for path in brainstem.OUTPUT.iterdir()
             if path.suffix in (".webp", ".json") and path.name != "index.json"}
    assert found == {f"{level}.{suffix}": digest for level, evidence in plates.items()
                     for suffix, digest in evidence["sha256"].items()}


@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_each_region_that_shows_them_is_published_and_has_no_plate_of_its_own(anatomy):
    regions = json.loads((ROOT / f"public/models/{anatomy}/manifest.json").read_text(encoding="utf-8"))["regions"]
    ids = {region["id"].replace(":left:", ":").replace(":right:", ":") for region in regions}
    plates = json.loads((ROOT / "public/histology/nextbrain-donors/index.json").read_text(encoding="utf-8"))["plates"]
    for region in brainstem.read_definition()["regions"]:
        assert region in ids
        atlas, name = region.split(":", 1)
        assert atlas != "nextbrain" or name not in plates
