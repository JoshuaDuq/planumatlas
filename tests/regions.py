"""Synthetic HCP-MMP areas and the regions read from the published CDMD manifest."""

import json

from brain_model.layers import cab_np
from brain_model.sources import ROOT


def hcp_region(hemisphere, label, name, kind="cortex"):
    return {"id": f"hcp-mmp:{hemisphere}:{label}", "atlas": "hcp-mmp",
            "hemisphere": hemisphere, "source_name": name, "kind": kind}


def hcp_regions():
    """Every area in both hemispheres, named as the HCP-MMP annotation names them."""
    areas, _ = cab_np.read_label_key()
    return [hcp_region(side, index, name) for index, (side, name) in enumerate(areas, start=1)]


def published_regions():
    return json.loads((ROOT / "public/models/cdmd/manifest.json").read_text(encoding="utf-8"))["regions"]
