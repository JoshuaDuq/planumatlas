import json

import pytest
import yaml
from nibabel.freesurfer import read_annot

from brain_model.layers import cab_np, neuropsych_domains
from tests.definitions import read_changed_definition
from tests.regions import hcp_region, hcp_regions


def test_every_area_is_scored_for_every_domain():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    areas, _ = cab_np.read_label_key()
    for domain in definition["domains"]:
        assert set(scores["scores"][domain["id"]]) == {name for _, name in areas}


def test_an_area_takes_the_domains_it_reaches_highest_z_first():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    regions = hcp_regions()
    assigned = neuropsych_domains.assign(regions, definition, scores)
    threshold = definition["threshold_z"]
    for region in regions:
        found = assigned.get(region["id"], [])
        z = {domain: areas[region["source_name"]] for domain, areas in scores["scores"].items()}
        assert {member["domain"] for member in found} == {d for d, value in z.items() if value >= threshold}
        assert [member["z"] for member in found] == sorted((member["z"] for member in found), reverse=True)
    for domain in definition["domains"]:
        assert any(member["domain"] == domain["id"] for found in assigned.values() for member in found)


def test_the_overview_draws_an_area_as_its_highest_association_z_or_nothing():
    """In the right anterior insula visual perception has the highest z, and an association z of 0.3."""
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    regions = [hcp_region(side, 111, f"{side[0].upper()}_AVI_ROI") for side in ("left", "right")]
    regions.append(hcp_region("left", 179, "L_a32pr_ROI"))
    assigned = neuropsych_domains.assign(regions, definition, scores)
    drawn = {region["source_name"]: [(member["domain"], member["association"]) for member in assigned[region["id"]]
                                     if "association" in member] for region in regions}
    # Left a32pr reaches emotion, at an association z of 1.4.
    assert drawn == {"L_AVI_ROI": [("working-memory", 3.76)], "R_AVI_ROI": [("working-memory", 4.29)],
                     "L_a32pr_ROI": []}


@pytest.mark.parametrize("change", [
    lambda overview: overview["scores"].pop("L_V1_ROI"),
    lambda overview: overview["scores"].update(L_V1_ROI={"domain": "motor", "z": 9.0}),
    lambda overview: overview["atlas_scores"]["julich"].pop("left:2"),
    lambda overview: overview["scores"]["L_AVI_ROI"].pop("next_z"),
    lambda overview: overview["scores"]["L_AVI_ROI"].update(z=0.0),
    lambda overview: overview["domains"].pop(),
])
def test_an_overview_that_does_not_fit_the_scores_is_rejected(tmp_path, change):
    scores = json.loads(neuropsych_domains.SCORES.read_text(encoding="utf-8"))
    change(scores["overview"])
    path = tmp_path / "scores.json"
    path.write_text(json.dumps(scores))
    with pytest.raises(ValueError, match="overview|is (not )?drawn as"):
        neuropsych_domains.read_scores(neuropsych_domains.read_definition(), path)


def test_error_monitoring_leaves_out_prediction_error_and_so_the_accumbens():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    for name in ("Left-Accumbens-area", "Right-Accumbens-area"):
        reached = neuropsych_domains.members(scores, definition, name, table="structure_scores")
        assert "error-monitoring" not in {member["domain"] for member in reached}


def test_scores_derived_without_another_term_are_rejected(tmp_path):
    def keep_all(definition):
        next(domain for domain in definition["domains"] if domain["id"] == "error-monitoring").pop("without")
    definition = read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", keep_all)
    with pytest.raises(ValueError, match="Scores were derived without"):
        neuropsych_domains.read_scores(definition)


def test_a_note_on_a_terms_studies_is_in_both_languages(tmp_path):
    def drop_french(definition):
        next(domain for domain in definition["domains"] if domain["id"] == "planning").pop("studies_note_fr")
    with pytest.raises(ValueError, match="planning: a note on its studies needs both languages"):
        read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", drop_french)


def test_a_structure_takes_the_domains_it_reaches_highest_z_first():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    threshold = definition["threshold_z"]
    regions = [{"id": f"aseg:x:{code}", "atlas": "aseg", "kind": "structure", "source_name": name}
               for code, name in neuropsych_domains.STRUCTURES.items()]
    assigned = neuropsych_domains.assign(regions, definition, scores)
    for region in regions:
        found = assigned.get(region["id"], [])
        z = {domain: values[region["source_name"]] for domain, values in scores["structure_scores"].items()}
        assert {member["domain"] for member in found} == {d for d, value in z.items() if value >= threshold}
        assert [member["z"] for member in found] == sorted((member["z"] for member in found), reverse=True)


def test_the_cerebellar_cortex_and_brainstem_take_no_domains_even_above_the_threshold():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    unscored = {"Left-Cerebellum-Cortex", "Right-Cerebellum-Cortex", "Brain-Stem"}
    for structures in scores["structure_scores"].values():
        for name in unscored:
            structures[name] = definition["threshold_z"] + 10
    regions = [{"id": f"aseg:x:{code}", "atlas": "aseg", "kind": "structure", "source_name": name}
               for code, name in neuropsych_domains.STRUCTURES.items()]
    assigned = neuropsych_domains.assign(regions, definition, scores)
    assert {region["source_name"] for region in regions if region["id"] in assigned} == (
        set(neuropsych_domains.STRUCTURES.values()) - unscored)


def test_structure_scores_must_name_every_sampled_structure(tmp_path):
    scores = json.loads(neuropsych_domains.SCORES.read_text(encoding="utf-8"))
    del scores["structure_scores"]["fear"]["Left-Amygdala"]
    path = tmp_path / "scores.json"
    path.write_text(json.dumps(scores))
    with pytest.raises(ValueError, match="fear: structure scores must name every aseg structure"):
        neuropsych_domains.read_scores(neuropsych_domains.read_definition(), path)


def test_only_hcp_mmp_cortex_and_sampled_aseg_structures_are_assigned():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    regions = [hcp_region("left", 1, "L_V1_ROI", kind="non-region"),
               {**hcp_region("left", 2, "L_V1_ROI"), "atlas": "destrieux"},
               {"id": "aseg:left:4", "atlas": "aseg", "kind": "structure", "source_name": "Left-Lateral-Ventricle"},
               {"id": "nextbrain:left:7", "atlas": "nextbrain", "kind": "structure", "source_name": "Left-Amygdala"}]
    assert neuropsych_domains.assign(regions, definition, scores) == {}
    with pytest.raises(ValueError, match="not a left HCP-MMP area name"):
        neuropsych_domains.assign([hcp_region("left", 1, "R_V1_ROI")], definition, scores)


def test_scores_derived_for_other_terms_are_rejected(tmp_path):
    def rename(definition):
        definition["domains"][0]["term"] = "cognition"
    definition = read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", rename)
    with pytest.raises(ValueError, match="Scores were derived for"):
        neuropsych_domains.read_scores(definition)


def test_a_lesion_check_must_name_a_published_association(tmp_path):
    def invent(definition):
        definition["domains"][0]["lesion_checks"] = ["telepathy-frontal"]
    with pytest.raises(ValueError, match="no lesion association"):
        read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", invent)


def test_a_domain_must_belong_to_a_defined_group(tmp_path):
    def regroup(definition):
        definition["domains"][0]["group"] = "metacognition"
    with pytest.raises(ValueError, match="unknown group"):
        read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", regroup)


def test_a_teaching_unit_must_name_a_structure_sampled_on_both_sides(tmp_path):
    def unscored(definition):
        definition["teaching_units"]["structures"]["claustrum"] = "Claustrum"
    with pytest.raises(ValueError, match="unscored structures"):
        read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", unscored)
    def unbounded(definition):
        definition["teaching_units"]["minimum_share"] = 0
    with pytest.raises(ValueError, match="minimum share"):
        read_changed_definition(neuropsych_domains, tmp_path / "e.yaml", unbounded)


def test_each_teaching_unit_names_its_sides_structure_region_and_all_must_be_published():
    definition = neuropsych_domains.read_definition()
    structures = [{"id": f"aseg:{side}:{code}", "atlas": "aseg", "kind": "structure", "source_name": name}
                  for code, name in neuropsych_domains.STRUCTURES.items()
                  for side in ("left", "right") if name.lower().startswith(side)]
    units = [{"id": f"learning:{side}:{unit}", "atlas": "learning", "kind": "structure"}
             for unit in definition["teaching_units"]["structures"] for side in ("left", "right")]
    published = neuropsych_domains.teaching_units(structures + units, definition)
    assert published["learning:left:pallidum-external"] == "aseg:left:13"
    assert published["learning:right:pallidum-internal"] == "aseg:right:52"
    assert published["learning:right:thalamus"] == "aseg:right:49"
    assert len(published) == 2 * len(definition["teaching_units"]["structures"])
    # An anatomy without the teaching set has no units to draw.
    assert neuropsych_domains.teaching_units(structures, definition) == {}
    with pytest.raises(ValueError, match="No teaching-set unit learning:right:amygdala"):
        neuropsych_domains.teaching_units(
            structures + [unit for unit in units if unit["id"] != "learning:right:amygdala"], definition)


def test_the_overview_flag_is_a_boolean_and_holds_some_domain(tmp_path):
    def stringly(definition):
        definition["domains"][0]["overview"] = "yes"
    with pytest.raises(ValueError, match="overview must be true or false"):
        read_changed_definition(neuropsych_domains, tmp_path / "a.yaml", stringly)

    def none(definition):
        for domain in definition["domains"]:
            domain.pop("overview", None)
    with pytest.raises(ValueError, match="At least one domain must be in the overview"):
        read_changed_definition(neuropsych_domains, tmp_path / "b.yaml", none)


def test_lesion_checks_measure_cortical_parcels_and_mark_the_rest():
    definition = neuropsych_domains.read_definition()
    checks = neuropsych_domains.lesion_checks(definition, neuropsych_domains.read_scores(definition))
    # The same right angular parcel is covered differently by three domains.
    angular = {domain: mapping["coverage"] for domain, entries in checks.items()
               for entry in entries if entry["association"] == "neglect-perceptual"
               for mapping in entry["mappings"] if mapping["region"] == "destrieux:right:25"}
    assert angular == {"attention": 0.69, "visuospatial": 0.177, "spatial-attention": 0.031}
    mappings = [mapping for domain in checks.values() for check in domain for mapping in check["mappings"]]
    assert mappings
    sampled = set(neuropsych_domains.SCORED.values())
    for mapping in mappings:
        measured = mapping["region"].startswith("destrieux:") or (
            mapping["region"].startswith("aseg:") and mapping["source_name"] in sampled)
        assert (mapping["coverage"] is None) != measured
        assert mapping["coverage"] is None or 0 <= mapping["coverage"] <= 1
        if mapping["region"].startswith("aseg:") and measured:
            assert mapping["coverage"] in (0.0, 1.0)


def test_cortex_coverage_is_the_vertex_weighted_mean_of_the_parcels_it_is_compared_with():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    coverage = neuropsych_domains.cortex_coverage(definition, scores)
    assert set(coverage) == {domain["id"] for domain in definition["domains"]}
    reached = {name for name, z in scores["scores"]["language"].items() if z >= definition["threshold_z"]}
    for prefix, side in (("lh", "left"), ("rh", "right")):
        labels = neuropsych_domains.FSAVERAGE / "label"
        hcp, _, names = read_annot(labels / f"{prefix}.HCPMMP1.annot")
        parcels, _, parcel_names = read_annot(labels / f"{prefix}.aparc.a2009s.annot")
        cortex = parcels > 0
        cortex &= parcels != parcel_names.index(b"Medial_wall")
        inside = sum(names[label].decode() in reached for label in hcp[cortex] if label >= 0)
        assert coverage["language"][side] == round(inside / cortex.sum(), 3)
    assert coverage["language"]["left"] > coverage["language"]["right"]


def test_short_citations_follow_the_author_count():
    assert neuropsych_domains.short_citation({"authors": "Dronkers NF", "year": 1996}) == "Dronkers 1996"
    assert neuropsych_domains.short_citation(
        {"authors": "Goldenberg G, Karnath HO", "year": 2006}) == "Goldenberg and Karnath 2006"
    assert neuropsych_domains.short_citation(
        {"authors": "Van Valin RD Jr, Dronkers NF, Baldo JV", "year": 2004}) == "Van Valin et al. 2004"



def test_deficits_sit_under_the_functions_groups_in_the_same_order_and_words():
    deficits = yaml.safe_load(neuropsych_domains.NEUROPSYCHOLOGY.read_text(encoding="utf-8"))["groups"]
    functions = neuropsych_domains.read_definition()["groups"]
    assert [(group["id"], group["name"]["en"], group["name"]["fr"]) for group in deficits] == [
        (group["id"], group["name"], group["name_fr"]) for group in functions]


def test_the_partition_names_its_own_terms_without_a_neurosynth_org_page(monkeypatch):
    from brain_model.layers import neurosynth_terms

    definition = neurosynth_terms.read_definition()
    # "emotion" is a curated function's term, "trauma" a searched one.
    monkeypatch.setattr(neurosynth_terms, "read_definition", lambda: {
        **definition, "neurosynth_org_missing": {"terms": ["emotion", "trauma"]}})
    assert neuropsych_domains.partition(hcp_regions())["neurosynth_org_missing"] == ["emotion"]


def test_listed_atlases_take_their_own_parcel_means_and_destrieux_takes_none():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    assert definition["region_atlases"] == ["julich", "schaefer"]
    julich = {"id": "julich:left:2", "atlas": "julich", "hemisphere": "left", "source_label_id": 2,
              "source_name": "Area 44 (IFG)", "kind": "cortex"}
    gap = {**julich, "id": "julich:left:9", "source_label_id": 9, "kind": "non-region"}
    destrieux = {"id": "destrieux:left:12", "atlas": "destrieux", "hemisphere": "left",
                 "source_label_id": 12, "source_name": "G_front_inf-Opercular", "kind": "cortex"}
    assigned = neuropsych_domains.assign_atlases([julich, gap, destrieux], definition, scores)
    assert set(assigned) == {"julich", "schaefer"}
    found = assigned["julich"]["julich:left:2"]
    language = scores["atlas_scores"]["julich"]["language"]["left:2"]
    assert language >= definition["threshold_z"]
    association = scores["overview"]["atlas_scores"]["julich"]["left:2"]["z"]
    assert {"domain": "language", "z": round(language, 2), "association": round(association, 2)} in found
    assert all(member["z"] >= definition["threshold_z"] for member in found)
    assert "julich:left:9" not in assigned["julich"]


def test_an_atlas_parcel_without_a_score_is_rejected():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    missing = {"id": "schaefer:left:999", "atlas": "schaefer", "hemisphere": "left",
               "source_label_id": 999, "source_name": "x", "kind": "cortex"}
    with pytest.raises(ValueError, match="schaefer:left:999"):
        neuropsych_domains.assign_atlases([missing], definition, scores)


def share_region(atlas, label, name, hemisphere="left"):
    return {"id": f"{atlas}:{hemisphere}:{label}", "atlas": atlas, "hemisphere": hemisphere,
            "source_label_id": label, "source_name": name, "kind": "cortex"}


def test_atlas_keys_and_domain_scores_check_the_parcel_name_on_its_own_side(monkeypatch):
    def annotation(path):
        return None, None, [b"Left parcel" if path.name.startswith("lh.") else b"Right parcel"]

    monkeypatch.setattr(neuropsych_domains, "read_annot", annotation)
    region = share_region("schaefer", 0, "Left parcel", "right")
    definition = {"region_atlases": ["schaefer"], "domains": [{"id": "a"}]}
    scores = {"atlas_scores": {"schaefer": {"a": {"right:0": 2.5}}}}
    message = "schaefer:right:0 is not Left parcel on fsaverage"
    with pytest.raises(ValueError, match=message):
        neuropsych_domains.atlas_keys([region], "schaefer")
    with pytest.raises(ValueError, match=message):
        neuropsych_domains.assign_atlases([region], definition, scores)


def test_a_function_covers_the_shares_of_the_areas_reaching_it_above_the_floor_largest_first():
    overlap = {"L_A1_ROI": 0.4, "L_MBelt_ROI": 0.3, "L_STV_ROI": 0.02, "L_PBelt_ROI": 0.28}
    reached = {"a": {"L_A1_ROI": 10.0, "L_MBelt_ROI": 3.0}, "b": {"L_STV_ROI": 9.0},
               "c": {"L_STV_ROI": 4.0, "L_A1_ROI": 5.0}, "d": {"R_A1_ROI": 20.0},
               "e": {"L_A1_ROI": 3.5, "L_PBelt_ROI": 3.0}, "f": {"L_A1_ROI": 4.0, "L_PBelt_ROI": 3.0},
               "g": {"L_PBelt_ROI": 20.0}}
    # Ordered by share times z: g covers least of what is listed and comes first.
    assert neuropsych_domains.reached_shares(overlap, reached, 0.05) == [
        ("g", 0.28, 20.0), ("a", 0.7, 7.0), ("f", 0.68, 3.59), ("e", 0.68, 3.29), ("c", 0.42, 4.95)]


def test_share_floor_uses_rounded_coverage_but_the_mean_uses_the_full_share():
    overlap = {"A": 0.049, "B": 0.044}
    reached = {"above": {"A": 4.0}, "below": {"B": 9.0}}
    assert neuropsych_domains.reached_shares(overlap, reached, 0.05) == [("above", 0.05, 4.0)]


def test_a_share_atlas_region_is_measured_in_the_hcp_mmp_areas_of_its_own_side():
    transverse = share_region("destrieux", 33, "G_temp_sup-G_T_transv")
    overlap = neuropsych_domains.area_shares([transverse], "destrieux")["destrieux:left:33"]
    assert overlap and all(name.startswith("L_") for name in overlap)
    assert 0.9 < sum(overlap.values()) <= 1
    assert max(overlap, key=overlap.get) == "L_A1_ROI"


def test_a_share_atlas_region_named_otherwise_on_fsaverage_is_rejected():
    wrong = share_region("desikan", 34, "precentral")
    with pytest.raises(ValueError, match="desikan:left:34 is not precentral on fsaverage"):
        neuropsych_domains.area_shares([wrong], "desikan")


def test_destrieux_and_desikan_regions_list_the_functions_their_areas_cover():
    definition = neuropsych_domains.read_definition()
    scores = neuropsych_domains.read_scores(definition)
    assert definition["share_atlases"] == ["desikan", "destrieux"]
    regions = [share_region("destrieux", 33, "G_temp_sup-G_T_transv"),
               share_region("destrieux", 45, "S_calcarine"),
               share_region("desikan", 34, "transversetemporal"),
               share_region("desikan", 24, "precentral", "right"),
               share_region("desikan", 18, "parsopercularis")]
    assigned = neuropsych_domains.share_members(regions, definition, scores)
    first = {region: found[0]["domain"] for atlas in assigned.values() for region, found in atlas.items()}
    assert first == {"destrieux:left:33": "auditory-perception", "destrieux:left:45": "visual-perception",
                     "desikan:left:34": "auditory-perception", "desikan:right:24": "motor",
                     "desikan:left:18": "language"}
    for found in (found for atlas in assigned.values() for found in atlas.values()):
        weights = [member["share"] * member["z"] for member in found]
        assert weights == sorted(weights, reverse=True)
        assert all(definition["share_floor"] <= member["share"] <= 1
                   and member["z"] >= definition["threshold_z"] for member in found)


@pytest.mark.parametrize("change, message", [
    (lambda d: d.update(share_atlases=["destrieux", "lobes"]), "Unmeasured share atlases"),
    (lambda d: d.update(share_floor=0), "share floor"),
])
def test_share_atlases_need_an_annotation_and_a_floor_in_range(tmp_path, change, message):
    with pytest.raises(ValueError, match=message):
        read_changed_definition(neuropsych_domains, tmp_path / "d.yaml", change)
