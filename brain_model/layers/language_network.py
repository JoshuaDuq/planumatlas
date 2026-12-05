"""Language network: LanA (Lipkin et al. 2022), the share of 804 people whose language network includes
each cortex vertex, carried onto this brain.

scripts/fetch_language_network.py unpacks the pinned fsaverage maps into data/fsaverage/surf. Each cortex
vertex of this brain takes its nearest registered fsaverage vertex's value. The values are published a
byte per vertex on each atlas's cortex, as cortical thickness is, and a byte per voxel of the grey ribbon for
the linked MRI, as the projected cut atlases are.
"""

import re

import nibabel as nib
import numpy as np
import yaml
from nibabel.freesurfer import read_annot, read_geometry, read_label
from scipy.spatial import cKDTree

from ..labels.tissue_labels import ribbon_vertices
from ..labels.volumes import encode_cropped_array
from ..sources import ROOT, declares
from ..surfaces.geometry import partition_surface, partition_vertex_field
from ..validate_volumes import decode_record, on_source_grid
from .cortical_thickness import check_order
from .retinotopy import vertex_areas

LAYER = "language_network"
DEFINITION = ROOT / "config/language-network.yaml"
FSAVERAGE = ROOT / "data/fsaverage"
HEMISPHERES = (("lh", "left"), ("rh", "right"))
FSAVERAGE_VERTICES = 163842
LEVELS = 255
# The record gives each hemisphere's share of cortex area at or above these values.
SHARE_FLOORS = (0.1, 0.25, 0.5)
# The parcels the landmark criterion ranks.
TOP_PARCELS = 10
SHA256 = re.compile(r"[0-9a-f]{64}")


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text())
    for field in ("label", "source", "dataset", "license"):
        if not definition.get(field):
            raise ValueError(f"The language network needs a {field}")
    maps = definition["maps"]
    if set(maps) != {prefix for prefix, _ in HEMISPHERES} or not all(
        SHA256.fullmatch(entry["sha256"]) for entry in maps.values()
    ):
        raise ValueError("The language network needs each hemisphere's map and its sha256")
    if not SHA256.fullmatch(definition["archive"]["sha256"]):
        raise ValueError("The language network's archive needs its sha256")
    if not isinstance(definition["people"], int) or definition["people"] < 1:
        raise ValueError("The language network needs the number of people it overlays")
    low, high = definition["display"]
    if not 0 < low < high <= 1:
        raise ValueError("The display range lies within (0, 1], its floor first")
    gate = definition["gate"]
    if not gate["left_share_tolerance"] > 0 or not 0 < gate["minimum_profile_r"] <= 1:
        raise ValueError("The gate needs a positive tolerance and a correlation in (0, 1]")
    if len(gate["landmarks"]) < 1 or not all(gate["landmarks"].values()):
        raise ValueError("Each landmark group names its Destrieux parcels")
    citations = definition["citations"]
    if not citations or not all(
        entry.get("citation") and str(entry.get("doi")).startswith("https://doi.org/")
        and isinstance(entry.get("pmid"), int)
        for entry in citations
    ):
        raise ValueError("Each citation needs its reference, DOI URL and PMID")
    return definition


def is_declared(config):
    return declares(config, LAYER)


def fsaverage_path(prefix):
    return FSAVERAGE / "surf" / f"{prefix}.LanA_n804.nii.gz"


def cortex_path(config, prefix):
    return config["source_directory"] / "label" / f"{prefix}.cortex.label"


def inputs(config):
    return [
        DEFINITION,
        *(fsaverage_path(prefix) for prefix, _ in HEMISPHERES),
        *(cortex_path(config, prefix) for prefix, _ in HEMISPHERES),
    ]


def field_file(atlas_id):
    return f"language-{atlas_id}.field"


VOLUME = "language-network.volume"


def unit(vertices):
    return vertices / np.linalg.norm(vertices, axis=1, keepdims=True)


def read_map(definition, prefix):
    """The hemisphere's LanA values, checked to be shares of the group that reach the published maximum."""
    values = np.asarray(nib.load(fsaverage_path(prefix)).dataobj, np.float64).ravel()
    if values.shape != (FSAVERAGE_VERTICES,) or not np.isfinite(values).all():
        raise ValueError(f"{prefix}: the map is not a finite value per fsaverage vertex")
    if values.min() < 0 or values.max() > 1:
        raise ValueError(f"{prefix}: the map lies outside 0-1")
    people = definition["people"]
    if np.abs(people * values - np.rint(people * values)).max() > 0.01:
        raise ValueError(f"{prefix}: the map is not a share of {people} people")
    if abs(values.max() - definition["published_maximum"][prefix]) > 0.005:
        raise ValueError(f"{prefix}: the map's maximum is not the published one")
    return values


def read_surface(directory, prefix, cortex=None):
    """A surface's mid-thickness vertex areas, Destrieux names and cortex; fsaverage's cortex is the
    vertices Destrieux labels, which leaves out its medial wall."""
    white, faces = read_geometry(directory / "surf" / f"{prefix}.white")
    pial, pial_faces = read_geometry(directory / "surf" / f"{prefix}.pial")
    if not np.array_equal(faces, pial_faces):
        raise ValueError(f"{prefix}: the white and pial surfaces differ in their triangles")
    labels, _, names = read_annot(directory / "label" / f"{prefix}.aparc.a2009s.annot")
    names = np.array([name.decode() for name in names])
    if cortex is None:
        cortex = labels >= 0
    return {
        "area": vertex_areas((white + pial) / 2, faces),
        "label": np.where(labels >= 0, names[labels], "unknown"),
        "cortex": cortex,
        "sphere": unit(read_geometry(directory / "surf" / f"{prefix}.sphere.reg")[0]),
    }


def read_hemisphere(config, definition, prefix):
    """fsaverage's and this brain's surfaces, each with the map on its cortex: this brain's vertices take
    their nearest registered fsaverage vertex's value."""
    values = read_map(definition, prefix)
    template = read_surface(FSAVERAGE, prefix)
    template["p"] = np.where(template["cortex"], values, 0.0)
    source = config["source_directory"]
    cortex = np.zeros(len(read_geometry(source / "surf" / f"{prefix}.white")[0]), bool)
    cortex[read_label(cortex_path(config, prefix))] = True
    brain = read_surface(source, prefix, cortex)
    _, nearest = cKDTree(template["sphere"]).query(brain["sphere"])
    brain["p"] = np.where(cortex, values[nearest], 0.0)
    return template, brain


def mass(surface):
    return float((surface["p"] * surface["area"])[surface["cortex"]].sum())


def core_parcel(surface):
    """The Destrieux parcel holding the most area of the core, the cortex at 0.9 of the maximum or above."""
    cortex = surface["cortex"]
    core = cortex & (surface["p"] >= 0.9 * surface["p"][cortex].max())
    names, index = np.unique(surface["label"][core], return_inverse=True)
    return str(names[np.argmax(np.bincount(index, weights=surface["area"][core]))])


def parcel_means(surface):
    """Each Destrieux parcel's area-weighted mean over its cortex, and that area in mm²."""
    cortex = surface["cortex"] & (surface["label"] != "unknown")
    means = {}
    for name in np.unique(surface["label"][cortex]):
        inside = cortex & (surface["label"] == name)
        area = surface["area"][inside]
        means[str(name)] = (float((surface["p"][inside] * area).sum() / area.sum()), float(area.sum()))
    return means


def profile_r(template, brain, minimum_area):
    """Pearson r of the parcel means on fsaverage and this brain, over parcels of at least the area on both."""
    first, second = parcel_means(template), parcel_means(brain)
    shared = sorted(
        name for name in first.keys() & second.keys()
        if first[name][1] >= minimum_area and second[name][1] >= minimum_area
    )
    return float(np.corrcoef([first[n][0] for n in shared], [second[n][0] for n in shared])[0, 1])


def top_parcels(surface):
    means = parcel_means(surface)
    return sorted(means, key=lambda name: -means[name][0])[:TOP_PARCELS]


def describe(surface):
    cortex = surface["cortex"]
    area = surface["area"][cortex]
    values = surface["p"][cortex]
    return {
        "share_at_least": {
            f"{floor:g}": round(float(area[values >= floor].sum() / area.sum()), 3) for floor in SHARE_FLOORS
        },
        "maximum": round(float(values.max()), 3),
    }


def check(definition, read):
    """The gate's quantities on this brain against fsaverage's, and the criteria they fail."""
    gate = definition["gate"]
    template_share = mass(read["lh"][0]) / (mass(read["lh"][0]) + mass(read["rh"][0]))
    share = mass(read["lh"][1]) / (mass(read["lh"][1]) + mass(read["rh"][1]))
    validation = {
        "fsaverage_left_share": round(template_share, 3),
        "core_parcel": {},
        "profile_r": {},
    }
    failed = []
    if abs(share - template_share) > gate["left_share_tolerance"]:
        failed.append("left share")
    for prefix, side in HEMISPHERES:
        template, brain = read[prefix]
        core = core_parcel(brain)
        validation["core_parcel"][side] = core
        if core != core_parcel(template):
            failed.append(f"{side} core parcel")
        r = profile_r(template, brain, gate["minimum_parcel_mm2"])
        validation["profile_r"][side] = round(r, 3)
        if r < gate["minimum_profile_r"]:
            failed.append(f"{side} parcel profile")
    top = top_parcels(read["lh"][1])
    validation["left_top_parcels"] = top
    for group, parcels in gate["landmarks"].items():
        if not set(parcels) & set(top):
            failed.append(f"{group} landmark")
    return share, validation, failed


def to_bytes(values):
    return np.clip(np.rint(values * LEVELS), 0, LEVELS).astype(np.uint8)


def partition_codes(faces, labels, values, cortex):
    """Each partition vertex's byte, round(255 p): a vertex the parcel boundaries add takes the mean of the
    cortex vertices it is made from, and one made from none is 0."""
    total = partition_vertex_field(faces, labels, np.where(cortex, values, 0.0))
    weight = partition_vertex_field(faces, labels, cortex.astype(np.float64))
    means = np.zeros_like(total)
    np.divide(total, weight, out=means, where=weight > 0)
    return to_bytes(means)


def ribbon_codes(config, read):
    """The bytes on the native grid: each cortex voxel in the grey ribbon takes its nearest pial or white
    vertex's, as the projected cut atlases take their labels; every other voxel is 0."""
    image = nib.load(config["source_directory"] / "mri/aparc.a2009s+aseg.mgz")
    codes = np.zeros(image.shape, np.uint8)
    for prefix, _, _, coordinates, nearest in ribbon_vertices(config, image):
        codes[tuple(coordinates.T)] = to_bytes(read[prefix][1]["p"][nearest])
    return image, codes


def published_fields(config, regions, read):
    """Each atlas's bytes on its published cortex vertices, in the published regions' order."""
    source = config["source_directory"]
    fields = {}
    for atlas in config["atlases"]:
        by_region = {}
        for prefix, hemisphere in HEMISPHERES:
            brain = read[prefix][1]
            vertices, faces = read_geometry(source / "surf" / f"{prefix}.pial")
            labels, _, _ = read_annot(source / "label" / f"{prefix}.{atlas['annotation']}.annot")
            partition = partition_surface(vertices, faces, labels)
            codes = partition_codes(faces, labels, brain["p"], brain["cortex"])
            for label in np.unique(labels):
                by_region[f"{atlas['id']}:{hemisphere}:{label}"] = codes[
                    np.unique(partition.faces[partition.labels == label])
                ]
        published = [region for region in regions if region["id"] in by_region]
        if {region["id"] for region in published} != set(by_region):
            raise ValueError(f"{atlas['id']}: the published regions are not the cortex's parcels")
        for region in published:
            if region["vertex_count"] != len(by_region[region["id"]]):
                raise ValueError(f"{region['id']}: its mesh has another vertex count")
        fields[atlas["id"]] = np.concatenate([by_region[region["id"]] for region in published])
    return fields


def method(definition):
    return (
        f"LanA gives each fsaverage vertex the share of {definition['people']} people whose top 10% of "
        "sentences > control vertices, pooled across both hemispheres, include it. Each cortex vertex of this "
        "brain takes the value of its nearest fsaverage vertex on the registered spheres; the medial wall is 0. "
        "A vertex the parcel boundaries add takes the mean of the cortex vertices it is made from. On the linked "
        "MRI each cortex voxel in the grey ribbon takes the value of its nearest pial or white vertex. Areas are "
        "on the mid-thickness surface, and the left share is the left hemisphere's part of the value summed over "
        "cortex area"
    )


def metadata(definition, fields, hemispheres, share, validation):
    return {
        "label": definition["label"],
        "source": definition["source"],
        "dataset": definition["dataset"],
        "citations": [entry["doi"] for entry in definition["citations"]],
        "license": definition["license"],
        "people": definition["people"],
        "files": {
            atlas_id: {"file": field_file(atlas_id), "vertex_count": len(codes)}
            for atlas_id, codes in fields.items()
        },
        "levels": LEVELS,
        "display": definition["display"],
        "hemispheres": hemispheres,
        "left_share": round(share, 3),
        "validation": validation,
        "method": method(definition),
    }


def measure(config, regions):
    """Each atlas's published bytes, the ribbon's and the manifest record; a failed gate criterion stops it."""
    definition = read_definition()
    read = {prefix: read_hemisphere(config, definition, prefix) for prefix, _ in HEMISPHERES}
    share, validation, failed = check(definition, read)
    if failed:
        raise ValueError(f"The language network fails the gate: {', '.join(failed)}")
    hemispheres = {side: describe(read[prefix][1]) for prefix, side in HEMISPHERES}
    fields = published_fields(config, regions, read)
    return fields, ribbon_codes(config, read), metadata(definition, fields, hemispheres, share, validation)


def export(config, regions):
    fields, (image, codes), record = measure(config, regions)
    for atlas_id, field in fields.items():
        (config["output_directory"] / field_file(atlas_id)).write_bytes(field.tobytes())
    # A voxel of zeros about the cortex, so the planes read its edge as they read the cortex inside.
    record["volume"] = encode_cropped_array(
        codes, image.header.get_vox2ras_tkr(), image.header.get_zooms()[:3],
        config["output_directory"] / VOLUME, np.dtype("|u1"), margin=1,
    )
    return record


def check_volume(config, record, image, codes):
    """The published volume decodes to the ribbon's bytes, with a voxel of zeros about them."""
    published = decode_record(config, record, VOLUME)
    if any(np.take(published, [0, -1], axis).any() for axis in range(3)):
        raise ValueError("The published language-network volume keeps no margin about the cortex")
    restored, _ = on_source_grid(record, published, image, VOLUME)
    if not np.array_equal(restored, codes):
        raise ValueError("The published language-network volume differs from the pinned files")


def validate(config, manifest):
    """The published files and record are what the pinned files give now, on the cortex files' vertices and
    on the native grid."""
    fields, (image, codes), record = measure(config, manifest["regions"])
    published = manifest[LAYER]
    if {key: value for key, value in published.items() if key != "volume"} != record:
        raise ValueError("Manifest language-network metadata mismatch")
    for atlas_id, field in fields.items():
        if (config["output_directory"] / field_file(atlas_id)).read_bytes() != field.tobytes():
            raise ValueError(f"The published {atlas_id} language network differs from the pinned files")
    check_order(config, fields, manifest["regions"])
    check_volume(config, published["volume"], image, codes)
    return published["validation"]


def limitations():
    people = read_definition()["people"]
    return [
        (
            f"The language network is a group overlap, the LanA atlas of {people} people carried onto this brain "
            "through registered spheres, not this brain's own language network. Each person contributed the 10% "
            "of vertices that responded most to sentences over non-words or degraded speech, so the map shows "
            "high-level language comprehension and production, not speech perception or articulation. Its "
            "authors advise an individual localiser wherever one can be run."
        ),
    ]
