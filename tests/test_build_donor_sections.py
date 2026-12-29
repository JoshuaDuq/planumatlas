import gzip
import hashlib
import io
import json
import sys
from pathlib import Path

import nibabel as nib
import numpy as np
import pytest
import yaml
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import build_donor_sections
from brain_model.sources import ROOT
from build_donor_sections import (
    DEFINITION,
    cross_tabulation,
    display_frame,
    group_dice,
    label_offset,
    label_stats,
    neighbour_agreement,
    path_fill,
    planum_labels,
    plate,
    plate_window,
    qualifying,
    read_definition,
    relabel,
    render_label,
    section_agreement,
    tissue_mask,
)

PLATE = {"pixels": 120, "webp_quality": 80, "field_factor": 1.9, "min_field_mm": 0.5,
         "label_margin": 0.1}
SELECTION = {"min_area_mm2": 1.0, "min_on_tissue": 0.98, "bare_border_floor": 0.02,
             "min_section_on_tissue": 0.9, "min_piece_share": 0.1, "min_neighbour_agreement": 0.5,
             "neighbour_margin_mm": 0.3, "max_label_offset_mm": 0.5}
BLUE, LABEL_BLUE = (120, 150, 230), (40, 60, 200)


def coronal_frame():
    """A block whose rows run inferior and columns run left (matrix.txt to MRI voxels, RAS voxels)."""
    matrix = np.eye(4)
    matrix[:3, :3] = [[0, -1, 0], [0, 0, 1], [-1, 0, 0]]
    return matrix, np.eye(4)


def test_display_frame_puts_superior_up_and_right_on_the_right():
    mm, D = display_frame(*coronal_frame(), "coronal")
    assert mm == pytest.approx(1)
    # Right (+R) is the columns' negative direction; down (-S) is the rows' positive one.
    np.testing.assert_allclose(D, [[0, 1], [-1, 0]], atol=1e-12)


def test_an_asymmetric_label_is_outlined_where_the_picture_shows_it():
    # An L-shaped label off the section's centre: a swapped outline axis would mirror it.
    labels = np.zeros((200, 260), np.uint16)
    labels[20:180, 20:240] = 7
    labels[60:140, 150:170] = 5
    labels[120:140, 170:220] = 5
    section = np.zeros((*labels.shape, 3), np.uint8)
    section[labels > 0] = BLUE
    section[labels == 5] = LABEL_BLUE
    mm, D = display_frame(*coronal_frame(), "coronal")
    picture, path, field, overlap = plate(Image.fromarray(section), labels, 5, mm, D, PLATE)
    assert overlap > 0.85
    drawn = Image.new("L", picture.size, 0)
    for part in path.split("M")[1:]:
        ImageDraw.Draw(drawn).polygon([tuple(map(float, p.split(","))) for p in part.rstrip("Z").split("L")], fill=255)
    shown = (np.abs(np.asarray(picture).astype(int) - LABEL_BLUE).sum(2) < 40)
    filled = np.asarray(drawn) > 0
    assert (shown & filled).sum() / (shown | filled).sum() > 0.8
    assert field == pytest.approx(80 * 1.9, rel=0.02)


def test_a_path_with_a_hole_leaves_the_hole_empty():
    ring = "M10.0,10.0L90.0,10.0L90.0,90.0L10.0,90.0ZM30.0,30.0L70.0,30.0L70.0,70.0L30.0,70.0Z"
    filled = path_fill(ring, 100)
    assert not filled[50, 50] and filled[20, 20]
    assert abs(int(filled.sum()) - (80 * 80 - 40 * 40)) < 200


def test_a_label_off_the_tissue_is_refused():
    labels = np.zeros((100, 100), np.uint16)
    labels[30:70, 30:70] = 5
    section = np.zeros((100, 100, 3), np.uint8)  # no stain anywhere
    mm, D = display_frame(*coronal_frame(), "coronal")
    with pytest.raises(ValueError, match="tissue"):
        plate(Image.fromarray(section), labels, 5, mm, D, PLATE)


def test_tissue_is_neither_the_black_mask_nor_bare_white_slide():
    rgb = np.array([[[0, 0, 0], [250, 250, 252], [200, 215, 245], [120, 150, 230]]], np.uint8)
    assert tissue_mask(rgb).tolist() == [[False, False, True, True]]


def test_label_border_on_bare_slide_is_counted_per_label():
    labels = np.zeros((6, 6), np.int32)
    labels[1:5, 1:3] = 3
    labels[1:5, 3:5] = 4
    tissue = labels > 0
    stats = label_stats(labels, tissue)
    # Label 3 borders the outside on its top, left and bottom; its inner column meets only label 4.
    assert stats[3] == (8, 8, 8, 6)
    tissue[2, 4] = False  # a crack in label 4 makes its neighbour on the shared edge meet bare slide
    assert label_stats(labels, tissue)[4] == (8, 7, 8, 7)


def row(section, on=500, px=500, bare=0, integrity=1.0):
    return {"case": "c", "block": 1, "section": section, "px": px, "on": on, "border": 100,
            "bare": bare, "integrity": integrity}


def test_only_whole_labels_on_intact_tissue_qualify():
    rows = [row(1), row(2, on=50, px=50), row(3, on=480, px=500), row(4, bare=40),
            row(5, integrity=0.8), row(6, bare=1)]
    assert [r["section"] for r in qualifying(rows, SELECTION)] == [1, 6]


def test_a_label_that_lines_a_ventricle_may_meet_bare_slide_as_often_as_usual():
    rows = [row(s, bare=30) for s in range(1, 6)] + [row(6, bare=45)]
    assert [r["section"] for r in qualifying(rows, SELECTION)] == [1, 2, 3, 4, 5]


def sections():
    """Two nuclei side by side on three sections, 5 and 6; section 1 carries 5 over both."""
    usual = np.zeros((40, 80), np.int32)
    usual[10:30, 10:40] = 5
    usual[10:30, 45:75] = 6
    wrong = np.where(usual == 6, 5, usual)
    return usual, wrong


def test_a_piece_that_both_neighbours_name_otherwise_fails_the_section():
    usual, wrong = sections()
    assert neighbour_agreement(usual, [usual, usual], (5,), SELECTION) == 1
    # Half of label 5 is right; the other piece lies under 6 on both neighbours.
    assert neighbour_agreement(wrong, [usual, usual], (5,), SELECTION) == 0
    # A merge whose parts are 5 and 6 is the same region on every section.
    assert neighbour_agreement(wrong, [usual, usual], (5, 6), SELECTION) == 1


def test_one_agreeing_neighbour_is_enough_and_none_is_not():
    usual, _ = sections()
    assert neighbour_agreement(usual, [np.zeros_like(usual), usual], (5,), SELECTION) == 1
    assert neighbour_agreement(usual, [np.zeros_like(usual)], (5,), SELECTION) == 0
    assert neighbour_agreement(usual, [], (5,), SELECTION) == 0


def test_a_small_piece_and_the_margin_do_not_decide_the_section():
    usual, _ = sections()
    speck = usual.copy()
    speck[35:38, 5:8] = 5  # 9 of 609 pixels
    assert neighbour_agreement(speck, [usual], (5,), SELECTION) == 1
    # A neighbour cut short by 3 pixels still covers the label within the 0.3 mm margin.
    shorter = usual[:27]
    assert neighbour_agreement(usual, [shorter], (5,), SELECTION) == 1
    assert neighbour_agreement(usual, [shorter], (5,), SELECTION | {"neighbour_margin_mm": 0}) == 0.85


def test_a_section_is_read_with_the_sections_beside_it(tmp_path):
    usual, wrong = sections()
    maps = tmp_path / "histology/03/slices_labels_npz"
    maps.mkdir(parents=True)
    for section, labels in enumerate((usual, wrong, usual, usual)):
        np.savez(maps / f"slice_{section:02d}.npz", data=labels)
    scores = [section_agreement(tmp_path, {"block": 3, "section": s}, (5,), SELECTION) for s in range(4)]
    assert scores == [1, 0, 1, 1]


def test_a_section_its_neighbours_contradict_is_never_drawn(tmp_path):
    maps = tmp_path / "histology/03/slices_labels_npz"
    maps.mkdir(parents=True)
    alone = np.full((40, 40), 5)
    for section, data in enumerate((np.zeros_like(alone), alone, np.zeros_like(alone))):
        np.savez(maps / f"slice_{section:02d}.npz", data=data)
    # No donor is given, so a section that passed would fail on its files.
    row = {"case": "P1", "block": 3, "section": 1}
    record, found = render_label(5, (5,), [row], {}, {"P1": tmp_path}, SELECTION, {})
    assert record is None and found["plate"] is None
    assert found["skipped"] == ["P1 block 3 section 1: neighbour agreement 0.00"]


def test_every_published_plate_agrees_with_a_neighbouring_section():
    facts = json.loads((ROOT / "data/donor-sections.json").read_text(encoding="utf-8"))
    selection = read_definition()["selection"]
    assert facts["selection"] == selection
    plates = [label["plate"] for label in facts["labels"].values() if label["plate"]]
    assert plates and min(p["neighbour_agreement"] for p in plates) >= selection["min_neighbour_agreement"]


def test_no_plate_comes_from_a_block_registered_back_to_front():
    reversed_blocks = read_definition()["selection"]["reversed_blocks"]
    assert reversed_blocks == {"P57-16": [9, 34]}
    labels = json.loads((ROOT / "data/donor-sections.json").read_text(encoding="utf-8"))["labels"]
    plates = {code: record["plate"] for code, record in labels.items() if record["plate"]}
    # The inferior cerebellar peduncle, whose widest section is on one of them, takes the next.
    assert "697" in plates
    assert [code for code, plate in plates.items()
            if plate["block"] in reversed_blocks.get(plate["case"], [])] == []


def test_a_withheld_label_has_no_plate():
    withheld = read_definition()["withheld"]
    assert {100, 245} <= set(withheld)
    facts = json.loads((ROOT / "data/donor-sections.json").read_text(encoding="utf-8"))["labels"]
    published = ROOT / "public/histology/nextbrain-donors"
    index = json.loads((published / "index.json").read_text(encoding="utf-8"))["plates"]
    for code, reason in withheld.items():
        assert facts[str(code)]["plate"] is None and facts[str(code)]["reason"] == reason
        assert str(code) not in index and not list(published.glob(f"{code}.*"))


def two_resolutions():
    """A block's 0.1 mm label map, the same map at 0.025 mm, and the matrix of each.

    Label 5 is an L of 2 x 2 mm inside label 7.
    """
    low = np.zeros((60, 80), np.uint16)
    low[4:56, 4:76] = 7
    low[20:40, 30:38] = 5
    low[32:40, 38:50] = 5
    coronal, _ = coronal_frame()
    low_matrix = coronal @ np.diag([0.1, 0.1, 0.3, 1])
    # A 0.1 mm pixel's centre is the centre of the 4 x 4 fine pixels under it.
    fine = np.diag([0.25, 0.25, 1, 1])
    fine[:2, 3] = -0.375
    return low, low.repeat(4, 0).repeat(4, 1), low_matrix, low_matrix @ fine


def test_a_label_map_is_measured_against_the_section_s_own_0_1_mm_map():
    low, high, low_matrix, high_matrix = two_resolutions()

    def offset(moved, code=5):
        return label_offset(moved == code, low == code, high_matrix, low_matrix, 2)

    assert offset(high) == 0
    # 60 fine pixels are 1.5 mm: the L's long straight sides move by that much.
    assert offset(np.roll(high, 60, axis=1)) == pytest.approx(1.5, abs=0.1)
    assert offset(high, code=9) == np.inf


def test_a_label_map_turned_about_the_label_s_centre_is_off():
    low, _, low_matrix, high_matrix = two_resolutions()
    bar = np.zeros(low.shape, bool)
    bar[28:32, 20:60] = True  # 4 mm by 0.4 mm, centred at (30, 40)
    turned = np.zeros(low.shape, bool)
    turned[10:50, 38:42] = True
    fine = turned.repeat(4, 0).repeat(4, 1)
    assert np.allclose(np.argwhere(bar).mean(0), np.argwhere(turned).mean(0))
    assert label_offset(fine, bar, high_matrix, low_matrix, 0) > 1.5


def test_a_section_whose_label_map_is_displaced_gives_way_to_the_next(tmp_path, monkeypatch):
    low, high, low_matrix, high_matrix = two_resolutions()
    commit, base = "a" * 40, tmp_path / "checkout"
    raw = tmp_path / "raw/P1" / commit
    for folder in (base / "histology/03/slices_labels_npz", raw / "histology_hr/03/slices_labels_npz",
                   raw / "histology_hr/03/slices_LFB", raw / "mri_rotated", tmp_path / "plates"):
        folder.mkdir(parents=True)
    np.savetxt(base / "histology/03/matrix.txt", low_matrix)
    np.savetxt(raw / "histology_hr/03/matrix.txt", high_matrix)
    header = nib.Nifti1Header()
    header.set_sform(np.eye(4), 1)
    (raw / "mri_rotated/mri.nii.gz.head").write_bytes(gzip.compress(header.binaryblock))
    stained = np.zeros((*high.shape, 3), np.uint8)
    stained[high > 0] = BLUE
    stained[high == 5] = LABEL_BLUE
    # Section 1's high-resolution labels sit 1 mm from their tissue, still on stained tissue.
    for section, drawn in ((1, np.roll(high, 40, axis=1)), (2, high)):
        np.savez(base / f"histology/03/slices_labels_npz/slice_{section:02d}.npz", data=low)
        np.savez(raw / f"histology_hr/03/slices_labels_npz/slice_{section:02d}.npz", data=drawn)
        Image.fromarray(stained).save(raw / f"histology_hr/03/slices_LFB/slice_{section:02d}.webp", lossless=True)
    monkeypatch.setattr(build_donor_sections, "CACHE", tmp_path)
    monkeypatch.setattr(build_donor_sections, "OUTPUT", tmp_path / "plates")
    candidates = [{"case": "P1", "block": 3, "block_name": "A1", "section": section, "on": 256,
                   "orientation": "coronal"} for section in (1, 2)]
    donors = {"P1": {"number": 1, "side": "right", "commit": commit}}
    record, found = render_label(5, (5,), candidates, donors, {"P1": base}, SELECTION, PLATE)
    assert record["section"] == found["plate"]["section"] == 2
    assert found["plate"]["label_offset_mm"] == 0
    assert found["plate"]["sha256"] == {
        suffix: hashlib.sha256((tmp_path / f"plates/5.{suffix}").read_bytes()).hexdigest() for suffix in ("webp", "json")}
    assert len(found["skipped"]) == 1 and found["skipped"][0].startswith("P1 block 3 section 1: label 5: 1.0 mm")
    shown = np.abs(np.asarray(Image.open(tmp_path / "plates/5.webp").convert("RGB")).astype(int) - LABEL_BLUE).sum(2) < 60
    filled = path_fill(record["outline"], PLATE["pixels"])
    assert (shown & filled).sum() / (shown | filled).sum() > 0.8


def published_plates():
    """Each published plate's evidence and record, by label."""
    labels = json.loads(build_donor_sections.FACTS.read_text(encoding="utf-8"))["labels"]
    return {code: (label["plate"], json.loads((build_donor_sections.OUTPUT / f"{code}.json").read_text(encoding="utf-8")))
            for code, label in labels.items() if label["plate"]}


def test_every_published_plate_is_from_a_section_whose_two_label_maps_agree():
    plates = published_plates()
    limit = read_definition()["selection"]["max_label_offset_mm"]
    assert plates and {code: p["label_offset_mm"] for code, (p, _) in plates.items() if p["label_offset_mm"] > limit} == {}
    for facts, shown in plates.values():
        assert [shown[k] for k in ("case", "block", "section")] == [facts[k] for k in ("case", "block", "section")]


def test_every_published_outline_encloses_its_label_s_area_on_the_0_1_mm_map():
    # `plate` refuses an outline whose overlap with the label is under 0.85, so the two areas differ by
    # that factor at most. The recorded area leaves out the share of the label off the tissue.
    lowest = 0.85
    highest = 1 / (0.85 * read_definition()["selection"]["min_on_tissue"])
    plates = published_plates()
    shares = {code: path_fill(shown["outline"], shown["pixels"]).sum() * (shown["field_mm"] / shown["pixels"]) ** 2
              / facts["area_mm2"] for code, (facts, shown) in plates.items()}
    assert shares and {code: share for code, share in shares.items() if not lowest <= share <= highest} == {}


def test_every_published_plate_is_the_one_its_build_recorded():
    found = {path.name: hashlib.sha256(path.read_bytes()).hexdigest() for path in build_donor_sections.OUTPUT.iterdir()
             if path.suffix in (".webp", ".json") and path.name != "index.json"}
    assert found == {f"{code}.{suffix}": digest for code, (facts, _) in published_plates().items()
                     for suffix, digest in facts["sha256"].items()}


def test_a_label_and_a_merge_take_their_dice_from_one_cross_tabulation():
    full = np.array([1, 1, 1, 2, 2, 0, 3])
    simplified = np.array([1, 1, 2, 2, 0, 3, 2])
    table = cross_tabulation(full, simplified)
    dice = group_dice(table, {1: (1,), 2: (2,), 9: (2, 3)})
    assert dice[1] == pytest.approx(0.8)  # 2 shared voxels of 3 + 2
    assert dice[2] == pytest.approx(0.4)  # 1 of 2 + 3
    assert dice[9] == pytest.approx(4 / 7)  # the merge: 2 shared of 3 + 4
    with pytest.raises(ValueError, match="Grids differ"):
        cross_tabulation(full, simplified[:5])


def test_a_merge_replaces_its_parts_and_is_drawn_as_one(tmp_path):
    lut = tmp_path / "lut.txt"
    lut.write_text("0 Unknown 0 0 0 0\n310 Left-snr 1 1 1 0\n10310 Right-snr 1 1 1 0\n352 Left-snc 1 1 1 0\n385 Left-rn 1 1 1 0\n")
    model = tmp_path / "model.yaml"
    model.write_text(yaml.safe_dump({"nextbrain": {"merged_labels": [{"label": 9001, "labels": [352, 310]}]}}))
    groups = planum_labels(lut, model)
    assert groups == {385: (385,), 9001: (352, 310)}
    section = np.array([[310, 352, 385, 0]])
    assert relabel(section, groups).tolist() == [[9001, 9001, 385, 0]]
    model.write_text(yaml.safe_dump({"nextbrain": {"merged_labels": [{"label": 9001, "labels": [352, 999]}]}}))
    with pytest.raises(ValueError, match="needs"):
        planum_labels(lut, model)
    # A model that merges nothing draws each label alone.
    model.write_text(yaml.safe_dump({"nextbrain": {}}))
    assert planum_labels(lut, model) == {310: (310,), 352: (352,), 385: (385,)}


def test_the_definition_pins_five_numbered_donors(tmp_path):
    definition = yaml.safe_load(DEFINITION.read_text(encoding="utf-8"))
    read_definition(DEFINITION)
    del definition["source"]["donors"]["EX9-19"]["commit"]
    broken = tmp_path / "donor-sections.yaml"
    broken.write_text(yaml.safe_dump(definition))
    with pytest.raises(KeyError):
        read_definition(broken)


def tissue_grid(x1, y1):
    """Stained points every 0.1 mm over [0, x1] x [0, y1] display mm."""
    xs, ys = np.meshgrid(np.arange(0, x1, 0.1), np.arange(0, y1, 0.1), indexing="ij")
    return np.column_stack([xs.ravel(), ys.ravel()])


def test_a_label_by_the_block_edge_sits_off_centre_in_a_plate_full_of_tissue():
    # The label lies 1 mm inside the block's left edge: a centred plate would be half bare slide.
    lo, hi = np.array([1.0, 24.0]), np.array([3.0, 26.0])
    centre, field = plate_window(tissue_grid(50, 50), lo, hi, 20.0, PLATE)
    assert field == 20.0
    assert centre[0] - field / 2 <= lo[0] - 0.1 * field + 1e-6  # the label clears the left margin
    assert centre[0] == pytest.approx(9.0, abs=0.2)  # and the plate holds no slide beyond x = -1
    assert centre[1] == pytest.approx(25.0, abs=0.2)  # tissue all round: centred on the label


def test_a_plate_shrinks_to_its_block_but_still_holds_the_label_inside_its_margins():
    lo, hi = np.array([4.0, 4.0]), np.array([6.0, 6.0])
    _, field = plate_window(tissue_grid(10, 10), lo, hi, 30.0, PLATE)
    assert field == pytest.approx(9.9, abs=0.01)
    _, tight = plate_window(tissue_grid(10, 10) * 0.1 + 4.5, lo, hi, 30.0, PLATE)
    assert tight == pytest.approx(2 / 0.8)


def test_a_file_cached_at_another_commit_is_not_reused(tmp_path, monkeypatch):
    monkeypatch.setattr(build_donor_sections, "CACHE", tmp_path)
    monkeypatch.setattr(build_donor_sections.urllib.request, "urlopen",
                        lambda url: io.BytesIO(url.split("/")[5].encode()))
    first = build_donor_sections.raw("EX9-19", "a" * 40, "40/matrix.txt")
    assert first.read_text() == "a" * 40
    assert build_donor_sections.raw("EX9-19", "b" * 40, "40/matrix.txt").read_text() == "b" * 40
