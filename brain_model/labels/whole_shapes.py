"""Small NextBrain structures drawn whole, where the segmentation of the brain breaks into pieces.

NextBrain gives each voxel one label, so a structure thinner than the scan's voxels breaks up.
scripts/fit_whole_shapes.py fits its atlas surface through NextBrain's registration of this brain.
The fornix, whose atlas surface is itself in pieces, is taken from the tissue segmentation NextBrain
starts from. Only the drawn surface, and the cut face made from it, change: the labels, and what is
measured from them, stay NextBrain's.
"""

import json

import numpy as np
import trimesh
from nibabel.affines import apply_affine
from scipy.spatial import cKDTree

from ..sources import ROOT
from ..surfaces.geometry import box_affine, label_boxes, misclassified_voxels
from . import nextbrain


def path(config):
    settings = config[nextbrain.ATLAS_ID]
    return settings["directory"] / settings["shapes"] if "shapes" in settings else None


def rule(config):
    """What decides the shapes, as data/sources.json holds it."""
    settings = config[nextbrain.ATLAS_ID]["whole_shapes"]
    return json.loads(json.dumps({key: settings[key] for key in settings if key != "notes"}))


def verify_source(config, provenance):
    """The recorded shapes were made from the published labels, by the configured rule."""
    recorded = {source["path"]: source for source in provenance["sources"]}
    volume, _ = nextbrain.paths(config)
    shapes, labels = (file.relative_to(ROOT).as_posix() for file in (path(config), volume))
    source = recorded.get(shapes, {})
    made_from = {origin.get("path"): origin["sha256"] for origin in source.get("derived_from", [])}
    if made_from.get(labels) != recorded[labels]["sha256"] or source["rule"] != rule(config):
        raise ValueError(
            f"{shapes} was not made from these labels by the configured rule; run "
            f"scripts/fit_whole_shapes.py --anatomy {config['anatomy']['id']} --record"
        )


def main_piece(mesh):
    """How many pieces a surface is in, and the largest one's share of its area."""
    pieces = trimesh.graph.connected_component_labels(
        mesh.face_adjacency, node_count=len(mesh.faces)
    )
    areas = np.bincount(pieces, weights=mesh.area_faces)
    return len(areas), float(areas.max() / areas.sum())


def load(config):
    """Each label drawn whole: its surface in surface RAS, and its method and measures."""
    file = path(config)
    if file is None:
        return {}
    to_surface = nextbrain.scanner_to_surface(config)
    with np.load(file) as archive:
        records = json.loads(str(archive["records"]))
        return {
            record["label"]: (
                trimesh.Trimesh(
                    apply_affine(to_surface, archive[f"vertices_{record['label']}"]),
                    archive[f"faces_{record['label']}"],
                    process=False,
                ),
                {key: value for key, value in record.items() if key != "label"},
            )
            for record in records
        }


def notes(config, record):
    """The reader's note on how a structure drawn whole got its shape."""
    return config[nextbrain.ATLAS_ID]["whole_shapes"]["notes"][record["method"]]


def enclosed_anchor(mesh, mask, voxel_to_surface, centroid):
    """The label's voxel centre nearest its centroid that the drawn surface encloses, so that a cut
    or the linked MRI sent there meets both the label and the shape."""
    enclosed = mask.copy()
    wrong = misclassified_voxels(mesh.vertices, mesh.faces, mask, voxel_to_surface)
    wrong = wrong[np.all((wrong >= 0) & (wrong < mask.shape), axis=1)]
    enclosed[tuple(wrong.T)] = False
    points = apply_affine(voxel_to_surface, np.argwhere(enclosed))
    if not len(points):
        raise ValueError("A whole shape encloses no voxel of its own label.")
    return points[np.argmin(np.sum((points - centroid) ** 2, axis=1))].tolist()


def validate_placement(shapes, grid, rule):
    """Each surface lies on its own label in the published volume, not only where it was saved.

    Both ways: a surface grown past its label still lies close to all of it.
    """
    boxes = label_boxes(grid.labels)
    for label, (mesh, _) in shapes.items():
        box = boxes[label]
        centres = apply_affine(
            box_affine(grid.voxel_to_surface, box), np.argwhere(grid.labels[box] == label)
        )
        near = cKDTree(mesh.vertices).query(centres)[0] <= rule["agreement_distance_mm"]
        if near.mean() < rule["minimum_agreement"]:
            raise ValueError(f"Label {label}'s whole shape lies away from its segmentation")
        held = cKDTree(centres).query(mesh.vertices)[0] <= rule["agreement_distance_mm"]
        if held.mean() < rule["minimum_shape_on_label"]:
            raise ValueError(f"Most of label {label}'s whole shape lies away from its segmentation")


def limitations(config):
    if path(config) is None:
        return []
    methods = [record["method"] for _, record in load(config).values()]
    return [
        f"{len(methods)} small NextBrain structures, left and right counted apart, are drawn whole where their segmentation breaks into pieces, and are not held to the voxel centres as the other internal solids are. {methods.count('atlas')} are their atlas shape, fitted to this brain through NextBrain's own registration on both sides where either breaks: that shape is the atlas's, not one traced in the scan, and it can overlap its neighbours. {methods.count('tissue')}, the left and right fornix, are SuperSynth's segmentation of the same scan, whose fornix is larger than NextBrain's label and can overlap its neighbours. Each leaves some of the structure's own voxels uncovered. A cut in the 3D view shows the drawn shape; volumes, centroids and linked MRI outlines remain the segmentation's, so a click on the linked MRI can select another structure than its outline names.",
    ]
