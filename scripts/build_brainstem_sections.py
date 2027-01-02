"""Build the brainstem sections the region sheet shows: one donor's half brainstem at set levels.

NextBrain's donors carry nuclei Planum does not draw in 3D, among them the cranial nerve nuclei.
config/brainstem-sections.yaml lists the levels from midbrain to medulla and, for each, where the
literature puts its structures.

1. Selection. In each donor, the section where a level's `anchors` are largest, among those that
   hold every structure of the level on stained tissue and agree with a neighbouring section.
2. Order. The structures' centroids must stand as the level's `order` says. The donor that passes
   the most levels gives them all.
3. Others. On those sections, the other structures the level names in `also` are held to the same
   thresholds and to relations of their own.
4. Plate. The high-resolution section (about 7.9 µm), anterior up, with an outline per structure. The
   outlines are drawn from the 0.1 mm label maps that steps 1 to 3 read: the
   high-resolution label maps of some sections sit up to 4 mm off their own tissue.

Outputs: public/histology/nextbrain-brainstem/{index.json, <level>.json, <level>.webp} and
data/brainstem-sections.json, which records every donor's result at every level.
"""

import sys
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import yaml
from PIL import Image
from scipy import ndimage
from skimage import measure, morphology

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import build_donor_sections as donor_sections
from brain_model.sources import ROOT, write_json

DEFINITION = ROOT / "config/brainstem-sections.yaml"
OUTPUT = ROOT / "public/histology/nextbrain-brainstem"
FACTS = ROOT / "data/brainstem-sections.json"
RELATIONS = {"lateral": (0, 1), "medial": (0, -1), "anterior": (1, 1), "posterior": (1, -1)}


def read_definition(path=DEFINITION):
    definition = yaml.safe_load(path.read_text(encoding="utf-8"))
    structures = definition["structures"]
    codes = [code for parts in structures.values() for code in parts]
    if len(set(codes)) != len(codes):
        raise ValueError("A code belongs to two structures")
    for level in definition["levels"]:
        listed = {*level["anchors"], *level["needs"]}
        if not listed <= set(structures):
            raise ValueError(f"{level['id']}: unknown structure {sorted(listed - set(structures))}")
        also = {first for first, *_ in level.setdefault("also", [])}
        for relations, known in ((level["order"], listed), (level["also"], set(structures))):
            for first, relation, second, _ in relations:
                beside = second if relation == "between" else [second]
                if relation not in (*RELATIONS, "between") or not {first, *beside} <= known:
                    raise ValueError(f"{level['id']}: {first} {relation} {second}")
        if also & listed:
            raise ValueError(f"{level['id']}: {sorted(also & listed)} already belong to the level")
    ids = {level["id"] for level in definition["levels"]}
    if not set(definition["regions"].values()) <= ids:
        raise ValueError(f"Unknown level in regions: {sorted(set(definition['regions'].values()) - ids)}")
    return definition


def centroids(labels, structures, mm, D, side):
    """Each structure's centroid as (lateral, anterior) mm, lateral being away from the midline."""
    outward = 1 if side == "right" else -1
    found = {}
    for name, codes in structures.items():
        points = np.argwhere(np.isin(labels, codes))
        if len(points):
            right, down = points.mean(0) * mm @ np.linalg.inv(D).T
            found[name] = np.array([right * outward, -down])
    return found


def failures(order, at, margin):
    """The relations of `order` that the centroids `at` do not show by more than `margin`."""
    failed = []
    for first, relation, second, _ in order:
        if relation == "between":
            start, end = (at[name] for name in second)
            along = (at[first] - start) @ (end - start) / np.linalg.norm(end - start)
            clear = min(along, np.linalg.norm(end - start) - along)
        else:
            axis, sign = RELATIONS[relation]
            clear = sign * (at[first] - at[second])[axis]
        if clear <= margin:
            failed.append(f"{first} {relation} {second}: {clear:.2f} mm")
    return failed


def sections(base):
    """The brainstem blocks' 0.1 mm label maps with their shares on stained tissue."""
    with open(base / "block2slab_mapping.csv", encoding="utf-8") as handle:
        blocks = dict(line.strip().split(",") for line in handle.readlines()[1:])
    for block in sorted(int(number) for number, name in blocks.items() if name.startswith("B")):
        maps = {int(path.stem.split("_")[1]): np.load(path)["data"]
                for path in (base / f"histology/{block:02d}/slices_labels_npz").glob("slice_*.npz")}
        for section, labels in sorted(maps.items()):
            image = base / f"histology/{block:02d}/slices_LFB/slice_{section:02d}.jpg"
            if not image.exists():
                continue
            rgb = np.asarray(Image.open(image).convert("RGB"))
            if rgb.shape[:2] == labels.shape and labels.any():
                beside = [maps[n] for n in (section - 1, section + 1) if n in maps]
                yield block, section, labels, donor_sections.tissue_mask(rgb), beside


def choose(case, commit, side, definition):
    """The section of one donor that stands for each level, with its order's failures."""
    base = donor_sections.repository(case, commit)
    selection, structures = definition["selection"], definition["structures"]
    held = []
    for block, section, labels, tissue, beside in sections(base):
        codes = np.unique(labels[labels > 0])
        px = dict(zip(codes, ndimage.sum_labels(np.ones(labels.shape), labels, codes)))
        on = dict(zip(codes, ndimage.sum_labels(tissue, labels, codes)))
        whole = sum(on.values()) / sum(px.values()) >= selection["min_section_on_tissue"]
        area = {name: sum(on.get(c, 0) for c in parts) for name, parts in structures.items()}
        share = {name: area[name] / max(1, sum(px.get(c, 0) for c in parts)) for name, parts in structures.items()}
        held.append((block, section, labels, beside, whole, area, share))
    largest = {name: max(h[5][name] for h in held) for name in structures}
    floor = selection["min_area_mm2"] / donor_sections.LOW_RES_MM ** 2
    affine = donor_sections.mri_affine(case, commit)
    chosen = {}
    for level in definition["levels"]:
        listed = [*level["anchors"], *level["needs"]]
        ranked = []
        for block, section, labels, beside, whole, area, share in held:
            if whole and all(area[n] >= floor and share[n] >= selection["min_on_tissue"] for n in listed):
                score = np.exp(np.mean([np.log(area[n] / largest[n]) for n in level["anchors"]]))
                ranked.append((float(score), block, section, labels, beside))
        ranked.sort(key=lambda r: -r[0])
        for score, block, section, labels, beside in ranked:
            agreement = min(donor_sections.neighbour_agreement(labels, beside, structures[n], selection) for n in listed)
            if agreement >= selection["min_neighbour_agreement"]:
                mm, D = donor_sections.display_frame(
                    np.loadtxt(base / f"histology/{block:02d}/matrix.txt"), affine, "axial")
                at = centroids(labels, structures, mm, D, side)
                chosen[level["id"]] = {
                    "block": block, "section": section, "score": round(score, 3), "candidates": len(ranked),
                    "neighbour_agreement": round(agreement, 2),
                    "failed": failures(level["order"], at, definition["order"]["margin_mm"])}
                break
    return chosen


def others(level, labels, tissue, beside, at, definition):
    """The section's other structures that pass every check, and why each of the rest does not."""
    selection, drawn, refused = definition["selection"], [], {}
    for name in at:
        if name in (*level["anchors"], *level["needs"]):
            continue
        codes = definition["structures"][name]
        mask = np.isin(labels, codes)
        area = float((mask & tissue).sum()) * donor_sections.LOW_RES_MM ** 2
        share = (mask & tissue).sum() / mask.sum()
        agreement = donor_sections.neighbour_agreement(labels, beside, codes, selection)
        relations = [relation for relation in level["also"] if relation[0] == name]
        reasons = []
        if area < selection["min_area_mm2"]:
            reasons.append(f"{area:.2f} mm²")
        if share < selection["min_on_tissue"]:
            reasons.append(f"on tissue {share:.2f}")
        if agreement < selection["min_neighbour_agreement"]:
            reasons.append(f"neighbour agreement {agreement:.2f}")
        if not relations:
            reasons.append("no relation in the source")
        reasons += failures(relations, at, definition["order"]["margin_mm"])
        if reasons:
            refused[name] = ", ".join(reasons)
        else:
            drawn.append(name)
    return drawn, refused


def choose_all(definition):
    donors = donor_sections.read_definition()["source"]["donors"]
    with ProcessPoolExecutor(max_workers=4) as pool:
        jobs = {case: pool.submit(choose, case, donors[case]["commit"], donors[case]["side"], definition)
                for case in definition["cases"]}
        return {case: job.result() for case, job in jobs.items()}


def donor_of(results, min_levels):
    """The donor that passes the most levels, and those levels; None when it passes too few."""
    passed = {case: [level for level, found in chosen.items() if not found["failed"]]
              for case, chosen in results.items()}
    case = max(passed, key=lambda name: len(passed[name]))
    return (case, passed[case]) if len(passed[case]) >= min_levels else (None, [])


def outline(mask, to_output, blur, min_pixels):
    """A 0.1 mm mask's contour as an SVG path: its pixel steps smoothed away, and no island or hole
    under `min_pixels`."""
    mask = morphology.remove_small_objects(mask, max_size=min_pixels - 1)
    mask = morphology.remove_small_holes(mask, max_size=min_pixels - 1)
    smooth = ndimage.gaussian_filter(np.pad(mask, 4).astype(float), blur)
    parts = []
    for contour in measure.find_contours(smooth, 0.5):
        xy = measure.approximate_polygon(to_output(contour - 4), 0.6)
        if len(xy) >= 4:
            parts.append("M" + "L".join(f"{x:.1f},{y:.1f}" for x, y in xy) + "Z")
    return "".join(parts)


def plate(image, tissue_low, labels, structures, to_high, mm, D, config):
    """One section turned anterior up on a square that holds its tissue, with an outline per structure.

    `to_high` maps (row, column) of the 0.1 mm label map to (row, column) of `image`.
    """
    size, D_inv = config["pixels"], np.linalg.inv(D)
    step = 4
    tissue = donor_sections.tissue_mask(np.asarray(image.reduce(step)))
    pieces, count = ndimage.label(tissue)
    sizes = ndimage.sum_labels(tissue, pieces, range(1, count + 1))
    main = np.argwhere(pieces == 1 + int(np.argmax(sizes))) + 0.5
    shown = main * step * mm @ D_inv.T
    lo, hi = shown.min(0), shown.max(0)
    field = float((hi - lo).max()) * config["field_factor"]
    centre, scale = D @ ((lo + hi) / 2), field / size
    # Output (x right, y down) -> image (row, column), pixel centres at .5.
    A = D * scale / mm
    o = centre / mm - A @ np.array([size / 2, size / 2])
    reduce_by = max(1, int(scale / mm / 1.5))
    small, B, b = image.reduce(reduce_by), A / reduce_by, o / reduce_by
    picture = small.transform((size, size), Image.AFFINE, (B[1, 0], B[1, 1], b[1], B[0, 0], B[0, 1], b[0]),
                              resample=Image.BICUBIC, fillcolor=(0, 0, 0))

    def to_output(points):
        return (to_high(points) + 0.5 - o) @ np.linalg.inv(A).T

    # Where the transform puts each output pixel in the 0.1 mm map.
    corner = to_output(np.zeros((1, 2)))[0]
    back = np.linalg.inv(np.stack([to_output(np.array([[1.0, 0]]))[0] - corner,
                                   to_output(np.array([[0, 1.0]]))[0] - corner], 1))
    y, x = np.mgrid[0:size, 0:size] + 0.5
    rows, columns = np.round(np.einsum("ij,jyx->iyx", back, np.stack([x - corner[0], y - corner[1]]))).astype(int)
    inside = (rows >= 0) & (columns >= 0) & (rows < labels.shape[0]) & (columns < labels.shape[1])

    def on_plate(mask):
        placed = np.zeros((size, size), bool)
        placed[inside] = mask[rows[inside], columns[inside]]
        return placed

    # A 0.1 mm pixel's area on the plate. The shares are of the whole label and the whole section, so
    # what falls outside the plate counts against them.
    area = 1 / abs(np.linalg.det(back))
    stained = donor_sections.tissue_mask(np.asarray(picture))
    same = 2 * (on_plate(tissue_low) & stained).sum() / (tissue_low.sum() * area + stained.sum())
    if same < config["min_tissue_dice"]:
        raise ValueError(f"the two resolutions' tissue overlaps by {same:.2f}")
    drawn, evidence = [], {"tissue_dice": round(float(same), 3), "structures": {}, "not_drawn": {}}
    for name, codes in structures.items():
        mask = np.isin(labels, codes)
        path = outline(mask, to_output, config["outline_blur_px"], config["min_piece_px"])
        placed, filled = on_plate(mask), donor_sections.path_fill(path, size)
        overlap = (placed & filled).sum() / (placed | filled).sum()
        share = (placed & stained).sum() / (mask.sum() * area)
        if overlap < config["min_outline_iou"] or share < config["min_on_tissue"]:
            evidence["not_drawn"][name] = f"outline IoU {overlap:.2f}, on tissue {share:.2f}"
            continue
        # The number stands inside the structure, at the point farthest from its border.
        depth = ndimage.distance_transform_edt(np.pad(placed, 1))[1:-1, 1:-1]
        at_y, at_x = np.unravel_index(int(np.argmax(depth)), depth.shape)
        drawn.append({"id": name, "outline": path, "at": [int(at_x), int(at_y)]})
        evidence["structures"][name] = {"area_mm2": round(float(mask.sum()) * donor_sections.LOW_RES_MM ** 2, 2),
                                        "outline_iou": round(float(overlap), 3), "on_tissue": round(float(share), 3)}
    return picture, drawn, field, evidence


def build_level(level, found, case, donor, definition):
    """Write one level's plate and return its evidence."""
    base, commit = donor_sections.repository(case, donor["commit"]), donor["commit"]
    block, section, config = found["block"], found["section"], definition["plate"]
    low, high = base / f"histology/{block:02d}", f"histology_hr/{block:02d}"
    labels = np.load(low / f"slices_labels_npz/slice_{section:02d}.npz")["data"]
    with Image.open(low / f"slices_LFB/slice_{section:02d}.jpg") as opened:
        tissue_low = donor_sections.tissue_mask(np.asarray(opened.convert("RGB")))
    image = Image.open(donor_sections.raw(case, commit, f"{high}/slices_LFB/slice_{section:02d}.webp")).convert("RGB")
    matrix = np.loadtxt(donor_sections.raw(case, commit, f"{high}/matrix.txt"))
    mm, D = donor_sections.display_frame(matrix, donor_sections.mri_affine(case, commit), "axial")
    low_matrix = np.loadtxt(low / "matrix.txt")
    across = np.linalg.inv(matrix) @ low_matrix

    def to_high(points):
        full = np.column_stack([points, np.full(len(points), section), np.ones(len(points))])
        return (full @ across.T)[:, :2]

    maps = [low / f"slices_labels_npz/slice_{number:02d}.npz" for number in (section - 1, section + 1)]
    beside = [np.load(path)["data"] for path in maps if path.exists()]
    at = centroids(labels, definition["structures"],
                   *donor_sections.display_frame(low_matrix, donor_sections.mri_affine(case, commit), "axial"),
                   donor["side"])
    also, refused = others(level, labels, tissue_low, beside, at, definition)
    shown = {name: definition["structures"][name] for name in (*level["anchors"], *level["needs"], *also)}
    picture, drawn, field, evidence = plate(image, tissue_low, labels, shown, to_high, mm, D, config)
    evidence["not_drawn"].update(refused)
    if lost := set(level["anchors"]) & set(evidence["not_drawn"]):
        raise ValueError(f"{level['id']}: {', '.join(f'{name} {evidence['not_drawn'][name]}' for name in sorted(lost))}")
    # Numbered as they are read: from the front of the brainstem to the back.
    drawn.sort(key=lambda structure: structure["at"][1])
    picture.save(OUTPUT / f"{level['id']}.webp", "WEBP", quality=config["webp_quality"], method=6)
    write_json(OUTPUT / f"{level['id']}.json", {
        "donor": donor["number"], "case": case, "side": donor["side"], "block": block, "section": section,
        "pixels": config["pixels"], "field_mm": round(field, 3), "structures": drawn})
    return {**evidence, "sha256": donor_sections.checksums(OUTPUT, level["id"])}


def main():
    definition = read_definition()
    donors = donor_sections.read_definition()["source"]["donors"]
    results = choose_all(definition)
    case, passed = donor_of(results, definition["order"]["min_levels"])
    if case is None:
        raise SystemExit(f"No donor passes {definition['order']['min_levels']} levels: nothing is published")
    OUTPUT.mkdir(parents=True, exist_ok=True)
    levels = [level for level in definition["levels"] if level["id"] in passed]
    plates = {level["id"]: build_level(level, results[case][level["id"]], case, donors[case], definition)
              for level in levels}
    write_json(OUTPUT / "index.json", {"levels": list(plates), "regions": {
        region: level for region, level in definition["regions"].items() if level in plates}})
    kept = {"index.json", *(f"{level}{suffix}" for level in plates for suffix in (".json", ".webp"))}
    for stale in OUTPUT.iterdir():
        if stale.name not in kept:
            stale.unlink()
    write_json(FACTS, {
        "order": definition["order"], "donor": case, "plates": plates,
        "donors": {name: {level["id"]: chosen.get(level["id"]) for level in definition["levels"]}
                   for name, chosen in results.items()}})
    for name, chosen in results.items():
        print(f"{name}: {sum(not found['failed'] for found in chosen.values())} of {len(definition['levels'])} levels")
    print(f"{case} gives {len(plates)} plates: {', '.join(plates)}")


if __name__ == "__main__":
    main()
