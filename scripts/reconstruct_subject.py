"""Reconstruct an anatomy that declares `reconstruction` with FreeSurfer 8.2.

recon-all imports the T1 and motion-corrects it, SynthStrip runs under the
sliced-convolution runtime (scripts/freesurfer/run_patched.py) so it fits in
memory, and recon-all -all finishes from there. The recon-all tree stays in
data/cache/freesurfer-subjects: recon-all links fsaverage into its subjects
directory, and run with `-sd data` it replaced data/fsaverage. Only the files
scripts/prepare_subject.py pins and the log are copied to the anatomy's
directory, beside the reconstruction.json describing the run.
"""

import argparse
import datetime
import io
import os
import shutil
import subprocess
import sys
import time
import zipfile
from pathlib import Path
from urllib.request import Request, urlopen

import nibabel as nib
import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from brain_model.layers.coordinate_spaces import read_definition, template_space
from brain_model.sources import ROOT, read_config, sha256, write_json
from prepare_subject import subject_files
from scripts.atlas_registration import check_freesurfer_build
from scripts.register_coordinate_spaces import fetch

# Coarse aseg regions the structures layer exports when the segmentation has them.
OPTIONAL_ASEG = {31: "left choroid plexus", 63: "right choroid plexus", 85: "optic chiasm"}

SUBJECTS = ROOT / "data/cache/freesurfer-subjects"
RUNTIME = Path(__file__).resolve().parent / "freesurfer"
LOG = "scripts/full-reconstruction.log"


class RemoteFile(io.RawIOBase):
    """A remote file read by HTTP range requests, so one zip member costs only its bytes.

    Each read resolves the URL again: figshare redirects to a signature valid for seconds.
    """

    def __init__(self, url):
        self.url, self.position = url, 0
        with urlopen(Request(url, headers={"Range": "bytes=0-0"})) as response:
            self.size = int(response.headers["Content-Range"].split("/")[1])

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.position

    def seek(self, offset, whence=io.SEEK_SET):
        base = {io.SEEK_SET: 0, io.SEEK_CUR: self.position, io.SEEK_END: self.size}[whence]
        self.position = base + offset
        return self.position

    def readinto(self, buffer):
        end = min(self.size, self.position + len(buffer))
        if end <= self.position:
            return 0
        request = Request(self.url, headers={"Range": f"bytes={self.position}-{end - 1}"})
        with urlopen(request) as response:
            if response.status != 206:
                raise ValueError(f"{self.url}: expected a partial response, got {response.status}")
            data = response.read()
        if len(data) != end - self.position:
            raise ValueError(f"{self.url}: short range read")
        buffer[:len(data)] = data
        self.position = end
        return len(data)


def open_download(download):
    """The published T1: the file itself, or one member of a zip read by HTTP range (zipfile checks its CRC)."""
    if "member" not in download:
        return urlopen(download["url"])
    archive = zipfile.ZipFile(io.BufferedReader(RemoteFile(download["url"]), buffer_size=1 << 24))
    return archive.open(download["member"])


def fetch_input(settings):
    """The T1 at its configured path, renamed into place only once complete."""
    path = ROOT / settings["input"]
    partial = path.with_name(path.name + ".part")
    path.parent.mkdir(parents=True, exist_ok=True)
    with open_download(settings["input_download"]) as source, partial.open("wb") as target:
        shutil.copyfileobj(source, target)
    partial.rename(path)


def scale_template(config):
    """The template's pinned T1 at the anatomy's scale: its voxels, and its affine times the scale."""
    path = ROOT / config["anatomy"]["reconstruction"]["input"]
    reference = template_space(config)
    space = next(space for space in read_definition()["spaces"] if space["id"] == reference["space"])
    template = nib.load(fetch(space, "t1")[0])
    affine = np.diag([*[reference["scale"]] * 3, 1]) @ template.affine
    scaled = nib.Nifti1Image(np.asanyarray(template.dataobj), affine, template.header)
    # Code 2, aligned: scaled, the grid is no longer MNI space's (code 4).
    scaled.set_sform(affine, 2)
    scaled.set_qform(affine, 2)
    partial = path.with_name(f"part-{path.name}")
    path.parent.mkdir(parents=True, exist_ok=True)
    nib.save(scaled, partial)
    partial.rename(path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--anatomy", required=True)
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")))
    args = parser.parse_args()
    config = read_config(args.anatomy)
    anatomy, settings = config["anatomy"], config["anatomy"]["reconstruction"]
    input_path = ROOT / settings["input"]
    stamp = check_freesurfer_build(args.freesurfer, config)
    if not input_path.exists():
        if "input_download" in settings:
            fetch_input(settings)
        else:
            scale_template(config)
    if sha256(input_path) != settings["input_sha256"]:
        raise SystemExit(f"{settings['input']} does not match its pinned checksum")

    subject, threads = anatomy["id"], str(settings["threads"])
    tree = SUBJECTS / subject
    if tree.exists():
        raise SystemExit(f"{tree} exists; remove it to reconstruct again")
    SUBJECTS.mkdir(parents=True, exist_ok=True)
    commands = [
        {"environment": {"FS_V8_XOPTS": "0"},
         # Absolute: recon-all changes directory, so a relative -sd stops resolving.
         "command": ["recon-all", "-sd", str(SUBJECTS), "-s", subject,
                     "-i", settings["input"], "-motioncor", "-openmp", threads]},
        {"command": ["fspython", "scripts/freesurfer/run_patched.py",
                     "$FREESURFER_HOME/python/scripts/mri_synthstrip", "--threads", threads,
                     "-i", f"{tree.relative_to(ROOT)}/mri/orig.mgz",
                     "-o", f"{tree.relative_to(ROOT)}/mri/synthstrip.mgz"]},
        {"command": ["recon-all", "-sd", str(SUBJECTS), "-s", subject,
                     "-all", "-openmp", threads]},
    ]
    env = {**os.environ, "FREESURFER_HOME": str(args.freesurfer)}
    started = time.time()
    log_path = SUBJECTS / f"{subject}-{Path(LOG).name}"
    with log_path.open("w") as log:
        for step in commands:
            line = " ".join(step["command"])
            print(f"== {time.strftime('%H:%M:%S')} {line}", flush=True)
            log.write(f"== {line}\n")
            log.flush()
            subprocess.run(
                ["bash", "-c", 'source "$FREESURFER_HOME/SetUpFreeSurfer.sh" > /dev/null && exec "$@"',
                 "bash", *[part.replace("$FREESURFER_HOME", str(args.freesurfer)) for part in step["command"]]],
                cwd=ROOT, env={**env, **step.get("environment", {})}, stdout=log, stderr=subprocess.STDOUT, check=True,
            )
    hours = (time.time() - started) / 3600

    # recon-all's import must be the input itself: same voxels, same scanner frame.
    source, imported = nib.load(input_path), nib.load(tree / "mri/orig/001.mgz")
    affine_error = float(np.abs(source.affine - imported.affine).max())
    if not np.array_equal(np.asarray(source.dataobj), np.asarray(imported.dataobj)) or affine_error > 1e-5:
        raise SystemExit("recon-all's imported volume is not the input T1")

    directory = config["source_directory"]
    for name in subject_files(config):
        (directory / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(tree / name, directory / name)
    (directory / LOG).parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(log_path, directory / LOG)
    write_record(config, commands, stamp, hours, affine_error, args.freesurfer)
    print(f"{subject}: reconstructed in {hours:.2f} h")


def write_record(config, commands, stamp, hours, affine_error, freesurfer):
    anatomy, settings = config["anatomy"], config["anatomy"]["reconstruction"]
    directory = config["source_directory"]
    orig = nib.load(directory / "mri/orig.mgz")
    present = set(np.unique(np.asarray(nib.load(directory / "mri/aseg.mgz").dataobj)).tolist())
    absent = [f"{name} ({label})" for label, name in OPTIONAL_ASEG.items() if label not in present]
    limitations = list(settings.get("limitations", []))
    if absent:
        limitations.append(f"This FreeSurfer aseg contains no {', '.join(absent)} labels; "
                           "those coarse aseg regions are not exported.")
    write_json(directory / settings["provenance"], {
        "status": "complete",
        "subject": anatomy["subject"],
        "source": anatomy["source_url"],
        "input": settings["input"],
        "input_sha256": settings["input_sha256"],
        "freesurfer_build": stamp,
        "threads": settings["threads"],
        "commands": commands,
        "runtime": {
            (path.relative_to(ROOT) if path.is_relative_to(ROOT) else path).as_posix(): sha256(path)
            for path in (RUNTIME / "run_patched.py", RUNTIME / "conv3d_slices.py",
                         freesurfer / "bin/recon-all", freesurfer / "python/scripts/mri_synthstrip")
        },
        "synthstrip_runtime": "Sliced CPU convolution; same products, different summation order. "
                              "No model or input changes.",
        "scanner_ras_to_surface_ras": (orig.header.get_vox2ras_tkr() @ np.linalg.inv(orig.affine)).tolist(),
        "coordinate_method": "Exact FreeSurfer orig.mgz header transform; no anatomical registration.",
        "limitations": limitations,
        "completed_at": datetime.datetime.now().astimezone().isoformat(timespec="seconds"),
        "exit_code": 0,
        "runtime_hours": round(hours, 3),
        "output_sha256": {name: sha256(directory / name) for name in subject_files(config)},
        "log": {"path": LOG, "sha256": sha256(directory / LOG)},
        "raw_import": {"voxel_values": "exact", "maximum_affine_error_mm": affine_error},
    })


if __name__ == "__main__":
    main()
