"""Relabel the gyral crown FreeSurfer gave to a sulcus, where an anatomy declares `destrieux_correction`.

Destrieux et al. (2010) divide sulcus from gyrus on the lateral surface at an average convexity
(`sulc`) of 0. The largest connected patch of the sulcus below 0 takes the gyrus's label. The volume
labels are made again from the corrected annotation by recon-all's own mri_surf2volseg command.
Reads the uncorrected recon-all tree in data/cache/freesurfer-subjects.
"""

import argparse
import shutil
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np
from nibabel.freesurfer.io import (
    read_annot,
    read_geometry,
    read_morph_data,
    write_annot,
)
from scipy.sparse import coo_array
from scipy.sparse.csgraph import connected_components

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from atlas_registration import freesurfer
from brain_model.sources import ROOT, read_config, replace_sources

SUBJECTS = ROOT / "data/cache/freesurfer-subjects"
ANNOTATION = "aparc.a2009s"
VOLUME = "mri/aparc.a2009s+aseg.mgz"
# recon-all's own offsets from annotation entry to volume label.
VOLUME_BASE = {"lh": 11100, "rh": 12100}


def crown_patch(vertices, faces, sulc, inside):
    """The largest connected patch, by pial area, of `inside` vertices with `sulc` below 0."""
    crown = np.flatnonzero(inside & (sulc < 0))
    corners = vertices[faces]
    area = np.linalg.norm(np.cross(corners[:, 1] - corners[:, 0], corners[:, 2] - corners[:, 0]), axis=1) / 2
    vertex_area = np.bincount(faces.ravel(), np.repeat(area / 3, 3), minlength=len(vertices))
    edges = np.concatenate([faces[:, [0, 1]], faces[:, [1, 2]], faces[:, [2, 0]]])
    graph = coo_array((np.ones(len(edges)), edges.T), shape=(len(vertices),) * 2).tocsr()
    _, patch = connected_components(graph[crown][:, crown], directed=False)
    areas = np.bincount(patch, vertex_area[crown])
    return crown[patch == areas.argmax()], areas.max()


def label_volume(home, recon, annotations, output):
    """recon-all's mri_surf2volseg command for the Destrieux volume, with these annotations."""
    arguments = ["--o", output, "--label-cortex", "--i", recon / "mri/aseg.mgz", "--threads", 4]
    for side, base in VOLUME_BASE.items():
        arguments += [f"--{side}-annot", annotations[side], base,
                      f"--{side}-cortex-mask", recon / f"label/{side}.cortex.label",
                      f"--{side}-white", recon / f"surf/{side}.white",
                      f"--{side}-pial", recon / f"surf/{side}.pial.T1"]
    freesurfer(home, "mri_surf2volseg", *arguments)
    return np.asarray(nib.load(output).dataobj)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anatomy", required=True)
    parser.add_argument("--freesurfer", type=Path, default=Path("/Applications/freesurfer/8.2.0"))
    args = parser.parse_args()
    config = read_config(args.anatomy)
    correction = config["anatomy"]["destrieux_correction"]
    hemi, recon, target = correction["hemisphere"], SUBJECTS / args.anatomy, config["source_directory"]

    vertices, faces = read_geometry(target / f"surf/{hemi}.pial")
    sulc = read_morph_data(target / f"surf/{hemi}.sulc")
    labels, colors, names = read_annot(recon / f"label/{hemi}.{ANNOTATION}.annot")
    sulcus, gyrus = (names.index(correction[key].encode()) for key in ("from", "to"))
    patch, area = crown_patch(vertices, faces, sulc, labels == sulcus)
    corrected = labels.copy()
    corrected[patch] = gyrus

    with tempfile.TemporaryDirectory() as work:
        work = Path(work)
        annotations = {side: recon / f"label/{side}.{ANNOTATION}.annot" for side in VOLUME_BASE}
        fixed = work / annotations[hemi].name
        write_annot(fixed, corrected, colors, names, fill_ctab=False)
        back, back_colors, back_names = read_annot(fixed)
        if not (np.array_equal(back, corrected) and np.array_equal(back_colors, colors) and back_names == names):
            raise SystemExit("The corrected annotation does not read back as written")
        with ThreadPoolExecutor() as pool:
            repeated, volume = pool.map(
                lambda run: label_volume(args.freesurfer, recon, *run),
                [(annotations, work / "repeated.mgz"), ({**annotations, hemi: fixed}, work / "corrected.mgz")],
            )
        source = np.asarray(nib.load(recon / VOLUME).dataobj)
        if not np.array_equal(repeated, source):
            raise SystemExit("mri_surf2volseg does not reproduce the reconstruction's own volume")
        moved = volume != source
        before, after = (VOLUME_BASE[hemi] + index for index in (sulcus, gyrus))
        if set(source[moved]) != {before} or set(volume[moved]) != {after}:
            raise SystemExit("The volume changed outside the corrected patch")
        annotation = target / "label" / fixed.name
        shutil.copyfile(fixed, annotation)
        shutil.copyfile(work / "corrected.mgz", target / VOLUME)
    print(f"{len(patch)} vertices, {area:.1f} mm² of pial surface, {moved.sum()} voxels: "
          f"{correction['from']} to {correction['to']}")

    record = {
        "anatomy": args.anatomy,
        "derived_from": [config["anatomy"]["reconstruction"]["input"]],
        "procedure": "FreeSurfer recon-all, Linux build on Rorqual (job 27317774); then scripts/correct_destrieux.py",
        "destrieux_correction": {key: correction[key] for key in ("hemisphere", "from", "to")},
        "citation": "https://surfer.nmr.mgh.harvard.edu/fswiki/recon-all; https://doi.org/10.1016/j.neuroimage.2010.06.010",
    }
    replace_sources([(annotation, record), (target / VOLUME, record)])


if __name__ == "__main__":
    main()
