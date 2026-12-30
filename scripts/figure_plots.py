"""Plot panels and the synthetic overlay map for scripts/figures.mjs.

    uv run --no-project --with matplotlib==3.11.2 --with fonttools==4.68.0 --with brotli==1.2.1 \
        --with numpy==2.4.6 --with nibabel==5.4.2 --with scipy==1.18.1 \
        python -I scripts/figure_plots.py --out <directory> --dpi <dpi> <plot>:<width>x<height> ...

figures.mjs runs this itself. Each plot is drawn from the published files under public/ or, for a
user's scan, from the evaluations in data/, at the pixel size of its panel, and written as <plot>-light.png and <plot>-dark.png on a
transparent ground. `<name>=<path>` writes the synthetic map of that name instead. Text is Source
Sans 3 at 7 pt, lines are 0.5 pt, and series colours are from Wong (2011).
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = ROOT / "public" / "models" / "cdmd"
FONT = ROOT / "docs" / "_static" / "fonts" / "source-sans-3-latin-wght-normal.woff2"
INKS = {"light": "#000000", "dark": "#e6edf3"}
# Wong, B. Points of view: Color blindness. Nat. Methods 8, 441 (2011).
BLUE, ORANGE, GREEN = "#0072b2", "#e69f00", "#009e73"
DASHED = (0, (3, 2))
TEXT_PT = 7
STRUCTURES = ("caudate", "putamen", "thalamus", "hippocampus", "amygdala")


def published(name: str) -> dict:
    return json.loads((MODEL / name).read_text(encoding="utf-8"))


def evaluated(name: str) -> dict:
    return json.loads((ROOT / "data" / name).read_text(encoding="utf-8"))


def regular_font(directory: Path) -> Path:
    """Source Sans 3 at weight 400 as a TrueType file: Matplotlib reads neither WOFF2 nor axes."""
    from fontTools.ttLib import TTFont
    from fontTools.varLib import instancer

    font = instancer.instantiateVariableFont(TTFont(FONT), {"wght": 400})
    font.flavor = None
    path = directory / "source-sans-3-regular.ttf"
    font.save(path)
    return path


def axes(figure, ink: str, rectangle):
    """Axes with left and bottom spines and outward ticks, in `ink`."""
    ax = figure.add_axes(rectangle)
    ax.patch.set_alpha(0)
    for side in ("top", "right"):
        ax.spines[side].set_visible(False)
    for side in ("left", "bottom"):
        ax.spines[side].set_color(ink)
        ax.spines[side].set_linewidth(0.5)
    ax.tick_params(colors=ink, width=0.5, length=2.5, labelsize=TEXT_PT, pad=2)
    ax.tick_params(which="minor", color=ink, width=0.5, length=1.5)
    ax.xaxis.label.set_color(ink)
    ax.yaxis.label.set_color(ink)
    return ax


def fit(figure, margin: float = 0.012) -> None:
    """Move the axes so that everything drawn with them fills the slot, whatever the slot's size.

    The margin is a share of the figure's width, the same on all four sides.
    """
    (ax,) = figure.axes
    edge = margin * figure.bbox.width
    for _ in range(3):
        figure.canvas.draw()
        drawn = ax.get_tightbbox()
        place = ax.get_position()
        left = place.x0 + (edge - drawn.x0) / figure.bbox.width
        bottom = place.y0 + (edge - drawn.y0) / figure.bbox.height
        right = place.x1 + (figure.bbox.width - edge - drawn.x1) / figure.bbox.width
        top = place.y1 + (figure.bbox.height - edge - drawn.y1) / figure.bbox.height
        ax.set_position((left, bottom, right - left, top - bottom))


def segmentation_dice(figure, ink: str) -> None:
    """Dice of NextBrain against aseg per structure, on each of the two grids."""
    validation = published("validation.json")
    fine = validation["segmentation_agreement"]["dice"]
    coarse = validation["segmentation_agreement_map"]["dice_on_aseg_grid"]
    floor = validation["segmentation_agreement"]["minimum_dice"]
    rows = [(name, side) for name in STRUCTURES for side in ("left", "right")]
    ax = axes(figure, ink, (0.3, 0.2, 0.62, 0.74))
    for at, (name, side) in enumerate(rows):
        a, b = fine[name][side], coarse[f"{name} {side}"]
        ax.plot([a, b], [at, at], color=ink, linewidth=0.5, zorder=1)
        ax.plot(a, at, "o", color=BLUE, markersize=3.2, markeredgewidth=0, zorder=2)
        ax.plot(b, at, "s", color=ORANGE, markersize=3, markeredgewidth=0, zorder=2)
    ax.axvline(floor, color=ink, linewidth=0.5, linestyle=(0, (3, 2)))
    ax.text(
        floor + 0.003, -0.75, f"floor {floor}", color=ink, fontsize=TEXT_PT, va="center"
    )
    # The two series are named on the row furthest from the floor, where the names cross nothing.
    at, (name, side) = max(enumerate(rows), key=lambda row: fine[row[1][0]][row[1][1]])
    ax.text(
        fine[name][side] - 0.006,
        at,
        "0.4 mm grid",
        color=ink,
        ha="right",
        va="center",
    )
    ax.text(
        coarse[f"{name} {side}"] + 0.006,
        at,
        "1 mm grid",
        color=ink,
        ha="left",
        va="center",
    )
    ax.set_yticks(
        range(len(rows)), [f"{name.capitalize()}, {side}" for name, side in rows]
    )
    ax.set_ylim(len(rows) - 0.5, -1.2)
    ax.set_xlim(0.75, 0.95)
    ax.set_xticks([0.75, 0.80, 0.85, 0.90, 0.95])
    ax.set_xlabel("Dice of NextBrain and aseg", fontsize=TEXT_PT)
    ax.tick_params(axis="y", length=0)


def boundary_shares(figure, ink: str) -> None:
    """Near-tie share of every rated NextBrain boundary."""
    import numpy as np

    pairs = published("boundary-certainty.json")["pairs"]
    shares = np.array([near / interface for _, _, interface, near in pairs])
    ax = axes(figure, ink, (0.14, 0.2, 0.8, 0.74))
    edges = np.linspace(0, 1, 31)
    soft = shares >= 1 / 3
    ax.hist(shares[~soft], bins=edges, color=BLUE, linewidth=0)
    ax.hist(shares[soft], bins=edges, color=ORANGE, linewidth=0)
    ax.axvline(1 / 3, color=ink, linewidth=0.5, linestyle=(0, (3, 2)))
    top = ax.get_ylim()[1] * 1.22
    ax.set_ylim(0, top)
    ax.text(
        1 / 3 - 0.015,
        top * 0.99,
        f"firm, n = {(~soft).sum():,}",
        color=ink,
        ha="right",
        va="top",
    )
    ax.text(
        1 / 3 + 0.015,
        top * 0.99,
        f"soft, n = {soft.sum():,}",
        color=ink,
        ha="left",
        va="top",
    )
    median = float(np.median(shares))
    ax.annotate(
        f"median {median:.3f}",
        (median, 0),
        (median, top * 0.9),
        color=ink,
        ha="center",
        va="top",
        arrowprops={
            "arrowstyle": "-",
            "color": ink,
            "linewidth": 0.5,
            "shrinkA": 1,
            "shrinkB": 0,
        },
    )
    ax.set_xlim(0, 1)
    ax.set_xlabel("Near-tie share of the boundary's interface voxels", fontsize=TEXT_PT)
    ax.set_ylabel("Boundaries (count)", fontsize=TEXT_PT)


def landing(figure, ink: str) -> None:
    """Median Dice of a structure carried from the template, by the structure's volume."""
    record = published("validation.json")["landing"]
    bins = record["by_volume"]
    lower = [0] + [row["under_mm3"] for row in bins[:-1]]
    names = [
        f"< {row['under_mm3']:,}"
        if at == 0
        else f"{lower[at]:,}–{row['under_mm3']:,}"
        if row["under_mm3"]
        else f"≥ {lower[at]:,}".replace("≥", ">=")
        for at, row in enumerate(bins)
    ]
    names[-1] = f"{lower[-1]:,} and over"
    ax = axes(figure, ink, (0.16, 0.24, 0.78, 0.7))
    values = [row["dice_median"] for row in bins]
    colours = [
        ORANGE if (row["under_mm3"] or 1e9) <= record["under_mm3"] else BLUE
        for row in bins
    ]
    ax.bar(range(len(bins)), values, width=0.62, color=colours, linewidth=0)
    for at, row in enumerate(bins):
        ax.text(
            at,
            values[at] + 0.015,
            f"n = {row['structures']}",
            color=ink,
            ha="center",
            va="bottom",
        )
    ax.set_xticks(range(len(bins)), names)
    ax.set_ylim(0, 0.8)
    ax.set_yticks([0, 0.2, 0.4, 0.6, 0.8])
    ax.set_xlabel("Volume of the structure on this brain (mm³)", fontsize=TEXT_PT)
    ax.set_ylabel("Dice (median)", fontsize=TEXT_PT)
    ax.tick_params(axis="x", length=0)


def template_dice(figure, ink: str) -> None:
    """Dice of structures carried from each MNI template against this brain's own."""
    spaces = published("validation.json")["coordinate_spaces"]
    names = (
        "thalamus",
        "caudate",
        "putamen",
        "pallidum",
        "hippocampus",
        "amygdala",
        "lateral-ventricle",
    )
    rows = [(name, side) for name in names for side in ("left", "right")]
    ax = axes(figure, ink, (0.34, 0.2, 0.58, 0.74))
    series = (("mni152nlin2009casym", BLUE, "o", 3.2), ("spm12", ORANGE, "s", 3))
    for at, (name, side) in enumerate(rows):
        ends = [
            spaces[space]["subcortical_dice"][f"{name}-{side}"] for space, *_ in series
        ]
        ax.plot(ends, [at, at], color=ink, linewidth=0.5, zorder=1)
    for space, colour, marker, size in series:
        dice = spaces[space]["subcortical_dice"]
        ax.plot(
            [dice[f"{name}-{side}"] for name, side in rows]
            + [spaces[space]["cortex_dice"]],
            range(len(rows) + 1),
            marker,
            color=colour,
            markersize=size,
            markeredgewidth=0,
            zorder=2,
        )
    ax.plot(
        [spaces[space]["cortex_dice"] for space, *_ in series],
        [len(rows)] * 2,
        color=ink,
        linewidth=0.5,
        zorder=1,
    )
    first = [spaces[space]["subcortical_dice"]["thalamus-left"] for space, *_ in series]
    ax.text(
        first[0] + 0.006, 0, "MNI152NLin2009cAsym", color=ink, ha="left", va="center"
    )
    ax.text(first[1] - 0.006, 0, "SPM12", color=ink, ha="right", va="center")
    labels = [f"{name.replace('-', ' ').capitalize()}, {side}" for name, side in rows]
    ax.set_yticks(range(len(rows) + 1), [*labels, "Cortex"])
    ax.set_ylim(len(rows) + 0.5, -0.8)
    ax.set_xlim(0.70, 1.0)
    ax.set_xticks([0.70, 0.80, 0.90, 1.00])
    ax.set_xlabel("Dice against this brain's own structure", fontsize=TEXT_PT)
    ax.tick_params(axis="y", length=0)


def rgb(colour) -> tuple[float, float, float]:
    return tuple(channel / 255 for channel in colour)


def division_matrix(figure, ink: str) -> None:
    """How many left-hemisphere HCP-MMP areas each named region takes from each of the 22 sections."""
    from collections import Counter

    record = published("functional-regions.json")
    sections = {level["id"]: level["number"] for level in record["levels"]["sections"]}
    named = [level["id"] for level in record["levels"]["named"]]
    names = [level["short"] for level in record["levels"]["named"]]
    counts = Counter(
        (sections[record["regions"]["sections"][area]], named.index(region))
        for area, region in record["regions"]["named"].items()
        if ":left:" in area
    )
    ax = axes(figure, ink, (0.2, 0.17, 0.78, 0.8))
    for (section, row), count in counts.items():
        ax.scatter(section, row, s=10 + 9 * count, color=BLUE, linewidths=0, zorder=2)
        ax.text(
            section + 0.32,
            row,
            str(count),
            color=ink,
            va="center",
            ha="left",
            fontsize=TEXT_PT - 1,
        )
    ax.set_xticks(range(1, len(sections) + 1))
    ax.set_xlim(0.4, len(sections) + 0.9)
    ax.set_yticks(range(len(names)), names)
    ax.set_ylim(len(names) - 0.4, -0.6)
    ax.set_xlabel("Section of the HCP-MMP parcellation (number)", fontsize=TEXT_PT)
    ax.tick_params(axis="y", length=0)


def stepped_histogram(ax, values, edges, steps, below, ink):
    """A histogram whose bars take the colour of the viewer's step they fall in.

    The dashed rules mark the steps.
    """
    import numpy as np

    counts, edges = np.histogram(values, bins=edges)
    centres = (edges[:-1] + edges[1:]) / 2
    colours = [
        next(
            (rgb(step["color"]) for step in reversed(steps) if centre >= step["from"]),
            below,
        )
        for centre in centres
    ]
    ax.bar(centres, counts, width=np.diff(edges), color=colours, linewidth=0)
    for step in steps:
        if step["from"] > edges[0]:
            ax.axvline(step["from"], color=ink, linewidth=0.5, linestyle=(0, (3, 2)))


def disorder_effects(figure, ink: str) -> None:
    """Every published case-control difference, by disorder, in the viewer's four steps."""
    record = published("disorder-effects.json")
    scale = record["d_scale"]
    ax = axes(figure, ink, (0.27, 0.17, 0.69, 0.8))
    disorders = record["disorders"]
    for row, disorder in enumerate(disorders):
        values = sorted(disorder["effects"].values())
        colours = [
            rgb(
                scale["smaller" if d < 0 else "larger"][
                    1 if abs(d) >= scale["split"] else 0
                ]
            )
            for d in values
        ]
        ax.scatter(
            values, [row] * len(values), s=7, color=colours, linewidths=0, zorder=2
        )
        ax.text(
            1.02,
            row,
            f"n = {len(values)}",
            color=ink,
            va="center",
            ha="left",
            transform=ax.get_yaxis_transform(),
        )
    for split in (-scale["split"], 0, scale["split"]):
        ax.axvline(
            split,
            color=ink,
            linewidth=0.5,
            linestyle="-" if split == 0 else (0, (3, 2)),
            zorder=1,
        )
    ax.set_yticks(
        range(len(disorders)), [disorder["name"]["en"] for disorder in disorders]
    )
    ax.set_ylim(len(disorders) - 0.4, -0.6)
    ax.set_xlabel("Case-control difference (Cohen's d)", fontsize=TEXT_PT)
    ax.tick_params(axis="y", length=0)


def connectivity_r(figure, ink: str) -> None:
    """Group resting-state correlation of every pair of Julich-Brain areas, in the viewer's three steps."""
    import numpy as np

    record = published("functional-connectivity.json")
    r = np.array(record["atlases"]["julich"]["r"]) / 100
    ax = axes(figure, ink, (0.14, 0.19, 0.82, 0.74))
    low = np.floor(r.min() * 20) / 20
    stepped_histogram(
        ax, r, np.arange(low, 1.0001, 0.025), record["r_scale"], "#9aa0a6", ink
    )
    ax.set_xlim(low, 1)
    ax.set_xlabel(
        "Correlation of two areas' resting-state signals (group r)", fontsize=TEXT_PT
    )
    ax.set_ylabel(f"Pairs of areas (count, n = {len(r):,})", fontsize=TEXT_PT)


def scan_dice_by_age(figure, ink: str) -> None:
    """Median Dice of 32 structures against FreeSurfer in each healthy adult, by age."""
    import numpy as np

    record = evaluated("your-scan-evaluation.json")
    at = record["columns"]["structures"].index
    ax = axes(figure, ink, (0.2, 0.17, 0.76, 0.78))
    ages = [scan["age"] for scan in record["scans"]]
    ends = [
        [
            np.median([row[at(column)] for row in scan["structures"].values()])
            for column in ("route_dice", "fastsurfer_dice")
        ]
        for scan in record["scans"]
    ]
    for age, pair in zip(ages, ends):
        ax.plot([age, age], pair, color=ink, linewidth=0.5, zorder=1)
    ours, theirs = zip(*ends)
    ax.plot(ages, theirs, "s", color=ORANGE, markersize=3, mew=0, label="FastSurfer")
    ax.plot(ages, ours, "o", color=BLUE, markersize=3.2, mew=0, label="Planum")
    ax.legend(frameon=False, loc="lower left", handletextpad=0.2, borderaxespad=0.2)
    ax.set_xlim(15, 92)
    ax.set_ylim(0.76, 0.90)
    ax.set_xlabel("Age (years)", fontsize=TEXT_PT)
    ax.set_ylabel("Dice against FreeSurfer (median)", fontsize=TEXT_PT)


def scan_volumes(figure, ink: str) -> None:
    """Volume of each paired structure in each healthy adult, relative to FreeSurfer's."""
    import numpy as np

    record = evaluated("your-scan-evaluation.json")
    at = record["columns"]["structures"].index
    names = {
        "Lateral-Ventricle": "Lateral ventricle",
        "Inf-Lat-Vent": "Inferior lateral ventricle",
        "Cerebellum-White-Matter": "Cerebellar white matter",
        "Cerebellum-Cortex": "Cerebellar cortex",
        "Thalamus": "Thalamus",
        "Caudate": "Caudate",
        "Putamen": "Putamen",
        "Pallidum": "Pallidum",
        "Hippocampus": "Hippocampus",
        "Amygdala": "Amygdala",
        "Accumbens-area": "Accumbens area",
        "VentralDC": "Ventral diencephalon",
    }
    ax = axes(figure, ink, (0.3, 0.17, 0.66, 0.78))
    for side, shift, colour, marker in (
        ("Left", -0.18, BLUE, "o"),
        ("Right", 0.18, ORANGE, "s"),
    ):
        for row, name in enumerate(names):
            volumes = [scan["structures"][f"{side}-{name}"] for scan in record["scans"]]
            change = [
                100 * (v[at("route_mm3")] / v[at("freesurfer_mm3")] - 1)
                for v in volumes
            ]
            ax.plot(
                change,
                [row + shift] * len(change),
                marker,
                color=colour,
                markersize=2.4 if marker == "o" else 1.8,
                mew=0,
                label=None if row else side,
            )
            ax.plot(
                [np.median(change)] * 2,
                [row + shift - 0.17, row + shift + 0.17],
                color=ink,
                linewidth=1,
            )
    ax.axvline(0, color=ink, linewidth=0.5, zorder=0)
    ax.legend(frameon=False, loc="lower right", handletextpad=0.2, borderaxespad=0.2)
    ax.set_yticks(range(len(names)), names.values())
    ax.set_ylim(len(names) - 0.5, -0.6)
    ax.set_xlim(-65, 70)
    ax.set_xlabel("Volume difference from FreeSurfer (%)", fontsize=TEXT_PT)
    ax.tick_params(axis="y", length=0)


def lesion_outline_dice(figure, ink: str) -> None:
    """Dice of SynthStroke's outline against the dataset's mask, by the volume of the lesion."""
    groups = evaluated("your-scan-lesion-evaluation.json")["outline"]["scans"]
    ax = axes(figure, ink, (0.14, 0.17, 0.82, 0.78))
    for name, label, colour, marker, size in (
        ("chronic_stroke", "Chronic stroke", BLUE, "o", 3.6),
        ("acute_stroke", "Acute stroke", GREEN, "D", 3.2),
        ("tumour", "Tumour", ORANGE, "s", 3.4),
        ("focal_cortical_dysplasia", "Focal cortical dysplasia", ink, "x", 3.2),
    ):
        ax.plot(
            [scan["lesion_cm3"] for scan in groups[name]],
            [scan["dice"][1] for scan in groups[name]],
            marker,
            color=colour,
            markersize=size,
            mew=0.8 if marker == "x" else 0,
            label=f"{label} (n = {len(groups[name])})",
            clip_on=False,
            zorder=2,
        )
    ax.axhline(0.5, color=ink, linewidth=0.5, linestyle=DASHED, zorder=1)
    ax.legend(
        frameon=False,
        loc="upper left",
        handletextpad=0.2,
        borderaxespad=0.2,
        labelspacing=0.3,
    )
    ax.set_xscale("log")
    ax.set_xlim(0.2, 250)
    ax.set_xticks([1, 10, 100], ["1", "10", "100"])
    ax.set_ylim(0, 1)
    ax.set_xlabel("Volume of the lesion (cm³)", fontsize=TEXT_PT)
    ax.set_ylabel("Dice against the dataset's mask", fontsize=TEXT_PT)


def paired(figure, ink: str, pairs, label: str, ticks) -> None:
    """One value of each scan before and after filling, joined, with the medians as bars."""
    import numpy as np

    ax = axes(figure, ink, (0.25, 0.17, 0.7, 0.78))
    for pair in pairs:
        ax.plot([0, 1], pair, color=ink, linewidth=0.5, alpha=0.6, zorder=1)
    for x, colour, marker in ((0, ORANGE, "s"), (1, BLUE, "o")):
        values = [pair[x] for pair in pairs]
        ax.plot([x] * len(values), values, marker, color=colour, markersize=3.4, mew=0)
        beside = x + (0.22 if x else -0.22)
        ax.plot(
            [beside - 0.09, beside + 0.09],
            [np.median(values)] * 2,
            color=ink,
            linewidth=1.2,
        )
    ax.set_xticks([0, 1], ["Unfilled", "Filled"])
    ax.set_xlim(-0.45, 1.45)
    ax.set_yticks(ticks)
    ax.set_ylim(ticks[0], ticks[-1])
    ax.set_ylabel(label, fontsize=TEXT_PT)
    ax.tick_params(axis="x", length=0)


def lesion_surface_error(figure, ink: str) -> None:
    """Median white-surface error within 4 mm of each simulated lesion."""
    scans = evaluated("your-scan-lesion-evaluation.json")["surfaces"][
        "simulated_second"
    ]["scans"]
    pairs = [
        [scan["error_mm"][arm]["white"]["near"][0] for arm in ("unfilled", "filled")]
        for scan in scans
    ]
    paired(figure, ink, pairs, "White-surface error (mm)", (0, 0.5, 1, 1.5))


def lesion_label_agreement(figure, ink: str) -> None:
    """Share of voxels within 10 mm of each simulated lesion that keep their label."""
    scans = evaluated("your-scan-lesion-evaluation.json")["labels"]["scans"]
    pairs = [[scan["unfilled"][0], scan["filled"][0]] for scan in scans]
    ticks = (0.8, 0.85, 0.9, 0.95, 1)
    paired(figure, ink, pairs, "Voxels with the same label (share)", ticks)


def lesion_registration(figure, ink: str) -> None:
    """Agreement of each atlas with FreeSurfer's labels in the 12 filled strokes, by zone."""
    import numpy as np

    scans = evaluated("your-scan-lesion-evaluation.json")["registration"]["scans"]
    atlases = {
        "destrieux": "Destrieux",
        "hcp-mmp": "HCP-MMP1.0",
        "julich": "Julich-Brain",
        "schaefer": "Schaefer (400 parcels)",
    }
    zones = (
        ("Intact hemisphere", BLUE, "o"),
        ("Lesioned, over 10 mm from the lesion", GREEN, "D"),
        ("Lesioned, within 10 mm", ORANGE, "s"),
    )
    ax = axes(figure, ink, (0.08, 0.17, 0.9, 0.78))
    # Dots of one column are spread evenly in the order of the scans, so that none hides another.
    spread = np.linspace(-0.08, 0.08, len(scans))
    for zone, (label, colour, marker) in enumerate(zones):
        for column, atlas in enumerate(atlases):
            values = [scan["filled"][atlas][zone] for scan in scans]
            x = column + (zone - 1) * 0.27
            ax.plot(
                x + spread,
                values,
                marker,
                color=colour,
                markersize=3,
                mew=0,
                label=None if column else label,
            )
            ax.plot(
                [x - 0.11, x + 0.11], [np.median(values)] * 2, color=ink, linewidth=1.2
            )
    ax.legend(
        frameon=False,
        loc="lower left",
        ncols=3,
        handletextpad=0.2,
        columnspacing=1.6,
        borderaxespad=0.2,
    )
    ax.set_xticks(range(len(atlases)), atlases.values())
    ax.set_xlim(-0.5, len(atlases) - 0.5)
    ax.set_ylim(0.4, 1)
    ax.set_ylabel("Vertices with FreeSurfer's label (share)", fontsize=TEXT_PT)
    ax.tick_params(axis="x", length=0)


PLOTS = {
    "segmentation-dice": segmentation_dice,
    "boundary-shares": boundary_shares,
    "landing": landing,
    "template-dice": template_dice,
    "division-matrix": division_matrix,
    "disorder-effects": disorder_effects,
    "connectivity-r": connectivity_r,
    "scan-dice-age": scan_dice_by_age,
    "scan-volumes": scan_volumes,
    "lesion-outline-dice": lesion_outline_dice,
    "lesion-surface-error": lesion_surface_error,
    "lesion-label-agreement": lesion_label_agreement,
    "lesion-registration": lesion_registration,
}


def synthetic_map(path: Path) -> None:
    """The z map of the overlays figure: three Gaussian blobs over smoothed noise, in MNI152NLin2009cAsym."""
    import nibabel as nib
    import numpy as np
    from scipy.ndimage import gaussian_filter

    shape = (97, 115, 97)
    affine = np.array(
        [[2, 0, 0, -96], [0, 2, 0, -132], [0, 0, 2, -78], [0, 0, 0, 1]], float
    )
    noise = gaussian_filter(
        np.random.default_rng(0).standard_normal(shape), sigma=2, mode="wrap"
    )
    noise *= 0.5 / noise.std()
    grid = np.stack(np.meshgrid(*(np.arange(n) for n in shape), indexing="ij"), axis=-1)
    world = grid @ affine[:3, :3].T + affine[:3, 3]
    blobs = ((7, (-42, 22, 6)), (6, (-48, -60, -8)), (-6, (-38, -68, 42)))
    for peak, centre in blobs:
        noise += peak * np.exp(-((world - centre) ** 2).sum(axis=-1) / (2 * 10**2))
    image = nib.Nifti1Image(noise.astype(np.float32), affine)
    image.header.set_intent("z score")
    image.set_sform(affine, code=4)
    image.set_qform(affine, code=4)
    nib.save(image, path)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--out", type=Path, required=True)
    parser.add_argument("--dpi", type=float, required=True)
    parser.add_argument("jobs", nargs="+")
    options = parser.parse_args()

    import matplotlib

    matplotlib.use("Agg")
    from matplotlib import font_manager
    from matplotlib import pyplot as plt

    font = regular_font(options.out)
    font_manager.fontManager.addfont(font)
    plt.rcParams.update(
        {
            "font.family": font_manager.FontProperties(fname=font).get_name(),
            "font.size": TEXT_PT,
            "axes.unicode_minus": True,
        }
    )
    for job in options.jobs:
        if "=" in job:
            name, path = job.split("=", 1)
            if name != "synthetic":
                sys.exit(f"Unknown map: {name}")
            synthetic_map(Path(path))
            continue
        name, size = job.split(":")
        if name not in PLOTS:
            sys.exit(f"Unknown plot: {name}")
        width, height = (int(side) for side in size.split("x"))
        for theme, ink in INKS.items():
            figure = plt.figure(
                figsize=(width / options.dpi, height / options.dpi), dpi=options.dpi
            )
            PLOTS[name](figure, ink)
            fit(figure)
            for text in figure.findobj(matplotlib.text.Text):
                text.set_color(ink)
            figure.savefig(
                options.out / f"{name}-{theme}.png",
                transparent=True,
                metadata={"Software": None},
            )
            plt.close(figure)


if __name__ == "__main__":
    main()
