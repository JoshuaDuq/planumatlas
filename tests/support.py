"""Readers shared by test modules, kept out of the product code they check."""

import gzip
import shutil

import numpy as np

from brain_model.labels.volumes import place_crop


def link_fixture(source, destination):
    """Share read-only inputs, copying on Windows without symlink privileges."""
    directory = source.is_dir()
    try:
        destination.symlink_to(source, target_is_directory=directory)
    except OSError as error:
        if getattr(error, "winerror", None) != 1314:
            raise
        if directory:
            shutil.copytree(source, destination)
        else:
            shutil.copyfile(source, destination)


def read_published(record, path, shape=None):
    payload = gzip.decompress(path.read_bytes())
    data = np.frombuffer(payload, dtype=record["dtype"]).reshape(
        record["shape"], order=record["order"]
    )
    return place_crop(record, data, shape)
