import gzip
import hashlib
import shutil

import nibabel as nib
import numpy as np
import pytest

from brain_model.labels import nextbrain
from brain_model.labels.volumes import LabelGrid, offset_by, resample_nearest
from brain_model.sources import ROOT, read_config, sha256
from tests.support import read_published


@pytest.fixture
def config(tmp_path):
    config = read_config()
    config["output_directory"] = tmp_path
    return config


@pytest.fixture(scope="module")
def published(tmp_path_factory):
    """This brain's grid, regions and cut volume, built once for the tests that read them.

    The grid's labels are frozen, so a test that changed them would fail rather
    than skew the tests after it.
    """
    config = read_config()
    config["output_directory"] = tmp_path_factory.mktemp("models")
    grid, _ = nextbrain.load(config)
    grid.labels.flags.writeable = False
    regions = nextbrain.build_regions(config)
    record = nextbrain.export_atlas(config, regions)
    return config, grid, regions, record


def on_grid(config, labels):
    """Wrap an array in the reference grid's own header and affine."""
    reference = nib.load(config["source_directory"] / "mri/aseg.mgz")
    header = reference.header.copy()
    header.set_data_dtype(np.int32)
    return nib.MGHImage(labels.astype(np.int32), reference.affine, header=header)


def use_volume(config, directory, image, lut):
    """The volume and a LUT that also lists the configured merges' constituents, as load requires."""
    nib.save(image, directory / "volume.mgz")
    parts = "".join(
        f"{label + offset} part 0 0 0 0\n"
        for merge in nextbrain.merges(config)
        for label in merge["labels"]
        for offset in (0, nextbrain.HEMISPHERE_OFFSET)
    )
    (directory / "lut.txt").write_text(lut + parts)
    config["nextbrain"] = {**config["nextbrain"], "directory": directory,
                           "volume": "volume.mgz", "lut": "lut.txt"}


def aseg_on(config, spacing):
    """aseg's caudate relabelled as NextBrain's head of caudate, on a finer grid."""
    aseg = nib.load(config["source_directory"] / "mri/aseg.mgz")
    tkr = aseg.header.get_vox2ras_tkr()
    grid = np.diag([spacing, spacing, spacing, 1.0])
    grid[:3, 3] = [-30, -10, -10]
    shape = (int(60 / spacing),) * 3
    source = np.asarray(aseg.dataobj)
    labels, _ = resample_nearest(np.where(source == 11, 48, 0), tkr, grid, shape)
    scanner = np.linalg.inv(nextbrain.scanner_to_surface(config)) @ grid
    return labels, grid, nib.MGHImage(labels.astype(np.int32), scanner)


def test_a_finer_grid_is_placed_by_its_scanner_affine_not_its_own_header(config, tmp_path):
    """An MGH header's tkregister matrix is centred on its own volume.

    For any grid but the conformed subject grid that is not the subject's surface
    RAS, so a 0.4 mm volume read through it would land centimetres away.
    """
    labels, grid, image = aseg_on(config, 0.5)
    assert not np.allclose(image.header.get_vox2ras_tkr(), grid, atol=1)
    use_volume(config, tmp_path, image, "0 Unknown 0 0 0 0\n48 Left-head_of_caudate 1 2 3 0\n")

    placed, _ = nextbrain.load(config)
    np.testing.assert_allclose(placed.voxel_to_surface, grid, atol=1e-4)
    np.testing.assert_array_equal(placed.labels, labels)
    assert placed.voxel_volume_mm3 == pytest.approx(0.125)


def test_a_volume_that_misses_this_brain_is_refused(config, tmp_path):
    labels, grid, _ = aseg_on(config, 0.5)
    shifted = grid.copy()
    shifted[0, 3] += 100  # out of the head; a smaller shift lands in other tissue
    scanner = np.linalg.inv(nextbrain.scanner_to_surface(config)) @ shifted
    use_volume(config, tmp_path, nib.MGHImage(labels.astype(np.int32), scanner),
               "0 Unknown 0 0 0 0\n48 Left-head_of_caudate 1 2 3 0\n")

    with pytest.raises(ValueError, match="not registered to this brain"):
        nextbrain.load(config)


def test_a_label_absent_from_the_published_table_is_refused(config, tmp_path):
    labels = np.zeros((256, 256, 256), np.int32)
    labels[10, 10, 10] = 4242
    use_volume(config, tmp_path, on_grid(config, labels),
               "0 Unknown 0 0 0 0\n7 Left-thalamus 1 2 3 0\n")

    with pytest.raises(ValueError, match=r"absent from the published LUT: \[4242\]"):
        nextbrain.load(config)


SN_MERGE = [{"label": 9001, "name": "substantia_nigra", "labels": [310, 352]}]
SN_TABLE = {
    0: ("Unknown", [0, 0, 0]), 385: ("Left-red_nucleus", [7, 8, 9]),
    310: ("Left-snr", [1, 2, 3]), 352: ("Left-snc", [4, 5, 6]),
    10310: ("Right-snr", [1, 2, 3]), 10352: ("Right-snc", [4, 5, 6]),
}


def test_merged_labels_become_one_label_in_each_hemisphere():
    labels = np.array([310, 352, 10310, 10352, 385])
    assert nextbrain.relabel(labels, SN_MERGE).tolist() == [9001, 9001, 19001, 19001, 385]
    merged = nextbrain.merged_table(SN_TABLE, SN_MERGE)
    assert sorted(merged) == [0, 385, 9001, 19001]
    assert merged[19001] == ("Right-substantia_nigra", [1, 2, 3])


def test_a_merge_onto_a_label_already_in_the_table_is_refused():
    with pytest.raises(ValueError, match="9001 free"):
        nextbrain.merged_table({**SN_TABLE, 9001: ("Left-other", [0, 0, 0])}, SN_MERGE)


def test_this_brains_substantia_nigra_is_one_region_per_side(published):
    _, _, regions, _ = published
    merged = [region for region in regions if region["source_name"] == "substantia_nigra"]
    assert {region["source_label_id"] for region in merged} == {9001, 19001}
    assert all("352" in region["notes"]["en"] and "352" in region["notes"]["fr"] for region in merged)
    assert not {310, 352, 10310, 10352} & {region["source_label_id"] for region in regions}


def test_a_field_is_drawn_as_one_solid_and_its_layers_stay_labels(published):
    config, grid, regions, _ = published
    _, table = nextbrain.load(config)
    drawn, drawn_table = nextbrain.drawn(config, grid, table)
    minimum = config["nextbrain"]["minimum_mesh_volume_mm3"]
    solids = set(nextbrain.meshed_indices(drawn, drawn_table, minimum))
    labels = {region["source_label_id"] for region in regions}
    for field in nextbrain.fields(config):
        for offset in (0, nextbrain.HEMISPHERE_OFFSET):
            parts = nextbrain.field_parts(config, grid, field["label"] + offset)
            assert field["label"] + offset in solids
            assert parts and not set(parts) & solids
            assert set(parts) <= labels
            np.testing.assert_array_equal(
                drawn.labels == field["label"] + offset, np.isin(grid.labels, parts)
            )
    assert nextbrain.field_parts(config, grid, 345) is None


def test_the_fields_hold_every_layer_of_ca1_to_ca4_and_the_dentate_gyrus(config):
    lut = nextbrain.read_lut(nextbrain.paths(config)[1])
    layers = {
        label for label, (name, _) in lut.items()
        if label < nextbrain.HEMISPHERE_OFFSET and name.endswith(
            ("_ca1", "_ca2", "_ca3", "_ca4", "_dentate_gyrus"))
    }
    gathered = [label for field in nextbrain.fields(config) for label in field["labels"]]
    assert sorted(gathered) == sorted(layers)


def test_a_procedure_its_provenance_does_not_record_is_refused(config):
    """Limitations follow the configured procedure, so it must be the true one."""
    path = nextbrain.paths(config)[0].relative_to(ROOT).as_posix()
    provenance = {"sources": [{"path": path, "procedure": "scripts/warp_nextbrain.py: SyN"}]}
    assert config["nextbrain"]["procedure"] == nextbrain.SUBJECT_SEGMENTATION
    with pytest.raises(ValueError, match="recorded by scripts/warp_nextbrain.py"):
        nextbrain.verify_procedure(config, provenance)
    provenance["sources"][0]["procedure"] = "scripts/segment_nextbrain.py: SuperSynth"
    nextbrain.verify_procedure(config, provenance)


def test_a_second_run_must_be_the_recorded_one():
    config = read_config("mni152")
    path = nextbrain.paths(config)[0].relative_to(ROOT).as_posix()
    source = {"path": path, "procedure": "scripts/segment_nextbrain.py: SuperSynth"}
    with pytest.raises(ValueError, match="configured stiffer_registration"):
        nextbrain.verify_procedure(config, {"sources": [source]})
    source["stiffer_registration"] = {**nextbrain.stiffer_registration(config), "rule": "any"}
    nextbrain.verify_procedure(config, {"sources": [source]})
    source["stiffer_registration"]["labels"] = [315]
    with pytest.raises(ValueError, match="configured stiffer_registration"):
        nextbrain.verify_procedure(config, {"sources": [source]})
    # And a brain made by one run is not recorded with two.
    cdmd = read_config("cdmd")
    source["path"] = nextbrain.paths(cdmd)[0].relative_to(ROOT).as_posix()
    with pytest.raises(ValueError, match="configured stiffer_registration"):
        nextbrain.verify_procedure(cdmd, {"sources": [source]})


def test_the_surface_floor_is_a_volume_whatever_the_grid():
    table = {0: ("Unknown", [0, 0, 0]), 48: ("Left-head_of_caudate", [0, 0, 0]),
             79: ("Left-putamen", [0, 0, 0])}
    labels = np.zeros((20, 20, 20), np.int64)
    labels.ravel()[:156] = 48       # 156 x 0.064 mm³ = 9.98 mm³
    labels.ravel()[200:357] = 79    # 157 x 0.064 mm³ = 10.05 mm³
    grid = LabelGrid(labels, np.diag([0.4, 0.4, 0.4, 1.0]), [0.4] * 3)
    assert nextbrain.meshed_indices(grid, table, 10) == [79]


def test_a_cut_block_holds_its_most_frequent_label():
    labels = np.zeros((2, 2, 4), np.int64)
    labels[:, :, :2] = [[[5, 5], [5, 7]], [[7, 5], [0, 5]]]
    labels[:, :, 2:] = 9
    np.testing.assert_array_equal(nextbrain.block_majority(labels, 2), [[[5, 9]]])


def test_a_tied_block_goes_to_the_label_rarer_in_the_volume():
    labels = np.full((2, 2, 6), 3, np.int64)
    labels[:, :, :2] = [[[3, 3], [3, 3]], [[8, 8], [8, 8]]]   # 3 is commoner
    labels[:, :, 2:4] = [[[4, 4], [4, 4]], [[6, 6], [6, 6]]]  # 4 and 6 equally rare
    np.testing.assert_array_equal(nextbrain.block_majority(labels, 2), [[[8, 4, 3]]])


def test_a_block_past_the_grid_edge_counts_background_there():
    labels = np.full((3, 2, 2), 5, np.int64)
    labels[2] = 0
    coarse = nextbrain.block_majority(labels, 2)
    assert coarse.shape == (2, 1, 1)
    np.testing.assert_array_equal(coarse[:, 0, 0], [5, 0])


def test_the_block_is_whole_source_voxels_nearest_the_cut_spacing():
    def grid(spacing):
        return LabelGrid(np.zeros((2, 2, 2)), np.eye(4), [spacing] * 3)

    assert nextbrain.cut_block(grid(0.4000000059604645), 0.8) == 2
    assert nextbrain.cut_block(grid(1.0), 0.8) == 1


def test_published_cut_labels_are_the_source_block_majorities(published):
    config, grid, _, record = published
    coarse, block = nextbrain.cut_grid(grid, config["nextbrain"]["cut_label_spacing_mm"])

    codes = read_published(
        record, config["output_directory"] / record["file"], coarse.labels.shape
    )
    lut = np.array([label["source_label_id"] for label in record["labels"]])
    np.testing.assert_array_equal(lut[codes], coarse.labels)
    payload = gzip.decompress((config["output_directory"] / record["file"]).read_bytes())
    assert hashlib.sha256(payload).hexdigest() == record["decoded_sha256"]
    # The crop's own affine: block centres, shifted to the box's corner.
    np.testing.assert_allclose(
        record["voxel_to_surface_ras_mm"],
        coarse.voxel_to_surface @ offset_by(record["crop_corner_voxel"]),
    )
    assert record["voxel_spacing_mm"] == [size * block for size in grid.spacing_mm]
    assert nextbrain.validate_volume(config, record, grid)["every_block_is_its_majority"]


def test_validation_refuses_a_cut_block_that_lost_its_majority(published, tmp_path):
    config, _, _, record = published
    # Damaged in a copy, so the shared cut volume stays as it was published.
    path = tmp_path / record["file"]
    shutil.copyfile(config["output_directory"] / record["file"], path)
    config, record = {**config, "output_directory": tmp_path}, dict(record)
    codes = np.frombuffer(gzip.decompress(path.read_bytes()), record["dtype"]).copy()
    # A block inside one structure, so clearing it cannot leave background tied.
    grid = codes.reshape(record["shape"], order="F")
    core = grid[1:-1, 1:-1, 1:-1]
    inside = (core != 0) & np.all([core == np.roll(grid, shift, axis)[1:-1, 1:-1, 1:-1]
                                   for axis in range(3) for shift in (1, -1)], axis=0)
    target = np.argwhere(inside)[len(np.argwhere(inside)) // 2] + 1
    grid[tuple(target)] = 0
    payload = grid.tobytes(order="F")
    path.write_bytes(gzip.compress(payload, mtime=0))
    record.update(sha256=sha256(path), decoded_sha256=hashlib.sha256(payload).hexdigest())

    with pytest.raises(ValueError, match="most frequent label"):
        nextbrain.validate_volume(config, record, published[1])


def test_every_cut_label_resolves_to_a_published_region(published):
    _, _, regions, record = published
    region_ids = {region["id"] for region in regions}
    for label in record["labels"]:
        if label["source_label_id"] == nextbrain.BACKGROUND:
            assert label["region_id"] is None
        else:
            assert label["region_id"] in region_ids


def test_regions_cover_only_delineated_rois_and_measure_what_they_contain(published):
    _, grid, regions, _ = published
    present = set(np.unique(grid.labels).tolist()) - {nextbrain.BACKGROUND}
    # Counted by bincount, not the np.unique the regions were measured with.
    counts = np.bincount(grid.labels.ravel())

    assert {region["source_label_id"] for region in regions} == present
    for region in regions:
        count = int(counts[region["source_label_id"]])
        assert region["voxel_count"] == count
        assert region["segmentation_volume_mm3"] == pytest.approx(
            count * grid.voxel_volume_mm3
        )
        # No mesh is published for these, which is the point of the kind.
        assert region["kind"] == "tissue-region"
        assert "vertex_count" not in region


def test_cortical_cut_parcels_carry_network_composition(published):
    """Yeo membership is measured on the surface; NextBrain cortex is a volume.

    The cut can only paint one colour per parcel, so each cortical ROI reports
    the network that holds most of the nearest pial/white vertices — the same
    nearest-vertex rule the HCP cut labels already use. Nuclei have no cortical
    surface and must not be given a network.
    """
    from brain_model.layers import networks as yeo

    config, _, regions, _ = published
    assert yeo.is_declared(config)
    regions = {region["id"]: region for region in regions}
    cortex = [
        region for region in regions.values()
        if "ctx-" in region["source_published_name"]
    ]
    assert cortex, "NextBrain cortical parcels should be present"
    for region in cortex:
        assert region.get("networks"), region["id"]
        assert region["networks"][0]["network"] in yeo.NETWORKS
    assert "networks" not in regions["nextbrain:left:48"]


def test_pericalcarine_cortex_is_visual(published):
    regions = {region["id"]: region for region in published[2]}
    assert regions["nextbrain:left:2021"]["networks"][0]["network"] == "Vis"


def test_hemisphere_comes_from_the_index_not_the_published_name(published):
    """NextBrain names every cortical parcel `ctx-rh-` on both sides."""
    regions = {region["id"]: region for region in published[2]}
    left = regions["nextbrain:left:2035"]
    right = regions["nextbrain:right:12035"]

    assert left["source_published_name"] == "Left-ctx-rh-insula"
    assert right["source_published_name"] == "Right-ctx-rh-insula"
    # The vestigial fragment is dropped so the displayed name cannot contradict
    # the hemisphere recorded beside it, but the published string is retained.
    assert left["source_name"] == right["source_name"] == "insula"
    assert left["hemisphere"] == "left"
    assert right["hemisphere"] == "right"


def test_a_cut_label_without_a_published_region_is_a_build_error(published):
    # Refused before anything is written, so the shared cut volume is untouched.
    config, _, regions, _ = published
    with pytest.raises(ValueError, match="Cut label has no published region"):
        nextbrain.export_atlas(config, regions[1:])


def test_a_declared_atlas_whose_volume_is_absent_is_refused(config, tmp_path):
    from brain_model.build import require_layer_inputs

    config["nextbrain"] = {**config["nextbrain"], "directory": tmp_path}
    assert nextbrain.is_declared(config)
    with pytest.raises(ValueError, match="inputs are missing"):
        require_layer_inputs(config)


def test_an_undeclared_atlas_is_left_out_even_when_its_volume_is_present(config):
    from brain_model.build import cut_atlases, detail_levels

    config["anatomy"] = {**config["anatomy"], "layers": []}
    assert nextbrain.ATLAS_ID not in [level["id"] for level in detail_levels(config)]
    assert nextbrain.ATLAS_ID not in [atlas["id"] for atlas in cut_atlases(config)]


def region(index, atlas="nextbrain", **fields):
    return {"id": f"{atlas}:{index}", "atlas": atlas, "source_label_id": index,
            "hemisphere": nextbrain.hemisphere_of(index), **fields}


def volume_regions(config):
    """Published regions as the build leaves them: every label drawn at NextBrain's own volume."""
    regions = [region(index, segmentation_volume_mm3=volume)
               for index, volume in nextbrain.posterior_volumes(config).items() if volume > 0]
    unit = {"id": "learning:left:medulla", "atlas": "learning", "source_atlas": "nextbrain",
            "source_label_id": None, "source_label_ids": [662, 654], "hemisphere": "left"}
    field = {"id": "nextbrain:9005", "atlas": "nextbrain", "source_label_id": None,
             "source_label_ids": [367, 364], "hemisphere": "left", "segmentation_volume_mm3": 1.0}
    regions += [unit, field, region(17, "aseg"), {"id": "learning:left:lobule", "atlas": "learning",
                                           "source_atlas": "cerebnet", "source_label_ids": [5]}]
    nextbrain.add_posterior_volumes(config, regions)
    return regions


def test_a_regions_volume_is_nextbrains_own_with_a_merge_a_field_and_a_unit_summed():
    config = read_config("cdmd")
    regions = {region["id"]: region for region in volume_regions(config)}
    volume = {row.split(",")[0]: float(row.split(",")[2]) for row in
              nextbrain.volumes_path(config).read_text(encoding="utf-8").splitlines()[1:]}
    assert regions["nextbrain:654"]["posterior_volume_mm3"] == pytest.approx(42.116)
    assert regions["nextbrain:19001"]["posterior_volume_mm3"] == pytest.approx(
        volume["10352"] + volume["10310"], abs=1e-3)
    assert regions["learning:left:medulla"]["posterior_volume_mm3"] == pytest.approx(
        volume["662"] + volume["654"], abs=1e-3)
    assert regions["nextbrain:9005"]["posterior_volume_mm3"] == pytest.approx(
        volume["367"] + volume["364"], abs=1e-3)
    assert not [key for key in ("aseg:17", "learning:left:lobule") if "posterior_volume_mm3" in regions[key]]


def test_a_published_volume_that_is_not_nextbrains_fails_validation():
    config = read_config("cdmd")
    regions = volume_regions(config)
    report = nextbrain.validate_posterior_volumes(config, regions)
    assert report["median_ratio_to_drawn"] == {"left": pytest.approx(1, abs=1e-3), "right": pytest.approx(1, abs=1e-3)}
    assert report["labels_drawn_under_half"] == 0

    altered = [dict(region) for region in regions]
    altered[3]["posterior_volume_mm3"] += 0.01
    with pytest.raises(ValueError, match="disagrees with NextBrain's"):
        nextbrain.validate_posterior_volumes(config, altered)
    del altered[3]["posterior_volume_mm3"]
    with pytest.raises(ValueError, match="missing or out of place"):
        nextbrain.validate_posterior_volumes(config, altered)
    # Volumes of a segmentation on another grid: each region drawn at twice them.
    doubled = [region | {"segmentation_volume_mm3": 2 * region["segmentation_volume_mm3"]}
               if "segmentation_volume_mm3" in region else region for region in regions]
    with pytest.raises(ValueError, match="not this label volume's"):
        nextbrain.validate_posterior_volumes(config, doubled)


def test_the_midbrain_sizes_are_noted_where_they_are_reversed_and_only_there():
    for anatomy, reversed_sizes in (("cdmd", True), ("mni152", False)):
        config = read_config(anatomy)
        volumes = nextbrain.posterior_volumes(config)
        for offset in (0, nextbrain.HEMISPHERE_OFFSET):
            subthalamic = sum(volumes[label + offset] for label in (315, 316, 321))
            assert (subthalamic > volumes[385 + offset]) is reversed_sizes
            for labels in ([385], [316], [315, 316, 321]):
                notes = nextbrain.region_notes(config, [label + offset for label in labels])
                assert ("Keuken" in notes["en"] if notes else False) is reversed_sizes
                assert ("Keuken" in notes["fr"] if notes else False) is reversed_sizes


def test_a_label_the_published_atlas_draws_elsewhere_says_so_with_its_dice():
    config = read_config("mni152")
    own = {"en": "Own.", "fr": "Propre."}
    grey = nextbrain.region_notes(config, [10465], own)
    assert grey["en"].startswith("Own. ") and grey["en"].endswith("(Dice 0.40).")
    assert grey["fr"].startswith("Propre. ") and grey["fr"].endswith("(Dice 0,40).")
    tegmental = nextbrain.region_notes(config, [435])
    assert "4.5 mm" in tegmental["en"] and "4,5 mm" in tegmental["fr"] and "Dice 0.02" in tegmental["en"]
    # A label in place, and a union of labels, take no Dice of one label.
    assert nextbrain.region_notes(config, [48]) is None
    assert nextbrain.region_notes(config, [48, 465], own) == own
    # The warp of the older MNI volume is not the simplified atlas.
    config["nextbrain"] = {**config["nextbrain"], "procedure": nextbrain.MNI152_WARP}
    assert nextbrain.region_notes(config, [435], own) == own
