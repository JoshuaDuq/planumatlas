import json

import numpy as np
import pytest

from brain_model.layers import networks, networks_17
from brain_model.layers.networks_17 import (
    COLORS,
    NAMED_AFTER,
    NETWORKS,
    NONE,
    counts,
    network_of,
)
from brain_model.sources import read_config

MEDIAL_WALL = "Background+FreeSurfer_Defined_Medial_Wall"
CONFIG = read_config("cdmd")


def published(anatomy):
    config = read_config(anatomy)
    directory = config["output_directory"]
    manifest = json.loads((directory / "manifest.json").read_text(encoding="utf-8"))
    regions = json.loads((directory / networks_17.REGIONS_FILE).read_text(encoding="utf-8"))["regions"]
    return config, manifest, regions


built = pytest.mark.skipif(
    not (CONFIG["output_directory"] / networks_17.REGIONS_FILE).exists(),
    reason="the CDMD model is not built",
)


@pytest.mark.parametrize(
    ("parcel", "expected"),
    [
        ("17Networks_LH_VisCent_ExStr_1", "VisCent"),
        ("17Networks_RH_SalVentAttnB_PFCmp_1", "SalVentAttnB"),
        ("17Networks_LH_DefaultA_PFCd_1", "DefaultA"),
        # Temporal parietal parcels carry no location; only the third field is read.
        ("17Networks_LH_TempPar_6", "TempPar"),
        ("7Networks_LH_Vis_1", None),
        (MEDIAL_WALL, None),
    ],
)
def test_parcel_names_carry_their_network(parcel, expected):
    assert network_of(parcel) == expected


def test_an_unknown_network_is_an_error_rather_than_a_silent_none():
    with pytest.raises(ValueError, match="Invented"):
        network_of("17Networks_LH_Invented_1")


def test_a_truncated_parcel_name_is_an_error_rather_than_no_network():
    with pytest.raises(ValueError, match="parcel name"):
        network_of("17Networks_LH_VisCent")


def test_the_networks_are_yeos_seventeen_in_their_published_numbering():
    assert len(NETWORKS) == len(set(NETWORKS)) == 17
    assert list(COLORS) == NETWORKS
    # FreeSurfer's Yeo2011_17Networks_ColorLUT.txt, rows 1, 11, 14 and 17.
    assert [COLORS[NETWORKS[number - 1]] for number in (1, 11, 14, 17)] == [
        [120, 18, 134], [119, 140, 176], [12, 48, 255], [205, 62, 78],
    ]
    assert [NETWORKS[number - 1] for number in (1, 11, 14, 17)] == [
        "VisCent", "ContC", "TempPar", "DefaultB",
    ]


def test_each_network_is_named_after_one_of_the_seven_or_after_none():
    assert set(NAMED_AFTER) == set(NETWORKS)
    assert [name for name, seven in NAMED_AFTER.items() if seven is None] == ["TempPar"]
    assert {seven for seven in NAMED_AFTER.values() if seven} == set(networks.NETWORKS)
    assert all(name.startswith(seven) for name, seven in NAMED_AFTER.items() if seven)


def test_a_vertex_takes_the_network_of_the_parcel_it_carries_in_the_other_order():
    names = [MEDIAL_WALL, "7Networks_LH_Vis_1", "7Networks_LH_Default_Temp_5"]
    paired = {
        MEDIAL_WALL: MEDIAL_WALL,
        # A Visual parcel of the seven that the seventeen put in Dorsal attention A.
        "7Networks_LH_Vis_1": "17Networks_LH_DorsAttnA_TempOcc_2",
        "7Networks_LH_Default_Temp_5": "17Networks_LH_TempPar_1",
    }
    # -1 is what FreeSurfer writes for a vertex no parcel claims.
    result = networks_17.network_indices(np.array([0, 1, 2, -1, 1]), names, paired)
    assert result.dtype == np.uint8
    assert result.tolist() == [NONE, 5, 14, NONE, 5]
    assert NETWORKS[5 - 1] == "DorsAttnA" and NETWORKS[14 - 1] == "TempPar"


def test_labels_outside_the_name_table_are_rejected():
    with pytest.raises(ValueError, match="name table"):
        networks_17.network_indices(np.array([0, 7]), [MEDIAL_WALL], {MEDIAL_WALL: MEDIAL_WALL})


def test_a_parcel_the_other_order_does_not_pair_is_rejected():
    with pytest.raises(ValueError, match="paired"):
        networks_17.network_indices(np.array([0]), ["7Networks_LH_Vis_1"], {})


@pytest.mark.parametrize(
    "paired",
    [
        {MEDIAL_WALL: "17Networks_LH_VisCent_ExStr_1", "7Networks_LH_Vis_1": MEDIAL_WALL},
        {MEDIAL_WALL: MEDIAL_WALL, "7Networks_LH_Vis_1": MEDIAL_WALL},
    ],
)
def test_orders_that_disagree_on_what_is_a_parcel_are_rejected(paired):
    with pytest.raises(ValueError, match="disagree"):
        networks_17.network_indices(np.array([0, 1]), [MEDIAL_WALL, "7Networks_LH_Vis_1"], paired)


def test_counts_list_the_assigned_samples_most_first_and_leave_the_unassigned_out():
    vis, default = NETWORKS.index("VisCent") + 1, NETWORKS.index("DefaultA") + 1
    assert counts(np.array([vis, default, default, NONE, NONE])) == [["DefaultA", 2], ["VisCent", 1]]
    assert counts(np.array([NONE, NONE])) == []
    assert counts(np.array([], dtype=np.uint8)) == []


def test_equal_counts_keep_the_published_order():
    late, early = NETWORKS.index("DefaultB") + 1, NETWORKS.index("SomMotA") + 1
    assert counts(np.array([late, early, late, early])) == [["SomMotA", 2], ["DefaultB", 2]]


def test_the_published_palette_sits_within_the_configured_jitter():
    from nibabel.freesurfer.io import read_annot

    jitter = CONFIG["networks"]["maximum_color_jitter"]
    atlas = networks_17.parcellation(CONFIG)
    label = CONFIG["anatomy"]["hcp_source_directory"] / "label"
    for prefix in ("lh", "rh"):
        _, colors, names = read_annot(label / f"{prefix}.{atlas['names_from']}.annot")
        networks.verify_palette(colors, names, jitter, network_of, COLORS)
    parcel = next(i for i, name in enumerate(names) if network_of(name.decode()))
    red = COLORS[network_of(names[parcel].decode())][0]
    colors = colors.copy()
    colors[parcel, 0] = red + jitter + 1 if red < 128 else red - jitter - 1
    with pytest.raises(ValueError, match="jitter"):
        networks.verify_palette(colors, names, jitter, network_of, COLORS)


def test_the_two_orders_networks_are_not_parts_of_a_whole():
    """Of the 400 published parcels, 52 lie in a 17-network named after another of the seven, and
    Temporal parietal's 16 in one named after none."""
    assert networks_17.pairing_record(CONFIG) == {
        "parcels": 400,
        "named_after_another_network": 52,
        "named_after_none": 16,
    }


def test_the_layer_needs_the_parcellation_with_both_its_orders():
    config = {**CONFIG, "atlases": [
        {key: value for key, value in atlas.items() if key != "names_from"}
        for atlas in CONFIG["atlases"]
    ]}
    with pytest.raises(ValueError, match="17-network order"):
        networks_17.parcellation(config)


@built
def test_the_published_cdmd_networks_are_the_pinned_files_on_the_cortex_files_vertices():
    config, manifest, _ = published("cdmd")
    report = networks_17.validate(config, manifest)
    assert report["pairing"] == networks_17.pairing_record(config)
    directory = config["output_directory"]
    for atlas_id, record in manifest[networks_17.LAYER]["files"].items():
        codes = np.frombuffer((directory / record["file"]).read_bytes(), dtype=np.uint8)
        assert len(codes) == record["vertex_count"] == report["vertices"][atlas_id]
        assert codes.max() <= len(NETWORKS) and (codes == NONE).any()
        assert set(np.unique(codes)) == set(range(len(NETWORKS) + 1))


@built
@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_each_schaefer_parcel_counts_all_its_vertices_in_the_network_its_name_carries(anatomy):
    """The cortex build wrote each parcel's 17-network name into the manifest on its own."""
    _, manifest, regions = published(anatomy)
    parcels = [
        region for region in manifest["regions"]
        if region["atlas"] == "schaefer" and region["kind"] == "cortex"
    ]
    assert len(parcels) == 400
    for region in parcels:
        assert regions[region["id"]] == [
            [network_of(region["source_17_network_name"]), region["source_vertex_count"]]
        ]


@built
@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_the_counts_cover_each_hemispheres_assigned_vertices_on_every_atlas(anatomy):
    config, manifest, regions = published(anatomy)
    assigned = manifest[networks_17.LAYER]["assigned_vertices"]
    hemisphere = {region["id"]: region["hemisphere"] for region in manifest["regions"]}
    for atlas in config["atlases"]:
        for side in ("left", "right"):
            total = sum(
                count
                for region_id, shares in regions.items()
                if region_id.startswith(f"{atlas['id']}:") and hemisphere[region_id] == side
                for _, count in shares
            )
            assert total == assigned[side], (atlas["id"], side)


@built
@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_nextbrain_cortical_regions_are_counted_and_other_regions_are_not(anatomy):
    _, manifest, regions = published(anatomy)
    by_id = {region["id"]: region for region in manifest["regions"]}
    counted = [region_id for region_id in regions if region_id.startswith("nextbrain:")]
    assert counted
    # The regions the seven networks are shared out over, and no others.
    assert set(counted) == {
        region["id"] for region in manifest["regions"]
        if region["atlas"] == "nextbrain" and region.get("networks")
    }
    assert all(by_id[region_id]["kind"] == "tissue-region" for region_id in counted)
    assert all(shares[0][1] >= shares[-1][1] for shares in regions.values())
