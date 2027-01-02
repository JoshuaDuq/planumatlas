"""The validators refuse a published value that no longer agrees with its source.

Each case alters one value of the published CDMD files in memory and expects the refusal's message.
The configuration declares only the atlases and layers a case reads, so the real checks stay quick.
"""

import copy
import gzip
import hashlib
import json

import nibabel as nib
import numpy as np
import pytest
from nibabel.freesurfer.io import read_geometry

from brain_model import validate, validate_volumes
from brain_model.labels import nextbrain
from brain_model.layers import neurosynth_terms
from brain_model.sources import ROOT, read_config, scoped_sources
from brain_model.validate_placement import validate_placements

CONFIG = read_config("cdmd")
PUBLISHED = CONFIG["output_directory"]
DESTRIEUX = next(atlas for atlas in CONFIG["atlases"] if atlas["id"] == "destrieux")
FRONTOMARGINAL, OCCIPITAL = "destrieux:left:1", "destrieux:left:2"
THALAMI = "aseg:left:10", "aseg:right:49"


def read(name):
    return json.loads((PUBLISHED / name).read_text(encoding="utf-8"))


MANIFEST = read("manifest.json")


def declaring(*layers, **changes):
    return {**CONFIG, "atlases": [DESTRIEUX], "anatomy": {**CONFIG["anatomy"], "layers": list(layers)}, **changes}


def manifest_of(*atlases):
    """A copy of the published manifest with the Destrieux cortex, aseg and the regions of `atlases`."""
    kept = {"destrieux", "aseg", *atlases}
    return copy.deepcopy({
        "atlases": [atlas for atlas in MANIFEST["atlases"] if atlas["id"] == "destrieux"],
        "detail_levels": [level for level in MANIFEST["detail_levels"] if level["id"] == "aseg"],
        "regions": [region for region in MANIFEST["regions"] if region["atlas"] in kept],
    })


@pytest.mark.parametrize("anatomy", ["cdmd", "mni152"])
def test_each_published_manifest_records_the_current_sources(anatomy):
    manifest = json.loads((ROOT / f"public/models/{anatomy}/manifest.json").read_text(encoding="utf-8"))
    sources = json.loads((ROOT / "data/sources.json").read_text(encoding="utf-8"))
    validate.validate_provenance(manifest, scoped_sources(sources, anatomy))
    section = next(source for source in sources["sources"] if source["path"] == "data/brainstem-sections.json")
    section["sha256"] = "0" * 64
    with pytest.raises(ValueError, match="provenance differs from data/sources.json"):
        validate.validate_provenance(manifest, scoped_sources(sources, anatomy))


def region(manifest, region_id):
    return next(region for region in manifest["regions"] if region["id"] == region_id)


def exchange(field, first, second):
    def change(manifest):
        a, b = region(manifest, first), region(manifest, second)
        a[field], b[field] = b[field], a[field]
    return change


# Where a region is ----------------------------------------------------------------------------------

@pytest.fixture(scope="module")
def nextbrain_source():
    return nextbrain.load(CONFIG)


@pytest.fixture(scope="module")
def tissues():
    return read("tissue-labels.json")


def test_the_published_anchors_are_accepted(tissues):
    report = validate_placements(declaring(), manifest_of(), tissues, None)
    assert report == {"anchors_inside_own_label": {"destrieux": 148, "aseg": 32}, "placed_on_surface_no_ribbon_voxel": []}


@pytest.mark.parametrize(("layers", "atlases", "first", "second"), [
    ((), (), FRONTOMARGINAL, OCCIPITAL),
    ((), (), *THALAMI),
    (("nextbrain",), ("nextbrain",), "nextbrain:left:119", "nextbrain:left:206"),
    (("nextbrain",), ("nextbrain", "learning"), "learning:left:pallidum-external", "learning:left:pallidum-internal"),
    (("arterial_territories",), ("arterial",), "arterial:left:aca", "arterial:right:aca"),
], ids=["cortex", "aseg", "nextbrain", "teaching set", "arterial territories"])
def test_an_anchor_in_another_region_is_refused(layers, atlases, first, second, tissues, request):
    source = request.getfixturevalue("nextbrain_source") if "nextbrain" in layers else None
    manifest = manifest_of(*atlases)
    exchange("anchor_ras_mm", first, second)(manifest)
    with pytest.raises(ValueError, match=f"({first}|{second})'s anchor lies outside its own label"):
        validate_placements(declaring(*layers), manifest, tissues, source)


@pytest.mark.parametrize(("change", "message"), [
    (lambda manifest: region(manifest, THALAMI[0]).pop("centroid_ras_mm"), "aseg:left:10 has no centroid_ras_mm"),
    (lambda manifest: region(manifest, THALAMI[0]).update(anchor_ras_mm=[-11.5, -12.0, 25.0]), "is not a voxel centre"),
    (lambda manifest: region(manifest, THALAMI[0]).update(atlas="unlisted"), "Some placed regions were not checked"),
], ids=["no centroid", "between voxels", "atlas no check covers"])
def test_a_region_whose_place_cannot_be_checked_is_refused(change, message, tissues):
    manifest = manifest_of()
    change(manifest)
    with pytest.raises(ValueError, match=message):
        validate_placements(declaring(), manifest, tissues, None)


def on_side(hemisphere, x):
    return {1: ("aseg:1", hemisphere, x)}


@pytest.mark.parametrize("partner_of", [None, lambda label: 2], ids=["unpaired", "partner absent"])
def test_a_structure_with_no_partner_to_compare_is_held_to_its_side_of_the_midline(partner_of):
    volume = np.ones((2, 2, 2), int)
    for hemisphere, x in (("left", -3.0), ("right", 3.0)):
        validate.validate_sides(on_side(hemisphere, x), volume, np.eye(4), partner_of)
        with pytest.raises(ValueError, match=f"{hemisphere.title()} structure on wrong side: aseg:1"):
            validate.validate_sides(on_side(hemisphere, -x), volume, np.eye(4), partner_of)


# What a region is and measures ----------------------------------------------------------------------

def test_the_published_metadata_is_accepted():
    validate.validate_manifest(declaring(), manifest_of(), None)


@pytest.mark.parametrize(("change", "message"), [
    (exchange("source_name", FRONTOMARGINAL, OCCIPITAL), f"Manifest metadata mismatch: {FRONTOMARGINAL} source_name"),
    (exchange("surface_area_mm2", FRONTOMARGINAL, OCCIPITAL), f"Manifest surface area mismatch: {FRONTOMARGINAL}"),
    (exchange("segmentation_volume_mm3", *THALAMI), f"Manifest segmentation volume mismatch: {THALAMI[0]}"),
    (exchange("voxel_count", *THALAMI), f"Manifest metadata mismatch: {THALAMI[0]} voxel_count"),
    (lambda manifest: manifest["regions"].remove(region(manifest, THALAMI[0])), "missing or unexpected region IDs"),
], ids=["names", "areas", "volumes", "voxel counts", "missing region"])
def test_a_region_s_altered_metadata_is_refused(change, message):
    manifest = manifest_of()
    change(manifest)
    with pytest.raises(ValueError, match=message):
        validate.validate_manifest(declaring(), manifest, None)


@pytest.mark.parametrize("field", ["source_name", "region_id"])
def test_a_shape_that_names_another_region_is_refused(field, monkeypatch):
    def exchanged(path):
        meshes = MESHES(path)
        if FRONTOMARGINAL in meshes:
            a, b = meshes[FRONTOMARGINAL].metadata, meshes[OCCIPITAL].metadata
            a[field], b[field] = b[field], a[field]
        return meshes

    MESHES = validate.read_meshes
    monkeypatch.setattr(validate, "read_meshes", exchanged)
    with pytest.raises(ValueError, match=f"GLB metadata mismatch: {FRONTOMARGINAL} {field}"):
        validate.validate_manifest(declaring(), manifest_of(), None)


def cut_only(change=lambda regions: None):
    regions = {region["id"]: copy.deepcopy(region) for region in MANIFEST["regions"]
               if region["atlas"] == "nextbrain" and region["kind"] == "tissue-region"}
    change(regions)
    return regions


CORTEX = "nextbrain:left:2005", "nextbrain:left:2017"


@pytest.mark.parametrize(("field", "message"), [
    ("voxel_count", "Cut-only region voxel count disagrees: "),
    ("networks", "Cut-only region network composition disagrees: "),
    *((field, f"Cut-only region metadata disagrees: {CORTEX[0]} {field}")
      for field in ("label", "source_name", "source_published_name")),
    ("segmentation_volume_mm3", f"Cut-only region volume disagrees: {CORTEX[0]}"),
])
def test_exchanged_values_of_two_regions_drawn_only_on_cuts_are_refused(field, message, nextbrain_source, monkeypatch):
    # Recomputing the shares takes seconds; the published ones stand in for them.
    shares = {region_id: region["networks"] for region_id, region in cut_only().items() if "networks" in region}
    monkeypatch.setattr(nextbrain, "cortical_network_compositions", lambda *_: shares)
    validate.validate_nextbrain_regions(CONFIG, cut_only(), nextbrain_source)

    def change(regions):
        a, b = (regions[region_id] for region_id in CORTEX)
        a[field], b[field] = b[field], a[field]

    with pytest.raises(ValueError, match=message):
        validate.validate_nextbrain_regions(CONFIG, cut_only(change), nextbrain_source)


def test_a_region_drawn_only_on_cuts_on_the_other_side_is_refused(nextbrain_source, monkeypatch):
    monkeypatch.setattr(nextbrain, "cortical_network_compositions", lambda *_: {})
    regions = cut_only(lambda regions: regions[CORTEX[0]].update(hemisphere="right"))
    with pytest.raises(ValueError, match=f"Cut-only region metadata disagrees: {CORTEX[0]} hemisphere"):
        validate.validate_nextbrain_regions(CONFIG, {CORTEX[0]: regions[CORTEX[0]]}, nextbrain_source)


def test_a_source_checksum_the_build_did_not_read_is_refused():
    provenance = validate.verify_sources(CONFIG)
    validate.validate_provenance(MANIFEST, provenance)
    altered = copy.deepcopy(MANIFEST)
    altered["provenance"]["sources"][0]["sha256"] = "0" * 64
    with pytest.raises(ValueError, match="provenance differs from data/sources.json"):
        validate.validate_provenance(altered, provenance)


def test_terms_moved_to_the_next_region_are_refused(tmp_path):
    published = read(neurosynth_terms.FILENAME)
    published["regions"] = published["regions"][1:] + published["regions"][:1]
    (tmp_path / neurosynth_terms.FILENAME).write_text(json.dumps(published), encoding="utf-8")
    with pytest.raises(ValueError, match="Neurosynth term assignments changed"):
        neurosynth_terms.validate({**CONFIG, "output_directory": tmp_path}, MANIFEST)


# The cortex as drawn --------------------------------------------------------------------------------

@pytest.fixture(scope="module")
def cortex():
    return validate.read_meshes(PUBLISHED / "cortex-destrieux.glb")


@pytest.fixture(scope="module")
def openness():
    """No openness at all: no case here measures it, and casting the rays is slow."""
    surfaces = CONFIG["source_directory"] / "surf"
    return {prefix: np.zeros(len(read_geometry(surfaces / f"{prefix}.pial")[0])) for prefix in ("lh", "rh")}


def attribute(name, change):
    def alter(mesh):
        mesh.vertex_attributes[name] = change(mesh.vertex_attributes[name])
    return alter


def grown(mesh):
    mesh.vertices = mesh.vertices * 1.001


def reversed_faces(mesh):
    mesh.faces = mesh.faces[:, ::-1]


@pytest.mark.parametrize(("layers", "alter", "message"), [
    (("networks",), attribute("_NETWORK", lambda values: (values + 1) % 8), "Network field changed"),
    (("arterial_territories",), attribute("_TERRITORY", lambda values: values + 1), "Territory field changed"),
    ((), grown, "Exported surface area changed"),
    ((), reversed_faces, "Triangle topology changed"),
    ((), lambda mesh: mesh.metadata.update(source_label_id=2), "Source label metadata changed"),
], ids=["networks", "territories", "area", "faces", "label"])
def test_a_cortical_region_drawn_unlike_its_source_is_refused(layers, alter, message, cortex, openness, monkeypatch):
    altered = cortex[FRONTOMARGINAL].copy()
    alter(altered)
    monkeypatch.setattr(validate, "read_meshes", lambda path: {**cortex, FRONTOMARGINAL: altered})
    with pytest.raises(ValueError, match=f"{message}: {FRONTOMARGINAL}"):
        validate.validate_atlas(declaring(*layers), DESTRIEUX, manifest_of()["regions"], openness)


@pytest.mark.parametrize(("layer", "field", "message"), [
    ("networks", "networks", "Network composition changed"),
    ("arterial_territories", "territories", "Territory composition changed"),
])
def test_exchanged_shares_of_two_cortical_regions_are_refused(layer, field, message, cortex, openness, monkeypatch):
    monkeypatch.setattr(validate, "read_meshes", lambda path: cortex)
    manifest = manifest_of()
    exchange(field, FRONTOMARGINAL, OCCIPITAL)(manifest)
    with pytest.raises(ValueError, match=f"{message}: {FRONTOMARGINAL}"):
        validate.validate_atlas(declaring(layer), DESTRIEUX, manifest["regions"], openness)


def test_a_label_point_off_its_region_or_down_in_a_sulcus_is_refused():
    pial = np.array([[0.0, 0, 0], [1, 0, 0]])
    openness = np.array([0.9, 0.2])

    def check(point):
        validate.check_label_point({"id": "a", "label_point_ras_mm": point}, pial, openness, 0.001)

    check([0.0, 0, 0])
    with pytest.raises(ValueError, match="not a pial vertex of a"):
        check([2.0, 0, 0])
    with pytest.raises(ValueError, match="less open than its most open vertex"):
        check([1.0, 0, 0])


# The volumes a cut reads ----------------------------------------------------------------------------

def segmentation(directory, change):
    """The published aseg grid with `change` applied to its voxels, and the record of that file."""
    record = read("volumes.json")["segmentation"]
    voxels = np.frombuffer(gzip.decompress((PUBLISHED / record["file"]).read_bytes()), record["dtype"]).copy()
    change(voxels)
    packed = gzip.compress(voxels.tobytes(), 1)
    (directory / record["file"]).write_bytes(packed)
    return {**record, "sha256": hashlib.sha256(packed).hexdigest(),
            "decoded_sha256": hashlib.sha256(voxels.tobytes()).hexdigest()}


def test_one_relabelled_voxel_is_refused(tmp_path):
    config = {**CONFIG, "output_directory": tmp_path}
    validate_volumes.validate_record(config, segmentation(tmp_path, lambda voxels: None), "aseg")

    def relabel(voxels):
        voxels[np.flatnonzero(voxels == 10)[0]] = 49

    with pytest.raises(ValueError, match="Source voxel mismatch: aseg"):
        validate_volumes.validate_record(config, segmentation(tmp_path, relabel), "aseg")


def moved(affine):
    affine = copy.deepcopy(affine)
    affine[0][3] += 1
    return affine


@pytest.mark.parametrize(("field", "change", "message"), [
    ("sha256", lambda value: "0" * 64, "Compressed volume checksum mismatch: aseg"),
    ("decoded_sha256", lambda value: "0" * 64, "Decoded volume checksum mismatch: aseg"),
    ("voxel_to_surface_ras_mm", moved, "Crop affine does not place the box: aseg"),
    ("source_shape", lambda value: [128, 128, 128], "Crop records the wrong source shape: aseg"),
    ("voxel_spacing_mm", lambda value: [2.0, 1.0, 1.0], "Source voxel spacing mismatch: aseg"),
])
def test_a_volume_record_that_does_not_describe_its_file_is_refused(field, change, message):
    record = read("volumes.json")["segmentation"]
    record[field] = change(record[field])
    with pytest.raises(ValueError, match=message):
        validate_volumes.validate_record(CONFIG, record, "aseg")


def test_two_exchanged_cut_labels_are_refused(tissues):
    altered = copy.deepcopy(tissues)
    rows = {row["region_id"]: row for row in altered["atlases"]["destrieux"]["labels"]}
    first, second = rows[FRONTOMARGINAL], rows[OCCIPITAL]
    first["region_id"], second["region_id"] = OCCIPITAL, FRONTOMARGINAL
    with pytest.raises(ValueError, match="Destrieux cut labels differ from the source label table"):
        validate_volumes.validate_tissue_volumes(declaring(), MANIFEST, altered)


def test_a_cut_code_past_its_label_table_is_refused(tissues):
    record = dict(tissues["atlases"]["destrieux"])
    record["labels"] = record["labels"][:-1]
    image = nib.load(CONFIG["source_directory"] / "mri/aparc.a2009s+aseg.mgz")
    with pytest.raises(ValueError, match="destrieux holds a code its label table does not"):
        validate_volumes.published_codes(CONFIG, record, image, "destrieux")
