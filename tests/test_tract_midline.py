"""How far each catalog says a bundle of one side passes the midline, against its published streamlines."""
import gzip
import io
import json

import nibabel as nib
import numpy as np
import pytest
import yaml

from brain_model.sources import ROOT


@pytest.mark.parametrize("name", ["cdmd", "mni152"])
def test_the_catalog_gives_how_far_each_bundle_passes_the_midline(name):
    catalog = yaml.safe_load((ROOT / f"data/diffusion-{name}.yaml").read_text(encoding="utf-8"))
    published = ROOT / "public/diffusion"
    space = json.loads((published / catalog["reference_space"]).read_text(encoding="utf-8"))
    right, offset = np.array(space["scanner_ras_to_surface_ras"][0][:3]), space["scanner_ras_to_surface_ras"][0][3]
    for bundle in catalog["bundles"]:
        over = {"left": 1, "right": -1}.get(bundle["id"].rpartition("-")[2])
        if over is None:
            assert "past_midline_mm" not in bundle, bundle["id"]
            continue
        file = nib.streamlines.load(io.BytesIO(gzip.decompress((published / bundle["file"]).read_bytes())))
        furthest = float((over * (file.streamlines.get_data() @ right + offset)).max())
        # Rounded up to 0.1 mm, so no point lies past it; absent where the bundle keeps to its side.
        if furthest <= 0:
            assert "past_midline_mm" not in bundle, (bundle["id"], furthest)
        else:
            assert furthest <= bundle["past_midline_mm"] < furthest + 0.11, (bundle["id"], furthest)
