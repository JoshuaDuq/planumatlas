"""Shared command-line options, inputs and volume checks for SynthMorph registration."""

import argparse
import os
import subprocess
from pathlib import Path

import nibabel as nib
import numpy as np

from brain_model.sources import sha256
from scripts.download import download_file


def registration_arguments(description):
    parser = argparse.ArgumentParser(description=description)
    parser.add_argument("--anatomy", help="register onto this declared anatomy instead of the selected one")
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")))
    parser.add_argument("--threads", type=int, default=min(8, os.cpu_count() or 1))
    parser.add_argument("--record", action="store_true", help="add the results to data/sources.json")
    return parser.parse_args()


def declared_build(config):
    """The pinned install, or the build an anatomy reconstructed elsewhere declares."""
    return config["anatomy"]["reconstruction"].get("freesurfer_build", config["freesurfer_build"])


def check_freesurfer_build(home, config):
    stamp = (home / "build-stamp.txt").read_text(encoding="utf-8").strip()
    expected = declared_build(config)
    if stamp != expected:
        raise SystemExit(f"Expected FreeSurfer {expected}, found {stamp}.")
    return stamp


def fetch_atlas_file(source, kind, cache):
    """Cache one pinned file by basename, checking its digest on every use."""
    remote, digest = source["files"][kind]
    path = cache / Path(remote).name
    url = (f"{source['repository'].replace('github.com', 'raw.githubusercontent.com')}"
           f"/{source['commit']}/{remote}")
    if not path.exists():
        cache.mkdir(parents=True, exist_ok=True)
        print(f"downloading {remote}", flush=True)
        download_file(url, path)
    if sha256(path) != digest:
        raise SystemExit(f"{path.name} checksum mismatch")
    return path, url


def freesurfer(home, command, *arguments):
    env = {**os.environ, "FREESURFER_HOME": str(home)}
    script = f'source "$FREESURFER_HOME/SetUpFreeSurfer.sh" > /dev/null && exec {command} "$@"'
    print(command, " ".join(map(str, arguments)), flush=True)
    subprocess.run(["bash", "-c", script, command, *map(str, arguments)], env=env, check=True)


def synthmorph(freesurfer, *arguments):
    env = {**os.environ, "FREESURFER_HOME": str(freesurfer)}
    command = ["bash", "-c", 'source "$FREESURFER_HOME/SetUpFreeSurfer.sh" > /dev/null && exec mri_synthmorph "$@"',
               "mri_synthmorph", *map(str, arguments)]
    print(" ".join(map(str, arguments)), flush=True)
    subprocess.run(command, env=env, check=True)


def load_registered_image(path, aseg):
    """Read the fixed-grid image before each atlas applies its own rounding and reshape."""
    image = nib.load(path)
    if image.shape[:3] != aseg.shape or not np.allclose(image.affine, aseg.affine, atol=1e-3):
        raise SystemExit(f"SynthMorph's output is not on aseg's grid: {image.shape}, {image.affine}")
    return image


def save_registered_volume(values, aseg, destination, *, dtype):
    """Use the subject's grid and reject any change in values on disk."""
    header = aseg.header.copy()
    header.set_data_dtype(dtype)
    nib.save(nib.MGHImage(values, aseg.affine, header=header), destination)
    if not np.array_equal(np.asarray(nib.load(destination).dataobj), values):
        raise SystemExit(f"Writing {destination.name} changed a value")


def read_displacement(path):
    """Return a SynthMorph field with one vector per voxel and its world-to-voxel transform."""
    image = nib.load(path)
    data = np.asarray(image.dataobj, dtype=np.float64).reshape(*image.shape[:3], 3)
    return data, np.linalg.inv(image.affine)


def displaced_points(points, data, inverse):
    """Add the linearly interpolated displacement to each world point."""
    from scipy import ndimage

    voxels = nib.affines.apply_affine(inverse, points).T
    moved = [ndimage.map_coordinates(data[..., k], voxels, order=1, mode="nearest") for k in range(3)]
    return points + np.stack(moved, axis=1)
