"""Build the donor sections the region sheet shows for NextBrain labels.

Each plate is a Luxol fast blue section from one of NextBrain's five donor hemispheres, cropped
around one label, with that donor's own label as an outline. The UCL BrainAtlas repositories hold
the sections registered to each donor's MRI with their label maps in the same frame
(config/donor-sections.yaml pins one commit per donor).

1. Correspondence. Planum segments with NextBrain's simplified atlas, the donors' labels follow the
   full protocol, and the two share codes. The Dice of each code between the full atlas's argmax
   (UCL RDR, CC0) and the simplified atlas's priors' argmax on their shared grid keeps the codes
   that name the same region in both.
2. Index. For every section (0.1 mm) and label: its area, its area on stained tissue, and how much
   of its border meets bare slide.
3. Selection. The widest qualifying cut over all donors that a neighbouring section agrees with
   (config `selection`).
4. Plate. The high-resolution section (about 7.9 µm) is cropped around the label, turned so that
   superior (or anterior, on axial blocks) is up, and written as WebP with the outline as a path.

Outputs: public/histology/nextbrain-donors/{index.json, <code>.json, <code>.webp} and
data/donor-sections.json, which records the correspondence and each plate's evidence.
"""

import argparse
import collections
import csv
import io
import json
import os
import re
import subprocess
import sys
import urllib.request
import zipfile
import zlib
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import nibabel as nib
import numpy as np
import scipy.sparse as sp
import yaml
from PIL import Image, ImageDraw
from scipy import ndimage
from skimage import measure

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from brain_model.sources import ROOT, sha256, tree_sha256, write_json
from segment_nextbrain import ATLAS

Image.MAX_IMAGE_PIXELS = None

DEFINITION = ROOT / "config/donor-sections.yaml"
CACHE = ROOT / "data/cache/nextbrain-donor-sections"
# Git checkouts stay on the internal disk: macOS writes `._` files beside pack indexes on exFAT.
CHECKOUTS = ROOT / "data/cache/nextbrain-donor-checkouts"
# FreeSurfer 8.2 names the simplified atlas's label_NNN.npz files in this order.
SIMPLIFIED_NAMES = "python/packages/ERC_bayesian_segmentation/data_simplified/atlas_names_and_labels.yaml"
SIMPLIFIED_NAMES_SHA256 = "94542ec3128d0a5c6408c642e39977a932618211a9fc4317ccf2b2602ff771f0"
PLANUM_LUT = ROOT / "data/nextbrain-cdmd/nextbrain-lut.txt"
# NextBrain labels Planum draws as one (`nextbrain.merged_labels`), where the model merges any.
MODEL = ROOT / "config/model.yaml"
OUTPUT = ROOT / "public/histology/nextbrain-donors"
FACTS = ROOT / "data/donor-sections.json"
LOW_RES_MM = 0.1
SPARSE = ("/{case}/histology/*/slices_labels_npz/*", "/{case}/histology/*/slices_LFB/*",
          "/{case}/histology/*/matrix.txt", "/{case}/block2slab_mapping.csv",
          "/{case}/histologyDimensionsKey.json")
DISPLAY_AXES = {  # array orientation -> (right, up) in RAS
    "coronal": ((1, 0, 0), (0, 0, 1)),
    "axial": ((1, 0, 0), (0, 1, 0)),
    "sagittal": ((0, 1, 0), (0, 0, 1)),
}
MARKS = {"coronal": ("S", "R"), "axial": ("A", "R"), "sagittal": ("S", "A")}


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
    donors = definition["source"]["donors"]
    if sorted(d["number"] for d in donors.values()) != [1, 2, 3, 4, 5]:
        raise ValueError("Donors are numbered 1 to 5")
    if any(not re.fullmatch(r"[0-9a-f]{40}", d["commit"]) or d["side"] not in ("left", "right")
           for d in donors.values()):
        raise ValueError("Every donor needs a pinned commit and a side")
    selection = definition["selection"]
    if not (0 < selection["min_on_tissue"] <= 1 and 0 < selection["min_section_on_tissue"] <= 1
            and 0 <= selection["bare_border_floor"] < 1 and selection["min_area_mm2"] > 0
            and 0 < selection["min_piece_share"] <= 1 and 0 < selection["min_neighbour_agreement"] <= 1
            and selection["neighbour_margin_mm"] >= 0 and selection["max_label_offset_mm"] > 0):
        raise ValueError("Selection thresholds are out of range")
    if not 0 < definition["correspondence"]["min_same_code_dice"] <= 1:
        raise ValueError("The correspondence floor is a Dice")
    return definition


# Sources -----------------------------------------------------------------------------------------

class RangeFile(io.RawIOBase):
    """A remote file read by HTTP ranges, for single members of a large zip."""

    def __init__(self, url):
        self.url, self.pos = url, 0
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=0-0"})) as r:
            self.size = int(r.headers["Content-Range"].split("/")[1])

    def readable(self):
        return True

    def seekable(self):
        return True

    def tell(self):
        return self.pos

    def seek(self, offset, whence=0):
        self.pos = {0: offset, 1: self.pos + offset, 2: self.size + offset}[whence]
        return self.pos

    def readinto(self, buffer):
        if self.pos >= self.size or not len(buffer):
            return 0
        end = min(self.pos + len(buffer), self.size) - 1
        request = urllib.request.Request(self.url, headers={"Range": f"bytes={self.pos}-{end}"})
        with urllib.request.urlopen(request) as r:
            data = r.read()
        buffer[: len(data)] = data
        self.pos += len(data)
        return len(data)


def zip_member(url, member, digest):
    path = CACHE / "full-atlas" / Path(member).name
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        archive = zipfile.ZipFile(io.BufferedReader(RangeFile(url), buffer_size=1 << 22))
        path.write_bytes(archive.read(member))
    if sha256(path) != digest:
        raise SystemExit(f"{member} checksum mismatch")
    return path


def repository(case, commit):
    """A sparse checkout of one donor's low-resolution sections and label maps at its pinned commit."""
    path = CHECKOUTS / case
    url = f"https://github.com/UCL/BrainAtlas-{case}.git"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["git", "clone", "-q", "--filter=blob:none", "--no-checkout", url, str(path)], check=True)
        subprocess.run(["git", "-C", str(path), "sparse-checkout", "set", "--no-cone",
                        *[pattern.format(case=case) for pattern in SPARSE]], check=True)
        subprocess.run(["git", "-C", str(path), "checkout", "-q", commit], check=True)
    head = subprocess.run(["git", "-C", str(path), "rev-parse", "HEAD"], check=True,
                          capture_output=True, text=True).stdout.strip()
    if head != commit:
        raise SystemExit(f"{path} is at {head}, not the pinned {commit}")
    return path / case


def raw(case, commit, relative):
    """One file of a donor repository at its pinned commit, cached by commit."""
    path = CACHE / "raw" / case / commit / relative
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://raw.githubusercontent.com/UCL/BrainAtlas-{case}/{commit}/{case}/{relative}"
        with urllib.request.urlopen(url) as r:
            partial = path.with_name(f"{path.name}.{os.getpid()}.part")
            partial.write_bytes(r.read())
            partial.rename(path)
    return path


def mri_affine(case, commit):
    """The donor MRI's voxel-to-RAS affine, read from the head of its gzipped NIfTI."""
    path = CACHE / "raw" / case / commit / "mri_rotated/mri.nii.gz.head"
    if not path.exists():
        path.parent.mkdir(parents=True, exist_ok=True)
        url = f"https://raw.githubusercontent.com/UCL/BrainAtlas-{case}/{commit}/{case}/mri_rotated/mri.nii.gz"
        with urllib.request.urlopen(urllib.request.Request(url, headers={"Range": "bytes=0-65535"})) as r:
            partial = path.with_name(f"{path.name}.{os.getpid()}.part")
            partial.write_bytes(r.read())
            partial.rename(path)
    header = zlib.decompressobj(31).decompress(path.read_bytes())[:348]
    return nib.Nifti1Header.from_fileobj(io.BytesIO(header)).get_best_affine()


def planum_labels(path=PLANUM_LUT, model=MODEL):
    """Planum's NextBrain labels, each with the donors' codes it draws: itself, or a merge's parts."""
    codes = set()
    for line in path.read_text(encoding="utf-8").splitlines():
        fields = line.split()
        if fields and fields[0].isdigit() and 0 < int(fields[0]) < 10000:
            codes.add(int(fields[0]))
    labels = {code: (code,) for code in codes}
    for merge in yaml.safe_load(model.read_text(encoding="utf-8"))["nextbrain"].get("merged_labels", ()):
        parts = tuple(merge["labels"])
        if merge["label"] in labels or any(part not in labels for part in parts):
            raise ValueError(f"Merge {merge['label']} needs {parts} in the LUT and its own label free")
        for part in parts:
            del labels[part]
        labels[merge["label"]] = parts
    return dict(sorted(labels.items()))


def relabel(labels, groups):
    """A donor label map with each merge's parts under the merge's label."""
    merged = labels.astype(np.int32)
    for label, parts in groups.items():
        if len(parts) > 1:
            merged[np.isin(labels, parts)] = label
    return merged


# Correspondence ----------------------------------------------------------------------------------

def simplified_argmax(atlas_directory, names, shape):
    """The most likely label of each voxel of the simplified atlas's sparse priors."""
    labels = [int(i) for _, i in re.findall(r"^- (.+): (\d+)\s*$", names.read_text(encoding="utf-8"), re.MULTILINE)]
    voxels = int(np.prod(shape))
    best = np.zeros(voxels, np.float32)
    winner = np.zeros(voxels, np.int32)
    for k, label in enumerate(labels):
        prior = sp.load_npz(atlas_directory / f"label_{k + 1:03d}.npz").tocoo()
        if prior.shape != (voxels, 1):
            raise ValueError(f"label_{k + 1:03d}.npz has shape {prior.shape}, not ({voxels}, 1)")
        p = prior.data.astype(np.float32)
        better = p > best[prior.row]
        best[prior.row[better]] = p[better]
        winner[prior.row[better]] = label
    return winner.reshape(shape)


def cross_tabulation(full, simplified):
    """Voxel counts of each (full code, simplified code) pair on one grid."""
    if full.shape != simplified.shape:
        raise ValueError(f"Grids differ: {full.shape} vs {simplified.shape}")
    keep = (full > 0) | (simplified > 0)
    pairs, counts = np.unique(full[keep].astype(np.int64) * 100000 + simplified[keep], return_counts=True)
    return {(int(p // 100000), int(p % 100000)): int(c) for p, c in zip(pairs, counts)}


def group_dice(table, groups):
    """Each label's Dice between the two atlases, its parts taken together in both."""
    dice = {}
    for label, parts in groups.items():
        full = sum(c for (f, _), c in table.items() if f in parts)
        simplified = sum(c for (_, k), c in table.items() if k in parts)
        both = sum(c for (f, k), c in table.items() if f in parts and k in parts)
        dice[label] = 2 * both / (full + simplified) if full + simplified else 0.0
    return dice


# Index -------------------------------------------------------------------------------------------

def tissue_mask(rgb):
    """Stained tissue on a registered LFB section: neither the black mask nor bare white slide."""
    rgb = rgb.astype(np.int16)
    black = rgb.max(2) <= 20
    white = (rgb.min(2) > 220) & ((rgb[..., 2] - rgb[..., 0]) < 25)
    return ~black & ~white


def label_stats(labels, tissue):
    """Per label: pixels, pixels on tissue, border pixels, border pixels meeting bare slide."""
    codes = np.unique(labels[labels > 0])
    padded = np.pad(labels, 1, mode="edge")
    on = np.pad(tissue, 1, constant_values=False)
    neighbours = [padded[:-2, 1:-1], padded[2:, 1:-1], padded[1:-1, :-2], padded[1:-1, 2:]]
    tissue_neighbours = [on[:-2, 1:-1], on[2:, 1:-1], on[1:-1, :-2], on[1:-1, 2:]]
    border = (labels > 0) & np.any([n != labels for n in neighbours], axis=0)
    bare = border & (np.any([~t for t in tissue_neighbours], axis=0)
                     | np.any([n == 0 for n in neighbours], axis=0))
    ones = np.ones_like(labels, dtype=np.int64)
    return {int(code): (int(px), int(on_px), int(b), int(bb)) for code, px, on_px, b, bb in zip(
        codes, ndimage.sum_labels(ones, labels, codes), ndimage.sum_labels(tissue, labels, codes),
        ndimage.sum_labels(border, labels, codes), ndimage.sum_labels(bare, labels, codes))}


def index_sections(base, case, groups):
    """Every section's label statistics, with the section's share of labelled area on tissue."""
    with open(base / "block2slab_mapping.csv", encoding="utf-8") as handle:
        blocks = {int(r["BLOCK_NUM"]): r["BLOCK_NAME"].strip() for r in csv.DictReader(handle)}
    dims = json.loads((base / "histologyDimensionsKey.json").read_text(encoding="utf-8"))
    rows, skipped = [], []
    for npz in sorted((base / "histology").glob("*/slices_labels_npz/slice_*.npz")):
        block, section = int(npz.parts[-3]), int(npz.stem.split("_")[1])
        jpg = npz.parent.parent / "slices_LFB" / f"{npz.stem}.jpg"
        labels = relabel(np.load(npz)["data"], groups)
        if not jpg.exists():
            skipped.append(f"{case} {block} {section}: no LFB image")
            continue
        rgb = np.asarray(Image.open(jpg).convert("RGB"))
        if rgb.shape[:2] != labels.shape:
            skipped.append(f"{case} {block} {section}: LFB {rgb.shape[:2]} vs labels {labels.shape}")
            continue
        stats = label_stats(labels, tissue_mask(rgb))
        if not stats:
            continue
        integrity = sum(s[1] for s in stats.values()) / sum(s[0] for s in stats.values())
        for code, (px, on, border, bare) in stats.items():
            rows.append({"case": case, "block": block, "block_name": blocks[block],
                         "orientation": dims[str(block)]["orientation"], "section": section, "code": code,
                         "px": px, "on": on, "border": border, "bare": bare, "integrity": integrity})
    return rows, skipped


# Selection ---------------------------------------------------------------------------------------

def qualifying(rows, selection):
    """The sections where a label is whole, on intact tissue and at least the minimum area."""
    min_px = selection["min_area_mm2"] / LOW_RES_MM ** 2
    rows = [r for r in rows if r["on"] >= min_px and r["border"] > 0]
    if not rows:
        return []
    usual = max(selection["bare_border_floor"], float(np.median([r["bare"] / r["border"] for r in rows])))
    return [r for r in rows if r["on"] / r["px"] >= selection["min_on_tissue"]
            and r["bare"] / r["border"] <= usual and r["integrity"] >= selection["min_section_on_tissue"]]


def neighbour_agreement(labels, neighbours, parts, selection):
    """How far the sections beside this one confirm a label (`parts`).

    Each large piece of the label scores its share under the same label on the better neighbour,
    within the margin; the lowest piece counts, so one piece under a wrong label is enough to fail.
    """
    mask = np.isin(labels, parts)
    pieces, _ = ndimage.label(mask, np.ones((3, 3)))
    areas = np.bincount(pieces.ravel())[1:]
    grown = []
    for neighbour in neighbours:
        same = np.zeros_like(mask)
        rows, cols = np.minimum(mask.shape, neighbour.shape)
        same[:rows, :cols] = np.isin(neighbour[:rows, :cols], parts)
        steps = round(selection["neighbour_margin_mm"] / LOW_RES_MM)
        grown.append(ndimage.binary_dilation(same, iterations=steps) if steps else same)
    large = np.flatnonzero(areas >= selection["min_piece_share"] * areas.sum()) + 1
    return min(max((float(same[pieces == piece].mean()) for same in grown), default=0.0) for piece in large)


def section_agreement(base, row, parts, selection):
    """`neighbour_agreement` of one indexed section, read from its block's 0.1 mm label maps."""
    maps = base / f"histology/{row['block']:02d}/slices_labels_npz"
    beside = [maps / f"slice_{row['section'] + step:02d}.npz" for step in (-1, 1)]
    return neighbour_agreement(np.load(maps / f"slice_{row['section']:02d}.npz")["data"],
                               [np.load(path)["data"] for path in beside if path.exists()], parts, selection)


def label_offset(high, low, high_matrix, low_matrix, section):
    """How far apart the two resolutions' label maps put one label on a section, in mm.

    `high` is read at the pixels of `low`. The offset is the 95th percentile of the distances from
    one mask's border to the other's, the larger of the two directions.
    """
    pixels = np.indices(low.shape).reshape(2, -1)
    points = np.vstack([pixels, np.full(pixels.shape[1], section), np.ones(pixels.shape[1])])
    rows, columns = np.round(np.linalg.solve(high_matrix, low_matrix @ points)[:2]).astype(int)
    inside = (rows >= 0) & (columns >= 0) & (rows < high.shape[0]) & (columns < high.shape[1])
    placed = np.zeros(low.size, bool)
    placed[inside] = high[rows[inside], columns[inside]]
    placed = placed.reshape(low.shape)
    if not placed.any() or not low.any():
        return np.inf
    borders = [mask & ~ndimage.binary_erosion(mask) for mask in (placed, low)]
    to_placed, to_low = (ndimage.distance_transform_edt(~border) for border in borders)
    return LOW_RES_MM * float(max(np.percentile(to_low[borders[0]], 95), np.percentile(to_placed[borders[1]], 95)))


# Plate -------------------------------------------------------------------------------------------

def display_frame(matrix, affine, orientation):
    """The section's pixel size and the (right, down) display axes in its (row, column) frame.

    matrix.txt maps (row, column, section) of the block to MRI voxels; the MRI header maps those to RAS.
    """
    J = affine[:3, :3] @ matrix[:3, :3]
    rows, cols = J[:, 0], J[:, 1]
    mm = float(np.sqrt(np.linalg.norm(rows) * np.linalg.norm(cols)))
    Q = np.stack([rows, cols], 1) / mm
    right, up = (np.array(v, float) for v in DISPLAY_AXES[orientation])
    d_right = np.linalg.pinv(Q) @ right
    d_down = np.linalg.pinv(Q) @ -up
    d_right /= np.linalg.norm(d_right)
    d_down -= d_down @ d_right * d_right
    d_down /= np.linalg.norm(d_down)
    return mm, np.stack([d_right, d_down], 1)


def outline_path(mask, to_output, step, tolerance):
    """The mask's contours as one SVG path in output pixels."""
    parts = []
    small = mask[::step, ::step]
    for contour in measure.find_contours(np.pad(small, 1).astype(float), 0.5):
        if len(contour) < 6:
            continue
        xy = measure.approximate_polygon(to_output((contour - 1) * step), tolerance)
        if np.ptp(xy[:, 0]) < 2 and np.ptp(xy[:, 1]) < 2:
            continue
        parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in xy) + "Z")
    return "".join(parts)


def path_fill(path, size):
    """The area a path encloses under the even-odd rule, so a label's holes stay empty."""
    filled = np.zeros((size, size), bool)
    for part in path.split("M")[1:]:
        points = [tuple(map(float, p.split(","))) for p in part.rstrip("Z").split("L")]
        if len(points) >= 3:
            ring = Image.new("1", (size, size), 0)
            ImageDraw.Draw(ring).polygon(points, fill=1)
            filled ^= np.asarray(ring)
    return filled


def plate_window(tissue, lo, hi, field, plate_config):
    """The plate's square in display mm: its centre and side.

    The side shrinks to the tissue's extent around the label, never under what holds the label with
    `label_margin` of the side clear on each edge. The square then holds the most tissue it can with
    the label that far inside. `tissue` holds stained points in display mm.
    """
    extent = float((hi - lo).max())
    middle = (lo + hi) / 2
    near = tissue[np.all(np.abs(tissue - middle) <= field, axis=1)]
    if not len(near):
        raise ValueError("no stained tissue around the label")
    margin_share = plate_config["label_margin"]
    field = min(field, max(float(np.ptp(near, axis=0).max()), extent / (1 - 2 * margin_share)))
    cells = 120
    cell = field / cells
    base = middle - field
    counts, _, _ = np.histogram2d(near[:, 0], near[:, 1], bins=2 * cells,
                                  range=[[base[0], base[0] + 2 * field], [base[1], base[1] + 2 * field]])
    total = np.zeros((2 * cells + 1, 2 * cells + 1))
    total[1:, 1:] = counts.cumsum(0).cumsum(1)
    n = np.arange(cells + 1)
    held = (total[n[:, None] + cells, n[None, :] + cells] - total[n[:, None], n[None, :] + cells]
            - total[n[:, None] + cells, n[None, :]] + total[n[:, None], n[None, :]])
    # Square origins that keep the label inside, the margin clear of each edge.
    margin = margin_share * field
    first = np.ceil((hi + margin - field - base) / cell)
    last = np.floor((lo - margin - base) / cell)
    allowed = ((n[:, None] >= first[0]) & (n[:, None] <= last[0])
               & (n[None, :] >= first[1]) & (n[None, :] <= last[1]))
    if not allowed.any():
        raise ValueError("the label does not fit its plate")
    # The most tissue; among equals, the square nearest the one centred on the label.
    off_centre = np.hypot(n[:, None] - cells / 2, n[None, :] - cells / 2)
    score = np.where(allowed, held - off_centre * 1e-9 * held.max(), -np.inf)
    i, j = np.unravel_index(np.argmax(score), score.shape)
    return base + np.array([i, j]) * cell + field / 2, field


def plate(image, labels, code, mm, D, plate_config):
    """Crop, turn and resample one section around a label; return the image and its outline."""
    size = plate_config["pixels"]
    mask = labels == code
    if not mask.any():
        raise ValueError(f"label {code} is absent from the high-resolution labels")
    D_inv = np.linalg.inv(D)
    shown = (np.argwhere(mask) * mm) @ D_inv.T
    lo, hi = shown.min(0), shown.max(0)
    field = max(float((hi - lo).max()) * plate_config["field_factor"], plate_config["min_field_mm"])
    step = max(1, int(field / 240 / mm))
    stained = tissue_mask(np.asarray(image.reduce(step) if step > 1 else image))
    tissue = ((np.argwhere(stained) + 0.5) * step * mm) @ D_inv.T
    middle, field = plate_window(tissue, lo, hi, field, plate_config)
    centre = D @ middle
    scale = field / size
    reduce_by = max(1, int(scale / mm / 1.5))
    corners = np.array([centre + D @ (np.array(c) * field / 2) for c in ((-1, -1), (1, -1), (1, 1), (-1, 1))]) / mm
    r0, c0 = np.floor(corners.min(0)).astype(int) - 2
    r1, c1 = np.ceil(corners.max(0)).astype(int) + 2
    crop = Image.new("RGB", (c1 - c0, r1 - r0), (0, 0, 0))
    crop.paste(image.crop((max(c0, 0), max(r0, 0), min(c1, image.size[0]), min(r1, image.size[1]))),
               (max(c0, 0) - c0, max(r0, 0) - r0))
    if reduce_by > 1:
        crop = crop.reduce(reduce_by)
    # Output (x right, y down) -> crop (column, row).
    A = D * scale / (mm * reduce_by)
    o = (centre - D @ np.array([field / 2, field / 2])) / (mm * reduce_by) - np.array([r0, c0]) / reduce_by
    o = o + A @ np.array([0.5, 0.5]) - 0.5
    coefficients = (A[1, 0], A[1, 1], o[1], A[0, 0], A[0, 1], o[0])
    picture = crop.transform((size, size), Image.AFFINE, coefficients, resample=Image.BICUBIC, fillcolor=(0, 0, 0))

    def to_output(points):  # (row, column) pixels -> (x, y) output pixels
        return (points * mm - centre) @ D_inv.T / scale + size / 2

    path = outline_path(mask, to_output, max(1, int(scale / mm / 2)), 0.6)
    # The outline must lie where the same transform puts the label, and the label on stained tissue.
    label_crop = Image.new("L", (c1 - c0, r1 - r0), 0)
    label_crop.paste(Image.fromarray((mask * 255).astype(np.uint8)).crop(
        (max(c0, 0), max(r0, 0), min(c1, image.size[0]), min(r1, image.size[1]))), (max(c0, 0) - c0, max(r0, 0) - r0))
    if reduce_by > 1:
        label_crop = label_crop.reduce(reduce_by)
    placed = np.asarray(label_crop.transform((size, size), Image.AFFINE, coefficients, resample=Image.NEAREST)) > 127
    filled = path_fill(path, size)
    overlap = (placed & filled).sum() / max(1, (placed | filled).sum())
    on_tissue = tissue_mask(np.asarray(picture))[placed].mean()
    if overlap < 0.85 or on_tissue < 0.9:
        raise ValueError(f"label {code}: outline IoU {overlap:.2f}, on tissue {on_tissue:.2f}")
    return picture, path, field, float(overlap)


def checksums(folder, name):
    """The sha256 of a plate's image and record, so files of different builds cannot pass as one plate."""
    return {suffix: sha256(folder / f"{name}.{suffix}") for suffix in ("webp", "json")}


def render_label(code, parts, candidates, donors, bases, selection, plate_config):
    """The plate of the first candidate section that its neighbours, and its own files, agree with.

    The donors' high-resolution label maps of some sections are shifted or transposed against their
    own tissue; the 0.1 mm map of the same section is not, and tells them apart.
    """
    found = {"plate": None, "skipped": []}
    for row in candidates:
        agreement = section_agreement(bases[row["case"]], row, parts, selection)
        if agreement < selection["min_neighbour_agreement"]:
            found["skipped"].append(f"{row['case']} block {row['block']} section {row['section']}: "
                                    f"neighbour agreement {agreement:.2f}")
            continue
        case, commit = row["case"], donors[row["case"]]["commit"]
        stem = f"histology_hr/{row['block']:02d}"
        labels = relabel(np.load(raw(case, commit, f"{stem}/slices_labels_npz/slice_{row['section']:02d}.npz"))["data"],
                         {code: parts})
        image = Image.open(raw(case, commit, f"{stem}/slices_LFB/slice_{row['section']:02d}.webp")).convert("RGB")
        # The image is often a pixel wider or taller than its labels (rounding at the far edges).
        if abs(image.size[1] - labels.shape[0]) > 2 or abs(image.size[0] - labels.shape[1]) > 2:
            found["skipped"].append(f"{case} block {row['block']} section {row['section']}: image and labels differ in size")
            continue
        image = image.crop((0, 0, labels.shape[1], labels.shape[0]))
        matrix = np.loadtxt(raw(case, commit, f"{stem}/matrix.txt"))
        mm, D = display_frame(matrix, mri_affine(case, commit), row["orientation"])
        low = bases[case] / f"histology/{row['block']:02d}"
        try:
            picture, path, field, overlap = plate(image, labels, code, mm, D, plate_config)
            offset = label_offset(
                labels == code, np.isin(np.load(low / f"slices_labels_npz/slice_{row['section']:02d}.npz")["data"], parts),
                matrix, np.loadtxt(low / "matrix.txt"), row["section"])
            if offset > selection["max_label_offset_mm"]:
                raise ValueError(f"label {code}: {offset:.1f} mm from its place on the 0.1 mm label map")
        except ValueError as refused:  # the plate's own checks: the next widest section is tried
            found["skipped"].append(f"{case} block {row['block']} section {row['section']}: {refused}")
            continue
        picture.save(OUTPUT / f"{code}.webp", "WEBP", quality=plate_config["webp_quality"], method=6)
        up, right = MARKS[row["orientation"]]
        record = {
            "donor": donors[case]["number"], "case": case, "side": donors[case]["side"],
            "block": row["block"], "section": row["section"], "orientation": row["orientation"],
            "up": up, "right": right, "pixels": plate_config["pixels"],
            "field_mm": round(field, 3), "outline": path,
        }
        if len(parts) > 1:
            record["joins"] = list(parts)
        write_json(OUTPUT / f"{code}.json", record)
        found["plate"] = {"case": case, "block": row["block"], "block_name": row["block_name"],
                          "section": row["section"], "area_mm2": round(row["on"] * LOW_RES_MM ** 2, 2),
                          "outline_iou": round(overlap, 3), "neighbour_agreement": round(agreement, 2),
                          "label_offset_mm": round(offset, 2), "sha256": checksums(OUTPUT, code)}
        return record, found
    return None, found


def build(definition, args):
    source = definition["source"]
    donors = source["donors"]
    groups = planum_labels()
    codes = list(groups)

    print("correspondence", flush=True)
    full_atlas = definition["correspondence"]["full_atlas"]
    argmax = zip_member(full_atlas["url"], full_atlas["argmax"]["member"], full_atlas["argmax"]["sha256"])
    measured = CACHE / "cross-tabulation.json"
    inputs = {"argmax": full_atlas["argmax"]["sha256"], "simplified": ATLAS["tree_sha256"],
              "names": SIMPLIFIED_NAMES_SHA256}
    cached = json.loads(measured.read_text(encoding="utf-8")) if measured.exists() else {}
    if cached.get("inputs") == inputs:
        table = {tuple(map(int, k.split(","))): v for k, v in cached["table"].items()}
    else:
        full = np.asarray(nib.load(argmax).dataobj)[..., 0].astype(np.int32)
        names = args.freesurfer / SIMPLIFIED_NAMES
        if sha256(names) != SIMPLIFIED_NAMES_SHA256 or tree_sha256(ATLAS["path"]) != ATLAS["tree_sha256"]:
            raise SystemExit("The simplified atlas or its label order does not match the pinned FreeSurfer 8.2 copy")
        table = cross_tabulation(full, simplified_argmax(ATLAS["path"], names, full.shape))
        write_json(measured, {"inputs": inputs, "table": {f"{f},{k}": c for (f, k), c in table.items()}})
    dice = group_dice(table, groups)
    floor = definition["correspondence"]["min_same_code_dice"]

    print("index", flush=True)
    bases = {case: repository(case, donor["commit"]) for case, donor in donors.items()}
    indexed = CACHE / "section-index.json"
    commits = {case: donor["commit"] for case, donor in donors.items()}
    merged = {str(label): list(parts) for label, parts in groups.items() if len(parts) > 1}
    cached = json.loads(indexed.read_text(encoding="utf-8")) if indexed.exists() else None
    if cached and cached["commits"] == commits and cached.get("merged") == merged:
        rows, skipped = cached["rows"], cached["skipped"]
    else:
        rows, skipped = [], []
        for case in donors:
            found, missed = index_sections(bases[case], case, groups)
            rows += found
            skipped += missed
        indexed.write_text(json.dumps({"commits": commits, "merged": merged, "rows": rows, "skipped": skipped}), encoding="utf-8", newline="\n")
    by_code = collections.defaultdict(list)
    for row in rows:
        by_code[row["code"]].append(row)

    print("plates", flush=True)
    OUTPUT.mkdir(parents=True, exist_ok=True)
    reversed_blocks = definition["selection"]["reversed_blocks"]
    plates, facts, jobs = {}, {}, {}
    pool = ProcessPoolExecutor(max_workers=args.workers)
    for code in codes:
        record = {"same_code_dice": round(dice[code], 3), "donor_codes": list(groups[code])}
        candidates = sorted((r for r in qualifying(by_code.get(code, []), definition["selection"])
                             if r["block"] not in reversed_blocks.get(r["case"], [])), key=lambda r: -r["on"])
        record["qualifying_sections"] = len(candidates)
        record["donors"] = len({r["case"] for r in candidates})
        if dice[code] < floor:
            record["plate"] = None
            record["reason"] = "the donors' label under this code is another region in the full protocol"
        elif code in definition["withheld"]:
            record["plate"] = None
            record["reason"] = definition["withheld"][code]
        elif not candidates:
            record["plate"] = None
            record["reason"] = "no section qualifies"
        else:
            jobs[code] = pool.submit(render_label, code, groups[code], candidates, donors, bases,
                                     definition["selection"], definition["plate"])
        facts[code] = record
    for code, job in jobs.items():
        plate_record, found = job.result()
        facts[code].update(found)
        if not found["plate"]:
            facts[code]["reason"] = "every qualifying section was refused"
        if plate_record:
            plates[code] = plate_record
        print(code, found["plate"] and found["plate"]["case"], flush=True)
    pool.shutdown()

    for stale in OUTPUT.glob("*"):
        if stale.name != "index.json" and int(stale.stem) not in plates:
            stale.unlink()
    write_json(OUTPUT / "index.json", {"plates": {str(c): plates[c]["donor"] for c in sorted(plates)}})
    write_json(FACTS, {
        "source": {k: source[k] for k in ("citation", "doi", "dataset", "licence")} | {
            "repositories": {case: f"https://github.com/UCL/BrainAtlas-{case}/tree/{d['commit']}" for case, d in donors.items()}},
        "correspondence_floor": floor, "selection": definition["selection"], "skipped_sections": skipped,
        "labels": {str(c): facts[c] for c in codes},
    })
    print(f"{len(plates)} plates of {len(codes)} labels", flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    parser.add_argument("--freesurfer", type=Path,
                        default=Path(os.environ.get("FREESURFER_HOME", "/Applications/freesurfer/8.2.0")))
    parser.add_argument("--workers", type=int, default=6, help="plates rendered at once (about 1 GB each)")
    build(read_definition(), parser.parse_args())


if __name__ == "__main__":
    main()
