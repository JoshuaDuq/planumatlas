"""Yeo's 17 resting-state networks, carried per vertex in a file of their own.

Schaefer 2018 publishes its 400 parcels in two orders, which assign the same parcels to Yeo et al.'s
(2011) 7-network and 17-network solutions. The cortex meshes carry the seven (`networks`, `_NETWORK`).
This layer gives each vertex the 17-network of the parcel it already carries, through the pairing of
the two orders on fsaverage, so nothing is registered again. The networks are published as cortical
thickness is, so the cortex program gains no vertex attribute: a byte per vertex of each atlas's
cortex file, and each region's counts in a file beside them.

The 17 are a second clustering of the same data, not a subdivision of the seven (`pairing`).
"""

import json

import numpy as np
from nibabel.freesurfer import read_annot, read_geometry

from ..labels import nextbrain
from ..sources import declares
from ..surfaces.geometry import partition_surface, partition_vertex_labels
from . import networks
from .cortical_thickness import check_order

LAYER = "networks_17"
ATLAS_ID = "yeo17"
LABEL = "Yeo 17-network cortical organisation"
REGIONS_FILE = "networks-17.json"
HEMISPHERES = (("lh", "left"), ("rh", "right"))

# Yeo et al.'s numbering, 1 to 17, which the published byte is; 0 is no network, the medial wall.
# The keys are Schaefer's, as its parcel names carry them; CBIG's 17NetworksOrderedNames.csv names
# the numbers (Yeo2011_fcMRI_clustering/1000subjects_reference).
NETWORKS = [
    "VisCent", "VisPeri", "SomMotA", "SomMotB", "DorsAttnA", "DorsAttnB", "SalVentAttnA",
    "SalVentAttnB", "LimbicA", "LimbicB", "ContC", "ContA", "ContB", "TempPar", "DefaultC",
    "DefaultA", "DefaultB",
]

NONE = networks.NONE

# The published colours, by number (FreeSurfer's Yeo2011_17Networks_ColorLUT.txt). Schaefer jitters
# them per parcel, as it does the seven; `networks.verify_palette` holds each parcel to its network's.
COLORS = {
    "VisCent": [120, 18, 134],
    "VisPeri": [255, 0, 0],
    "SomMotA": [70, 130, 180],
    "SomMotB": [42, 204, 164],
    "DorsAttnA": [74, 155, 60],
    "DorsAttnB": [0, 118, 14],
    "SalVentAttnA": [196, 58, 250],
    "SalVentAttnB": [255, 152, 213],
    "LimbicA": [220, 248, 164],
    "LimbicB": [122, 135, 50],
    "ContC": [119, 140, 176],
    "ContA": [230, 148, 34],
    "ContB": [135, 50, 74],
    "TempPar": [12, 48, 255],
    "DefaultC": [0, 0, 130],
    "DefaultA": [255, 255, 0],
    "DefaultB": [205, 62, 78],
}

# The 7-network each of the 17 is named after; Temporal parietal is named after none.
NAMED_AFTER = {
    "VisCent": "Vis", "VisPeri": "Vis", "SomMotA": "SomMot", "SomMotB": "SomMot",
    "DorsAttnA": "DorsAttn", "DorsAttnB": "DorsAttn", "SalVentAttnA": "SalVentAttn",
    "SalVentAttnB": "SalVentAttn", "LimbicA": "Limbic", "LimbicB": "Limbic", "ContC": "Cont",
    "ContA": "Cont", "ContB": "Cont", "TempPar": None, "DefaultC": "Default",
    "DefaultA": "Default", "DefaultB": "Default",
}

# `17Networks_LH_DefaultA_PFCd_1` -> prefix, hemisphere, network, then a location some parcels lack
# (`17Networks_LH_TempPar_6`) and the parcel's number. Only the first three fields are read.
_NETWORK_FIELD = 2
_PREFIX = "17Networks"


def is_declared(config):
    return declares(config, LAYER)


def field_file(atlas_id):
    return f"networks-17-{atlas_id}.field"


def network_of(parcel_name):
    fields = parcel_name.split("_")
    if fields[0] != _PREFIX:
        return None
    if len(fields) < _NETWORK_FIELD + 2:
        raise ValueError(f"{parcel_name}: not a Schaefer 17-network parcel name")
    network = fields[_NETWORK_FIELD]
    if network not in NETWORKS:
        raise ValueError(f"{parcel_name}: unknown Yeo 17-network {network!r}")
    return network


def parcellation(config):
    """The atlas whose parcels carry the networks: Schaefer's, with the order its other names are read from."""
    atlases = [atlas for atlas in config["atlases"] if atlas["annotation"] == networks.ANNOTATION]
    if len(atlases) != 1 or "names_from" not in atlases[0]:
        raise ValueError(f"The 17 networks need {networks.ANNOTATION} and its 17-network order")
    return atlases[0]


def inputs(config):
    published = config["anatomy"].get("hcp_source_directory", config["source_directory"]) / "label"
    atlas = parcellation(config)
    return [
        *(networks.annotation_path(config["source_directory"], prefix) for prefix, _ in HEMISPHERES),
        *(published / f"{prefix}.{atlas[order]}.annot"
          for prefix, _ in HEMISPHERES for order in ("annotation", "names_from")),
    ]


def read_pairing(config, prefix):
    """Each 7-network parcel's name in the 17-network order, read where both orders are published.

    Refuses orders that do not divide the same parcels, and a 17-network parcel coloured away from
    its network's published colour.
    """
    atlas = parcellation(config)
    published = config["anatomy"].get("hcp_source_directory", config["source_directory"]) / "label"
    _, colors, names = read_annot(published / f"{prefix}.{atlas['names_from']}.annot")
    networks.verify_palette(
        colors, names, config["networks"]["maximum_color_jitter"], network_of, COLORS
    )
    return networks.published_seventeen_network_names(config, atlas, prefix)


def network_indices(labels, names, paired):
    """Each vertex's 17-network, 1 to 17, from the 7-network-order parcel it carries; 0 for none."""
    labels = np.asarray(labels)
    if labels.ndim != 1 or labels.dtype.kind not in "iu":
        raise ValueError("One integer parcel label is required per vertex")
    if labels.size and (labels.min() < -1 or labels.max() >= len(names)):
        raise ValueError("Parcel labels must index the annotation's name table")
    lookup = np.zeros(len(names) + 1, dtype=np.uint8)
    for index, raw in enumerate(names):
        name = raw if isinstance(raw, str) else raw.decode()
        if name not in paired:
            raise ValueError(f"{name}: no parcel of the 17-network order is paired with it")
        network = network_of(paired[name])
        if (network is None) != (networks.network_of(name) is None):
            raise ValueError(f"{name}: the two orders disagree on whether it is a parcel")
        lookup[index] = NETWORKS.index(network) + 1 if network else NONE
    # -1 addresses the final slot, which is left at NONE.
    return lookup[labels]


def read_indices(config, prefix, vertex_count):
    path = networks.annotation_path(config["source_directory"], prefix)
    labels, _, names = read_annot(path)
    if len(labels) != vertex_count:
        raise ValueError(f"{path.name} does not describe this surface's vertices")
    return network_indices(labels, names, read_pairing(config, prefix))


def counts(indices):
    """Each network's assigned samples, most first, ties in the published order; unassigned ones are left out."""
    indices = np.asarray(indices)
    tally = np.bincount(indices[indices != NONE], minlength=len(NETWORKS) + 1)
    present = [[NETWORKS[index - 1], int(count)] for index, count in enumerate(tally) if index and count]
    return sorted(present, key=lambda share: -share[1])


def pairing_record(config):
    """How the two orders' networks relate over the published parcels: not as parts of a whole."""
    parcels, other, unnamed = 0, 0, 0
    for prefix, _ in HEMISPHERES:
        for seven, seventeen in read_pairing(config, prefix).items():
            network = network_of(seventeen)
            if network is None:
                continue
            parcels += 1
            if NAMED_AFTER[network] is None:
                unnamed += 1
            elif NAMED_AFTER[network] != networks.network_of(seven):
                other += 1
    return {
        "parcels": parcels,
        # Parcels of a 17-network named after a 7-network other than their own.
        "named_after_another_network": other,
        # Parcels of Temporal parietal, which no 7-network is named like.
        "named_after_none": unnamed,
    }


def measure(config, regions, nextbrain_source=None):
    """Each atlas's published cortex vertices' network, in the published regions' order; each region's
    counts, over its source vertices or, for a NextBrain cortical region, its voxels; and each
    hemisphere's assigned source vertices."""
    source = config["source_directory"]
    indices, assigned = {}, {}
    fields, shares = {}, {}
    for atlas in config["atlases"]:
        by_region = {}
        for prefix, hemisphere in HEMISPHERES:
            vertices, faces = read_geometry(source / "surf" / f"{prefix}.pial")
            labels, _, _ = read_annot(source / "label" / f"{prefix}.{atlas['annotation']}.annot")
            if prefix not in indices:
                indices[prefix] = read_indices(config, prefix, len(vertices))
                assigned[hemisphere] = int(np.count_nonzero(indices[prefix]))
            partition = partition_surface(vertices, faces, labels)
            field = partition_vertex_labels(faces, labels, indices[prefix])
            for label in np.unique(labels):
                region_id = f"{atlas['id']}:{hemisphere}:{label}"
                by_region[region_id] = field[np.unique(partition.faces[partition.labels == label])]
                shares[region_id] = counts(indices[prefix][labels == label])
        published = [region for region in regions if region["id"] in by_region]
        if {region["id"] for region in published} != set(by_region):
            raise ValueError(f"{atlas['id']}: the published regions are not the cortex's parcels")
        for region in published:
            if region["vertex_count"] != len(by_region[region["id"]]):
                raise ValueError(f"{region['id']}: its mesh has another vertex count")
        fields[atlas["id"]] = np.concatenate(
            [by_region[region["id"]] for region in published]
        ).astype(np.uint8)
    if nextbrain.is_declared(config):
        grid, table = nextbrain_source or nextbrain.load(config)
        for prefix, ctx_ids, voxel_labels, nearest, vertex_count in nextbrain.cortical_voxel_vertices(
            config, grid, table
        ):
            if vertex_count != len(indices[prefix]):
                raise ValueError(f"{prefix}: the NextBrain cortex was counted on another surface")
            votes = indices[prefix][nearest]
            for index in ctx_ids:
                shares[nextbrain.region_id_of(index)] = counts(votes[voxel_labels == index])
    shares = {key: value for key, value in shares.items() if value}
    unknown = set(shares) - {region["id"] for region in regions}
    if unknown:
        raise ValueError(f"Network counts for regions that are not published: {sorted(unknown)[:3]}")
    return fields, shares, assigned


def regions_value(shares):
    return {"regions": dict(sorted(shares.items()))}


def metadata(config, fields, assigned):
    return {
        "id": ATLAS_ID,
        "label": LABEL,
        "networks": list(NETWORKS),
        "colors": {name: list(COLORS[name]) for name in NETWORKS},
        "citation": networks.CITATION,
        "parcellation": {
            "annotation": parcellation(config)["names_from"],
            "citation": networks.PARCELLATION_CITATION,
        },
        "method": (
            "Each vertex takes the Yeo 17-network of the Schaefer2018 parcel it carries, read through the "
            "one-to-one pairing of the parcellation's 7- and 17-network orders on fsaverage; carried "
            "per vertex to each atlas's published cortex vertices, never interpolated"
        ),
        "composition": (
            "Counts of assigned samples per network: a cortical parcel's source vertices, a NextBrain "
            "cortical region's projected cortical voxels. Unassigned samples are left out; these are "
            "not surface areas."
        ),
        # Each region's counts, for its detail and for the cut, which draws one network a parcel.
        "file": REGIONS_FILE,
        "files": {
            atlas_id: {"file": field_file(atlas_id), "vertex_count": len(codes)}
            for atlas_id, codes in fields.items()
        },
        "encoding": {"unassigned": NONE},
        "assigned_vertices": assigned,
        "pairing": pairing_record(config),
    }


def write(path, value):
    path.write_text(json.dumps(value, separators=(",", ":"), allow_nan=False) + "\n")


def export(config, regions):
    fields, shares, assigned = measure(config, regions)
    for atlas_id, codes in fields.items():
        (config["output_directory"] / field_file(atlas_id)).write_bytes(codes.tobytes())
    write(config["output_directory"] / REGIONS_FILE, regions_value(shares))
    return metadata(config, fields, assigned)


def validate(config, manifest, nextbrain_source=None):
    """The published files and record are what the pinned files give now, on the cortex files' vertices."""
    fields, shares, assigned = measure(config, manifest["regions"], nextbrain_source)
    if manifest[LAYER] != metadata(config, fields, assigned):
        raise ValueError("Manifest 17-network metadata mismatch")
    for atlas_id, codes in fields.items():
        published = (config["output_directory"] / field_file(atlas_id)).read_bytes()
        if published != codes.tobytes():
            raise ValueError(f"The published {atlas_id} 17 networks differ from the pinned files")
    if json.loads((config["output_directory"] / REGIONS_FILE).read_text()) != regions_value(shares):
        raise ValueError("The published region network counts differ from the pinned files")
    check_order(config, fields, manifest["regions"])
    return {
        "vertices": {atlas_id: len(codes) for atlas_id, codes in fields.items()},
        "regions": len(shares),
        "assigned_vertices": assigned,
        "pairing": manifest[LAYER]["pairing"],
    }


def limitations(config):
    pairing = pairing_record(config)
    return [
        (
            "Yeo's 17 networks are a second clustering of the same 1000 subjects' resting-state data, not a "
            f"subdivision of the seven: {pairing['named_after_another_network']} of Schaefer's "
            f"{pairing['parcels']} parcels lie in a 17-network named after a 7-network other than their own, "
            f"and the {pairing['named_after_none']} of Temporal parietal in one named after none. The "
            "networks are named as CBIG's published table names them."
        ),
        (
            "The 17 networks reach each vertex through the Schaefer parcel it carries, so their borders "
            "are that parcellation's, and a cut draws one network a parcel. The striatum has no 17-network "
            "map here and keeps its tissue colour under them."
        ),
    ]
