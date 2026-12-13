"""Grid and value checks for atlas volumes registered with SynthMorph."""

import nibabel as nib
import numpy as np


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
