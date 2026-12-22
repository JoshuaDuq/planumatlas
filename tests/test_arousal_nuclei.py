import pytest

from brain_model.layers import arousal_nuclei

CONFIG = {"anatomy": {"id": "cdmd"}}


@pytest.fixture
def described(monkeypatch):
    """Every nucleus's region, its limitations and its layer terms when `method` was the one chosen."""
    definition = arousal_nuclei.read_definition()
    units = {
        arousal_nuclei.region_id(nucleus, hemisphere): {"inside_envelope": 0.99}
        for nucleus, hemisphere in arousal_nuclei.unit_table(definition).values()
    }
    monkeypatch.setattr(arousal_nuclei, "template_space", lambda config: None)

    def run(method):
        checks = {"nuclei": units, "nextbrain": {}}
        monkeypatch.setattr(
            arousal_nuclei, "report", lambda config: {"chosen": method, "methods": {method: {"checks": checks}}}
        )
        describe = arousal_nuclei.describer(CONFIG, definition)
        regions = [describe(code)[0] for code in arousal_nuclei.codes(definition)]
        return regions, " ".join(arousal_nuclei.limitations(CONFIG, definition)), definition["methods"][method]

    return run


def test_segment_aan_nuclei_credit_segment_aan_and_not_the_harvard_masks(described):
    regions, limitations, terms = described("segment-aan")
    assert "Olchanyi" in terms["label"]
    assert terms["citations"][0] == "https://doi.org/10.1002/hbm.70357"
    for text in (*(region["notes"][lang] for region in regions for lang in ("en", "fr")), limitations):
        assert "SegmentAAN" in text
        assert "Harvard" not in text


def test_registered_nuclei_credit_the_harvard_atlas_and_carry_no_segment_aan_dice(described):
    regions, limitations, terms = described("synthmorph")
    assert terms["label"] == "Harvard Ascending Arousal Network Atlas 2.0"
    assert "Harvard Ascending Arousal Network Atlas 2.0" in limitations
    assert not any("SegmentAAN" in region["notes"]["en"] or "Dice" in region["notes"]["en"] for region in regions)
    assert "SegmentAAN" not in limitations


def test_the_three_weakest_nuclei_state_their_published_dice(described):
    regions, limitations, _ = described("segment-aan")
    stated = {region["display_names"]["en"]: region["notes"] for region in regions if "Dice" in region["notes"]["en"]}
    assert set(stated) == {"Locus coeruleus", "Laterodorsal tegmental nucleus", "Parabrachial complex"}
    assert "Dice 0.18 in ten controls" in stated["Laterodorsal tegmental nucleus"]["en"]
    assert "Dice 0,18 chez dix témoins" in stated["Laterodorsal tegmental nucleus"]["fr"]
    assert "0.19 for the parabrachial complex" in limitations
