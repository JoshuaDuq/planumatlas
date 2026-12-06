"""Write mgh.json: small FreeSurfer MGH volumes with the grid and values nibabel reads from each.

Run from the repository root:
.venv/bin/python -I web/test/fixtures/user-scan/make-mgh.py
"""

import base64
import gzip
import io
import json
from pathlib import Path

import nibabel as nib
import numpy as np

SHAPE = (3, 4, 5)


def tilted():
    """A voxel-to-world matrix with unequal voxels, a rotation about two axes and an offset."""
    a, b = np.deg2rad(11), np.deg2rad(-7)
    about_x = np.array([[1, 0, 0], [0, np.cos(a), -np.sin(a)], [0, np.sin(a), np.cos(a)]])
    about_z = np.array([[np.cos(b), -np.sin(b), 0], [np.sin(b), np.cos(b), 0], [0, 0, 1]])
    affine = np.eye(4)
    affine[:3, :3] = about_z @ about_x @ np.diag([1.2, 0.9, 1.1])
    affine[:3, 3] = [-17.5, 8.25, 31]
    return affine


def values(dtype):
    """Distinct values that fill the type's range, so a wrong byte order or sign shows."""
    count = int(np.prod(SHAPE))
    if dtype == np.float32:
        return (np.linspace(-1.5e3, 2.5e3, count) + 0.125).astype(dtype).reshape(SHAPE, order="F")
    info = np.iinfo(dtype)
    return np.linspace(info.min, info.max, count).astype(dtype).reshape(SHAPE, order="F")


def written(dtype, affine):
    """The bytes of an uncompressed .mgh as nibabel writes it, with its footer."""
    stream = io.BytesIO()
    image = nib.MGHImage(values(dtype), affine)
    image.set_data_dtype(dtype)
    image.to_file_map({"image": nib.FileHolder(fileobj=stream)})
    return stream.getvalue()


def record(name, raw, compress):
    """One case: the file, and the shape, affine and values nibabel reads from it."""
    image = nib.MGHImage.from_bytes(raw)
    assert image.get_data_dtype().newbyteorder("=") == np.dtype(name.split(",")[0]), name
    stored = gzip.compress(raw, mtime=0) if compress else raw
    return {
        "name": name,
        "file": base64.b64encode(stored).decode("ascii"),
        # goodRASFlag: whether the header states the grid, or leaves it to the program reading it.
        "placed": int.from_bytes(raw[28:30], "big") != 0,
        "shape": [int(size) for size in image.shape],
        "affine": image.affine.tolist(),
        # x fastest, the order the viewer reads a volume in.
        "values": np.asarray(image.dataobj).ravel(order="F").astype(float).tolist(),
    }


def without_orientation(raw):
    """The same file with goodRASFlag cleared: it states no grid."""
    out = bytearray(raw)
    out[28:30] = (0).to_bytes(2, "big")
    return bytes(out)


def main():
    cases = [
        record("int16, tilted, gzipped", written(np.int16, tilted()), True),
        record("float32, tilted", written(np.float32, tilted()), False),
        record("uint8, gzipped", written(np.uint8, tilted()), True),
        record("int32", written(np.int32, tilted()), False),
        record("uint16", written(np.uint16, tilted()), False),
        record("int16, no grid stated, gzipped", without_orientation(written(np.int16, tilted())), True),
    ]
    target = Path(__file__).with_name("mgh.json")
    with target.open("w", encoding="utf-8", newline="\n") as stream:
        json.dump({"nibabel": nib.__version__, "cases": cases}, stream, indent=1)
        stream.write("\n")


if __name__ == "__main__":
    main()
