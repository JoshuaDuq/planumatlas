import copy
import json
import shutil

import nibabel as nib
import numpy as np
import pytest
import yaml

from brain_model.layers import language_network
from brain_model.sources import read_config

CONFIG = read_config("cdmd")
DEFINITION = language_network.read_definition()
PUBLISHED = CONFIG["output_directory"] / "manifest.json"


def built():
    return PUBLISHED.exists() and language_network.LAYER in json.loads(PUBLISHED.read_text(encoding="utf-8"))


def write_map(tmp_path, values):
    path = tmp_path / "lh.LanA_n804.nii.gz"
    nib.Nifti1Image(np.asarray(values, np.float32).reshape(-1, 1, 1), np.eye(4)).to_filename(path)
    return path


def valid_map():
    values = np.zeros(language_network.FSAVERAGE_VERTICES)
    values[:3] = [724 / 804, 400 / 804, 1 / 804]
    return values


def test_a_map_reaching_the_published_maximum_in_shares_of_the_group_is_read(tmp_path, monkeypatch):
    monkeypatch.setattr(language_network, "fsaverage_path", lambda prefix: write_map(tmp_path, valid_map()))
    assert language_network.read_map(DEFINITION, "lh")[:3] == pytest.approx([724 / 804, 400 / 804, 1 / 804])


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda v: v[:-1], "a finite value per fsaverage vertex"),
        (lambda v: np.where(np.arange(v.size) == 5, np.nan, v), "a finite value per fsaverage vertex"),
        (lambda v: np.where(np.arange(v.size) == 5, -1 / 804, v), "outside 0-1"),
        # Half a person.
        (lambda v: np.where(np.arange(v.size) == 5, 0.5 / 804, v), "not a share of 804 people"),
        (lambda v: np.where(np.arange(v.size) == 0, 700 / 804, v), "maximum is not the published one"),
    ],
)
def test_a_map_that_is_not_the_published_overlap_is_refused(tmp_path, monkeypatch, change, message):
    monkeypatch.setattr(language_network, "fsaverage_path", lambda prefix: write_map(tmp_path, change(valid_map())))
    with pytest.raises(ValueError, match=message):
        language_network.read_map(DEFINITION, "lh")


def test_a_vertex_the_parcels_add_takes_the_mean_of_the_cortex_vertices_it_is_made_from():
    # One triangle whose corners lie in two parcels: three corners, three edge midpoints (0-1, 0-2, 1-2)
    # and a centre. Corner 2 is off the cortex: its value never reaches a byte.
    faces = np.array([[0, 1, 2]])
    labels = np.array([1, 2, 2])
    codes = language_network.partition_codes(
        faces, labels, np.array([0.6, 0.2, 0.9]), np.array([True, True, False])
    )
    assert codes.dtype == np.uint8
    assert codes.tolist() == [153, 51, 0, 102, 153, 51, 102]


def test_a_brain_whose_white_and_pial_surfaces_differ_in_their_triangles_is_refused(tmp_path):
    (tmp_path / "surf").mkdir()
    vertices = np.eye(3, dtype=np.float32)
    nib.freesurfer.write_geometry(tmp_path / "surf" / "lh.white", vertices, np.array([[0, 1, 2]]))
    nib.freesurfer.write_geometry(tmp_path / "surf" / "lh.pial", vertices, np.array([[0, 2, 1]]))
    with pytest.raises(ValueError, match="differ in their triangles"):
        language_network.read_surface(tmp_path, "lh")


def test_each_cortex_voxel_in_the_ribbon_takes_its_nearest_pial_or_white_vertexs_byte(tmp_path):
    # Four voxels along x: left cortex in the ribbon twice, left cortex off the ribbon, white matter in it.
    (tmp_path / "mri").mkdir()
    (tmp_path / "surf").mkdir()
    labels = nib.MGHImage(np.array([11101, 11102, 11103, 2], np.int32).reshape(4, 1, 1), np.eye(4))
    labels.to_filename(tmp_path / "mri/aparc.a2009s+aseg.mgz")
    nib.MGHImage(np.array([3, 3, 0, 3], np.int32).reshape(4, 1, 1), np.eye(4)).to_filename(
        tmp_path / "mri/ribbon.mgz"
    )
    at = nib.affines.apply_affine(labels.header.get_vox2ras_tkr(), [[0, 0, 0], [1, 0, 0]])
    far = np.array([50.0, 50, 50])
    # The first voxel lies on pial vertex 0; the second is nearer white vertex 1 than pial vertex 2.
    pial = np.array([at[0], far, at[1] + [0, 0, 0.4]])
    white = np.array([far, at[1] + [0, 0, 0.2], far + 1])
    faces = np.array([[0, 1, 2]])
    for prefix in ("lh", "rh"):
        nib.freesurfer.write_geometry(tmp_path / "surf" / f"{prefix}.pial", pial if prefix == "lh" else pial + 99, faces)
        nib.freesurfer.write_geometry(tmp_path / "surf" / f"{prefix}.white", white if prefix == "lh" else white + 99, faces)
    read = {"lh": (None, {"p": np.array([0.4, 0.9, 0.2])}), "rh": (None, {"p": np.zeros(3)})}
    _, codes = language_network.ribbon_codes({"source_directory": tmp_path}, read)
    assert codes.dtype == np.uint8
    assert codes.ravel().tolist() == [102, 230, 0, 0]


@pytest.fixture(scope="module")
def cdmd_ribbon():
    read = {prefix: language_network.read_hemisphere(CONFIG, DEFINITION, prefix) for prefix, _ in language_network.HEMISPHERES}
    return language_network.ribbon_codes(CONFIG, read)


def encode_ribbon(tmp_path, image, codes, margin):
    return language_network.encode_cropped_array(
        codes, image.header.get_vox2ras_tkr(), image.header.get_zooms()[:3],
        tmp_path / language_network.VOLUME, np.dtype("|u1"), margin=margin,
    )


def test_a_published_volume_changed_at_one_voxel_is_refused(tmp_path, cdmd_ribbon):
    image, codes = cdmd_ribbon
    changed = codes.copy()
    changed[tuple(np.argwhere(codes)[0])] += 1
    record = encode_ribbon(tmp_path, image, changed, margin=1)
    with pytest.raises(ValueError, match="volume differs from the pinned files"):
        language_network.check_volume({"output_directory": tmp_path}, record, image, codes)


def test_a_published_volume_cropped_to_the_cortex_alone_is_refused(tmp_path, cdmd_ribbon):
    image, codes = cdmd_ribbon
    record = encode_ribbon(tmp_path, image, codes, margin=0)
    with pytest.raises(ValueError, match="keeps no margin about the cortex"):
        language_network.check_volume({"output_directory": tmp_path}, record, image, codes)


def surface(parcels):
    """A surface of two vertices per parcel, each parcel's (name, value, area in mm²)."""
    return {
        "label": np.repeat([name for name, _, _ in parcels], 2),
        "p": np.repeat([value for _, value, _ in parcels], 2),
        "area": np.repeat([area / 2 for _, _, area in parcels], 2),
        "cortex": np.ones(2 * len(parcels), bool),
    }


LEFT = [("S_temporal_sup", 0.8, 200), ("G_front_inf-Triangul", 0.5, 200), ("G_precentral", 0.2, 200),
        ("G_occipital_middle", 0.05, 200)]
RIGHT = [("S_temporal_sup", 0.6, 200), ("G_front_inf-Triangul", 0.2, 200), ("G_precentral", 0.1, 200),
         ("G_occipital_middle", 0.05, 200)]


def carried(left=LEFT, right=RIGHT):
    return {"lh": (surface(LEFT), surface(left)), "rh": (surface(RIGHT), surface(right))}


def test_a_brain_carrying_fsaverages_values_passes_with_its_left_share():
    share, validation, failed = language_network.check(DEFINITION, carried())
    assert failed == []
    assert share == pytest.approx(1.55 / 2.5)
    assert validation["core_parcel"] == {"left": "S_temporal_sup", "right": "S_temporal_sup"}


@pytest.mark.parametrize(
    ("left", "criteria"),
    [
        # Twice the left values: the profile and the core hold, the left share moves.
        ([(name, 2 * value, area) for name, value, area in LEFT], ["left share"]),
        # The two top parcels swapped: the same mass, another core and profile.
        ([LEFT[1][:1] + LEFT[0][1:], LEFT[0][:1] + LEFT[1][1:], *LEFT[2:]],
         ["left core parcel", "left parcel profile"]),
        # No inferior frontal parcel among the left's top ten.
        ([LEFT[0], ("G_front_middle", 0.5, 200), *LEFT[2:]], ["inferior_frontal landmark"]),
    ],
)
def test_each_criterion_refuses_a_brain_that_fails_it(left, criteria):
    assert language_network.check(DEFINITION, carried(left=left))[2] == criteria


def test_a_brain_that_fails_the_gate_publishes_nothing(monkeypatch):
    strict = copy.deepcopy(DEFINITION)
    strict["gate"]["minimum_profile_r"] = 0.999
    monkeypatch.setattr(language_network, "read_definition", lambda: strict)
    with pytest.raises(ValueError, match="fails the gate: left parcel profile, right parcel profile"):
        language_network.measure(CONFIG, [])


def write_definition(tmp_path, change):
    document = yaml.safe_load(language_network.DEFINITION.read_text(encoding="utf-8"))
    change(document)
    path = tmp_path / "language-network.yaml"
    path.write_text(yaml.safe_dump(document))
    return path


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda d: d.pop("dataset"), "a dataset"),
        (lambda d: d["maps"].pop("rh"), "each hemisphere's map"),
        (lambda d: d["maps"]["lh"].update(sha256="0" * 63), "each hemisphere's map"),
        (lambda d: d["archive"].update(sha256="x"), "archive"),
        (lambda d: d.update(people=0), "number of people"),
        (lambda d: d.update(display=[0.9, 0.1]), "display range"),
        (lambda d: d["gate"].update(minimum_profile_r=1.5), "correlation"),
        (lambda d: d["gate"]["landmarks"].update(inferior_frontal=[]), "landmark group"),
        (lambda d: d["citations"][0].pop("pmid"), "citation"),
    ],
)
def test_a_definition_missing_what_the_layer_reads_is_refused(tmp_path, change, message):
    with pytest.raises(ValueError, match=message):
        language_network.read_definition(write_definition(tmp_path, change))


@pytest.mark.skipif(not built(), reason="the CDMD language network is not built")
def test_the_published_cdmd_language_network_is_the_gated_one_on_the_cortex_files_vertices():
    manifest = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    validation = language_network.validate(CONFIG, manifest)
    # The gate's run (data/cache/lana/gate-2026-12-04/result.json), CDMD.
    assert manifest[language_network.LAYER]["left_share"] == 0.619
    assert validation["core_parcel"] == {"left": "S_temporal_sup", "right": "S_temporal_sup"}
    assert validation["profile_r"] == {"left": 0.979, "right": 0.969}


@pytest.mark.skipif(not built(), reason="the CDMD language network is not built")
def test_a_published_field_changed_at_one_vertex_is_refused(tmp_path):
    manifest = json.loads(PUBLISHED.read_text(encoding="utf-8"))
    for atlas_id in manifest[language_network.LAYER]["files"]:
        name = language_network.field_file(atlas_id)
        shutil.copyfile(CONFIG["output_directory"] / name, tmp_path / name)
    path = tmp_path / language_network.field_file("destrieux")
    codes = bytearray(path.read_bytes())
    codes[int(np.flatnonzero(np.frombuffer(bytes(codes), np.uint8))[0])] = 0
    path.write_bytes(bytes(codes))
    with pytest.raises(ValueError, match="destrieux language network differs"):
        language_network.validate({**CONFIG, "output_directory": tmp_path}, manifest)
