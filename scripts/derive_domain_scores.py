"""Average each domain term's Neurosynth consistency map over every fsaverage HCP-MMP area and aseg structure.

Run once, with the meta-analysis tools the build does not need:

    uv run --with nimare==0.22.1 --with nilearn==0.13.1 python scripts/derive_domain_scores.py

The maps are Neurosynth's uniformity (consistency) test, computed as Neurosynth
computes it: MKDA chi-square with a 6 mm kernel, studies whose abstract uses the
term at a TF-IDF of at least 0.001 against every other study. A domain's `without` term
leaves out the studies that also use it. NiMARE fits the maps on FSL's MNI152 grid.
Areas read them through registration fusion (RF-ANTs, Wu et al. 2018), the authors'
recommended mapping of published MNI152 results to fsaverage.
Structures read them on SynthSeg's segmentation of that same template, which the
first run makes with FreeSurfer (--freesurfer) and later runs read from the cache.
"""

import argparse
import multiprocessing
import os
import shutil
import sys
import tempfile
from functools import cache
from importlib.metadata import version
from pathlib import Path

import nibabel as nib
import numpy as np
from nibabel.freesurfer.io import read_annot
from nilearn import image
from nimare.extract import fetch_neurosynth
from nimare.meta.cbma.mkda import MKDAChi2
from scipy import ndimage
from scipy.io import loadmat

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from brain_model.layers import coordinate_spaces
from brain_model.layers.neuropsych_domains import (
    ATLAS_ANNOTATIONS,
    FSAVERAGE,
    SCORES,
    STRUCTURES,
    read_definition,
)
from brain_model.sources import (
    HEMISPHERES,
    ROOT,
    is_cortical_area,
    read_config,
    sha256,
    write_json,
)
from register_coordinate_spaces import segment_template, template_images
from scripts.download import download_file

CACHE = ROOT / "data/cache/neurosynth"
NEUROSYNTH_VERSION = "7"
LABEL_THRESHOLD = 0.001
KERNEL_RADIUS_MM = 6
MAP = "z_desc-uniformity"
# The same fit's association test asks whether the term's studies report a voxel more often than the
# others do. It picks each area's function in the overview.
ASSOCIATION_MAP = "z_desc-association"
# Every association mean, and each overview function's vertex values, are kept beside the cache for
# measurement (the order of a region's functions, each atlas against the vertex map). Nothing there
# is published.
MEASUREMENTS = CACHE / "region-functions"
# Each fsaverage vertex's FSL MNI152 coordinate at mid-thickness, averaged over 1,490 GSP subjects'
# ANTs registrations (CBIG, MIT licence), at a pinned commit.
FUSION = ROOT / "data/cache/registration-fusion"
FUSION_URL = ("https://raw.githubusercontent.com/ThomasYeoLab/CBIG/5bdb7f571365465c97cba811b8f40270f3746cd8/"
              "stable_projects/registration/Wu2017_RegistrationFusion/bin/final_warps_FS5.3/")
FUSION_FILES = {
    "lh": ("lh.avgMapping_allSub_RF_ANTs_MNI152_orig_to_fsaverage.mat",
           "3961b1e1f04621f8c1961ac8e4e5385813e47579214e0ccd5e62d685265205fd"),
    "rh": ("rh.avgMapping_allSub_RF_ANTs_MNI152_orig_to_fsaverage.mat",
           "c44a8a824ade7c7c2203f2cd91cc6dced7c064d4371a45270cc50bb02d182319"),
}
# NiMARE's grid is FSL's MNI152, TemplateFlow's MNI152NLin6Asym, pinned in config/coordinate-spaces.yaml.
TEMPLATE = "mni152nlin6asym"
SEGMENTATION = CACHE / f"{TEMPLATE}-synthseg.nii.gz"
# Each term's chi-square fit is independent; four at a time fit in a 24 GB machine.
WORKERS = 4

# Loaded once and inherited by each forked worker rather than copied to it.
dataset = None


@cache
def fusion_coordinates():
    """Each hemisphere's RF-ANTs mapping as (vertices, 3) MNI152 millimetres, downloaded once and checked."""
    coordinates = {}
    for prefix in HEMISPHERES:
        name, digest = FUSION_FILES[prefix]
        path = FUSION / name
        if not path.exists():
            path.parent.mkdir(parents=True, exist_ok=True)
            download_file(FUSION_URL + name, path)
        if sha256(path) != digest:
            raise ValueError(f"{name} checksum mismatch")
        ras = loadmat(path)["ras"]
        if ras.ndim != 2 or ras.shape[0] != 3 or not np.isfinite(ras).all():
            raise ValueError(f"{name} is not a finite 3 × vertices mapping")
        coordinates[prefix] = ras.T
    return coordinates


@cache
def template_segmentation():
    """SynthSeg's reading of the template NiMARE's maps are on, holding every scored structure."""
    if not SEGMENTATION.exists():
        raise FileNotFoundError(f"No {SEGMENTATION.name}: run scripts/derive_domain_scores.py with FreeSurfer first")
    segmentation = nib.load(SEGMENTATION)
    missing = set(STRUCTURES) - set(np.unique(np.asarray(segmentation.dataobj)).tolist())
    if missing:
        raise ValueError(f"The template segmentation has no structures {sorted(missing)}")
    return segmentation


def segment(home):
    """Segment the template once, with the SynthSeg recipe the coordinate spaces were scored with."""
    stamp = (home / "build-stamp.txt").read_text(encoding="utf-8").strip()
    if stamp != read_config()["freesurfer_build"]:
        raise SystemExit(f"Expected FreeSurfer {read_config()['freesurfer_build']}, found {stamp}.")
    definition = coordinate_spaces.read_definition()
    space = next(space for space in definition["spaces"] + definition["alternatives"] if space["id"] == TEMPLATE)
    with tempfile.TemporaryDirectory() as directory:
        work = Path(directory)
        readable, *_ = template_images(space, work)
        segment_template(home, min(8, os.cpu_count()), readable, work)
        SEGMENTATION.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(work / "seg.nii.gz", SEGMENTATION)


def vertex_values(image_):
    """The map at each fsaverage vertex's RF-ANTs coordinate, linearly interpolated, per hemisphere."""
    data = image_.get_fdata()
    to_voxel = np.linalg.inv(image_.affine)
    textures = {}
    for prefix, points in fusion_coordinates().items():
        # As CBIG_RF_projectVol2fsaverage_single's linear interpn, NaN off the grid.
        texture = ndimage.map_coordinates(data, nib.affines.apply_affine(to_voxel, points).T,
                                          order=1, mode="constant", cval=np.nan)
        if not np.isfinite(texture).all():
            raise ValueError(f"{prefix}: the mapping must place every fsaverage vertex on the map's grid")
        textures[prefix] = texture
    return textures


def read_labels(prefix, annotation, texture):
    labels, _, names = read_annot(FSAVERAGE / "label" / f"{prefix}.{annotation}.annot")
    if len(labels) != len(texture):
        raise ValueError(f"{prefix}.{annotation}: the annotation must label every fsaverage vertex")
    return labels, [name.decode() for name in names]


def area_means(textures):
    """The vertex values averaged per HCP-MMP area."""
    means = {}
    for prefix, texture in textures.items():
        labels, names = read_labels(prefix, "HCPMMP1", texture)
        for index, name in enumerate(names):
            if name.endswith("_ROI"):
                means[name] = float(texture[labels == index].mean())
    return means


def atlas_means(textures):
    """The same vertex values averaged per parcel of each other cortical atlas, as "<side>:<label index>"."""
    means = {}
    for atlas, annotation in ATLAS_ANNOTATIONS.items():
        means[atlas] = {}
        for prefix, texture in textures.items():
            labels, names = read_labels(prefix, annotation, texture)
            for index, name in enumerate(names):
                parcel = labels == index
                # A gap map, a medial mask or the unknown label is no area; a name with no vertex has no mean.
                if is_cortical_area(name) and parcel.any():
                    means[atlas][f"{HEMISPHERES[prefix]}:{index}"] = float(texture[parcel].mean())
    return means


def structure_means(image_):
    """The map resampled onto the template's segmentation, averaged per grey-matter structure."""
    segmentation = template_segmentation()
    labels = np.asarray(segmentation.dataobj)
    values = image.resample_to_img(image_, segmentation, interpolation="continuous",
                                   force_resample=True, copy_header=True).get_fdata()
    return {name: float(values[labels == code].mean()) for code, name in STRUCTURES.items()}


def derivation():
    """How every table's scores were made, with the checksum of each file they read."""
    files = [*sorted((CACHE / "neurosynth").glob("*")), *(FUSION / name for name, _ in FUSION_FILES.values()),
             SEGMENTATION]
    return {
        "database": f"Neurosynth version {NEUROSYNTH_VERSION}, abstract terms",
        "files": {path.name: sha256(path) for path in files},
        "selection": f"abstract TF-IDF >= {LABEL_THRESHOLD}",
        "map": f"MKDAChi2 {MAP}, {KERNEL_RADIUS_MM} mm kernel",
        "projection": "RF-ANTs (Wu et al. 2018): the map linearly interpolated at each fsaverage vertex's "
                      "FSL MNI152 coordinate, mean per HCP-MMP area",
        "structures": f"SynthSeg --parc --robust on {TEMPLATE}, the map's template; map resampled (continuous) "
                      "onto it, mean per grey-matter structure",
        "software": {name: version(name) for name in ("nimare", "nilearn", "numpy", "scipy")},
    }


def studies_using(term):
    return dataset.get_studies_by_label(f"terms_abstract_tfidf__{term}", label_threshold=LABEL_THRESHOLD)


def fit(term, without=None):
    """The study count and chi-square fit of a term's studies, less those also using `without`, against the rest."""
    left_out = set(studies_using(without)) if without else set()
    ids = [study for study in studies_using(term) if study not in left_out]
    others = sorted(set(dataset.ids) - set(ids))
    result = MKDAChi2(kernel__r=KERNEL_RADIUS_MM).fit(dataset.slice(ids), dataset.slice(others))
    print(f"{term}: {len(ids)} studies", flush=True)
    return len(ids), result


def consistency(term):
    """The term's study count and its consistency map's mean per area and per structure."""
    count, result = fit(term)
    consistency_map = result.get_map(MAP)
    return count, area_means(vertex_values(consistency_map)), structure_means(consistency_map)


def consistency_on_atlases(term):
    """`consistency`, with the same vertex values averaged per parcel of each other cortical atlas."""
    count, result = fit(term)
    consistency_map = result.get_map(MAP)
    textures = vertex_values(consistency_map)
    return count, area_means(textures), structure_means(consistency_map), atlas_means(textures)


def domain_scores(task):
    """
    A curated term's consistency means per area, structure and parcel of each other atlas; the same
    means of its association map; and, for an overview function, its vertex values.
    """
    term, without, keep_vertices = task
    count, result = fit(term, without)
    consistency_map, association_map = result.get_map(MAP), result.get_map(ASSOCIATION_MAP)
    textures, association = vertex_values(consistency_map), vertex_values(association_map)
    return {
        "studies": count,
        "scores": area_means(textures),
        "structure_scores": structure_means(consistency_map),
        "atlas_scores": atlas_means(textures),
        "association": {"scores": area_means(association),
                        "structure_scores": structure_means(association_map),
                        "atlas_scores": atlas_means(association)},
        "vertices": {prefix: texture.astype(np.float32) for prefix, texture in textures.items()}
                    if keep_vertices else None,
    }


def overview_choices(definition, results):
    """
    Each area's function in the overview: of the overview functions whose consistency z reaches the
    threshold there, the one with the highest association z, with that z and, where another reaches
    it too, the next highest. The build leaves out a choice below `association_z`.
    """
    shown = {domain["id"]: results[domain["id"]] for domain in definition["domains"] if domain.get("overview")}

    def choices(table):
        scores = {key: table(result) for key, result in shown.items()}
        association = {key: table(result["association"]) for key, result in shown.items()}
        chosen = {}
        for name in sorted(next(iter(scores.values()))):
            reached = [key for key in shown if scores[key][name] >= definition["threshold_z"]]
            if reached:
                best, *others = sorted(reached, key=lambda key: -association[key][name])
                chosen[name] = {"domain": best, "z": association[best][name],
                                **({"next_z": association[others[0]][name]} if others else {})}
        return chosen

    return {
        "map": f"MKDAChi2 {ASSOCIATION_MAP}, {KERNEL_RADIUS_MM} mm kernel, averaged as the scores are",
        "domains": list(shown),
        "scores": choices(lambda result: result["scores"]),
        "structure_scores": choices(lambda result: result["structure_scores"]),
        "atlas_scores": {atlas: choices(lambda result, atlas=atlas: result["atlas_scores"][atlas])
                         for atlas in definition["region_atlases"]},
    }


def main():
    global dataset
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")),
                        help="FreeSurfer install that segments the template when it is not cached")
    args = parser.parse_args()
    if not SEGMENTATION.exists():
        segment(args.freesurfer)
    fusion_coordinates()
    template_segmentation()
    definition = read_definition()
    dataset = fetch_neurosynth(data_dir=CACHE, version=NEUROSYNTH_VERSION, return_type="dataset",
                               source="abstract", vocab="terms")[0]
    terms = [domain[key] for domain in definition["domains"] for key in ("term", "without") if key in domain]
    missing = [term for term in terms if f"terms_abstract_tfidf__{term}" not in dataset.get_labels()]
    if missing:
        raise ValueError(f"Neurosynth has no terms {missing}")
    tasks = [(domain["term"], domain.get("without"), domain.get("overview", False))
             for domain in definition["domains"]]
    with multiprocessing.get_context("fork").Pool(WORKERS) as pool:
        results = dict(zip((domain["id"] for domain in definition["domains"]), pool.map(domain_scores, tasks)))

    def table(name, source=lambda result: result):
        return {key: dict(sorted(source(result)[name].items())) for key, result in results.items()}

    def atlas_table(source=lambda result: result):
        return {atlas: {key: dict(sorted(source(result)["atlas_scores"][atlas].items()))
                        for key, result in results.items()} for atlas in ATLAS_ANNOTATIONS}

    annotations = [FSAVERAGE / "label" / f"{prefix}.{annotation}.annot"
                   for annotation in ATLAS_ANNOTATIONS.values() for prefix in HEMISPHERES]
    record = derivation()
    record["files"].update({path.name: sha256(path) for path in annotations})
    record["atlases"] = ("the same vertex values, mean per parcel of each fsaverage annotation "
                         f"({', '.join(ATLAS_ANNOTATIONS.values())}), keyed by side and label index")
    write_json(SCORES, {
        "terms": {domain["id"]: domain["term"] for domain in definition["domains"]},
        "without": {domain["id"]: domain["without"] for domain in definition["domains"] if "without" in domain},
        "derivation": {**record, "studies": {key: result["studies"] for key, result in results.items()}},
        "overview": overview_choices(definition, results),
        "scores": table("scores"),
        "structure_scores": table("structure_scores"),
        "atlas_scores": atlas_table(),
    })

    def association(result):
        return result["association"]

    write_json(MEASUREMENTS / "association.json", {
        "map": ASSOCIATION_MAP,
        "scores": table("scores", association),
        "structure_scores": table("structure_scores", association),
        "atlas_scores": atlas_table(association),
    })
    np.savez_compressed(MEASUREMENTS / "overview-vertices.npz", **{
        f"{key}:{prefix}": texture for key, result in results.items() if result["vertices"]
        for prefix, texture in result["vertices"].items()})


if __name__ == "__main__":
    main()
