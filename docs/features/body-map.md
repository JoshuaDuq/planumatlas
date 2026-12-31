---
search_title: Body map of the sensorimotor cortex
---

# Body map

The body map divides the cortex around the central sulcus into the parts that respond most strongly to movement of the opposite foot, the opposite hand and the tongue (Fig. 1). It is derived from the group maps of the Human Connectome Project (HCP) motor task in 486 adults. We projected the maps onto `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and onto the MNI152NLin2009cAsym template, and assigned each vertex of this central strip to the movement with the highest value. On both brains, foot, hand and tongue follow the expected order from the midline, and at least 96.9% of the area of each part is in one piece. The map describes a group average and not the motor organisation of the subject.

```{figure} figures/body-map-1-light.webp
:alt: Three panels. a, both hemispheres of CDMD from above, grey, with the central strip coloured blue for the foot beside the midline, raspberry for the hand lateral to it and green for the tongue at the lateral edges. b, the left hemisphere from its lateral side, with the foot at the top of the strip, the hand below it and the tongue lowest, above the Sylvian fissure. c, the map's panel, with the parts to choose, each part's area on the strip in each hemisphere beside its colour, and what the map leaves out.
:name: fig-body-map-1

**Foot, hand and tongue on the central strip.** CDMD `sub_013`, Destrieux atlas. Blue, foot; raspberry, hand; green, tongue. A vertex is coloured where the group effect of its movement is at least medium (Cohen's d ≥ 0.53). **a**, [Both hemispheres from above](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=body-map&internal=0&colors=tissue&view=superior). **b**, [Left hemisphere, lateral view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=body-map&internal=0&colors=tissue&view=left), which represents the right foot and hand. **c**, Panel of the map, with the area of each part on the mid-thickness surface: foot, hand and tongue measure 1,350, 1,594 and 2,068 mm² on the left and 1,250, 1,666 and 1,984 mm² on the right. Scale bars are valid at the depth of the camera's target.
```

## Data

**Group maps.** We used the group z maps of the HCP WU-Minn motor task ([Barch et al., 2013; Van Essen et al., 2013](../reference/references.md#group-data-and-templates)) from [NeuroVault collection 457](https://neurovault.org/collections/457/): images 3155 (left foot), 3157 (left hand), 3159 (right foot), 3161 (right hand) and 3163 (tongue). Each contrasts one movement with the average of all movements in 486 people, on FSL's MNI152 grid at 2 mm. The HCP Open Access Data Use Terms apply.

**Registration.** Registration fusion (RF-ANTs; [Wu et al., 2018](../reference/references.md#group-data-and-templates)) gives the MNI152 coordinate of each `fsaverage` vertex.

**Central strip.** The strip consists of the cortical vertices of each brain that FreeSurfer labels `G_precentral`, `S_central`, `G_postcentral`, `G_and_S_paracentral` or `G_and_S_subcentral` in the Destrieux atlas.

## Method

1. Each map was interpolated linearly at the MNI152 coordinate of every `fsaverage` vertex.
2. Each vertex of the brain received the values of the nearest `fsaverage` vertex on the registered spheres.
3. On the strip, each vertex was assigned to the opposite foot, the opposite hand or the tongue, whichever had the highest z, if that z was at least 11.02. All other vertices were left unassigned.

The threshold, z = 0.5 · √486, was set before the criteria below were tested. The z maps were converted from one-sample t values, and it corresponds to t = 11.76 (485 degrees of freedom) and to Cohen's d = 0.53, a medium effect.

## Display

**Circuits** › **Maps** › **Body map** shows the three parts, or one alone, on grey cortex with any cortical atlas. The panel gives the area of each part in each hemisphere. The map is not drawn on cut faces.

## Validation

We first tested the whole maps, with a criterion set before they were downloaded: at least half of the area of each map above z = 3.1 had to lie on the strip. This criterion was not met. With 486 participants, z = 3.1 is a very small effect, and each map covered 25,000–43,000 mm² of cortex. Even at z = 10, only 24–33% of the foot map lay on the strip, the rest including the supplementary motor area, the cingulate cortex and the parietal lobe. We therefore restricted the map to the strip and set the criteria of Table 1 before computing it. A brain that fails one of them is not published.

**Table 1 | Acceptance criteria for the body map.** Two values are left and right hemispheres; ranges are over the three parts. Coordinates are area-weighted medians on the mid-thickness surface; those of the template are at its reduced scale.

| Measurement | Criterion | CDMD | Template |
| :--- | :--- | :--- | :--- |
| Height of foot, hand and tongue (mm) | Decreasing | 71.7, 64.5, 47.8 (left); 71.3, 57.4, 37.6 (right) | 48.7, 36.0, 10.8 (left); 50.4, 35.5, 9.2 (right) |
| Distance of foot, hand and tongue from the midline (mm) | Increasing | 9.3, 33.8, 47.6 (left); 12.0, 38.1, 49.8 (right) | 9.1, 37.3, 51.9 (left); 8.5, 36.9, 51.6 (right) |
| Largest connected piece, share of the part's area | ≥ 0.80 | 0.97–1.00; 0.99–1.00 | 0.97–1.00; 0.99–1.00 |
| Foot's share of the assigned paracentral lobule | Largest | 100%; 100% | 100%; 100% |
| Tongue's share of the assigned subcentral region | Largest | 91%; 95% | 93%; 97% |
| Area of each part (mm²) | ≥ 100 | 1,350–2,068; 1,250–1,984 | 1,627–2,395; 1,474–2,236 |

About 80% of the area of each strip is assigned. The rest lies between the parts, where the trunk, the arm and the face would be expected. The task tests none of them.

## Limitations

The map is the average of 486 other adults, aligned to each brain by its folding. It does not measure the subject's own activation, and differences between people in the organisation of the strip are averaged out.

Only the central strip is shown. Above the threshold, 64–74% of the area of the foot map, 11–19% of the hand map and 23–26% of the tongue map lies outside it.

The 2 mm group maps do not separate the motor and sensory banks of the central sulcus. Between 40% and 48% of each hand area lies on the postcentral gyrus, and a part should not be read as primary motor cortex alone. The task included five movements, and single fingers, the arm, the trunk and the face other than the tongue are not mapped.

## Code availability

Code
: [`scripts/fetch_body_map.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_body_map.py) (group maps on `fsaverage`), [`brain_model/layers/body_map.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/body_map.py) (assignment and criteria)

Configuration
: [`config/body-map.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/body-map.yaml) (sources, checksums, threshold and criteria); results in `body_map` of each brain's `manifest.json`

Tests
: `tests/test_body_map.py`

```bash
uv run python scripts/fetch_body_map.py
uv run python -m brain_model.build --anatomy cdmd --only body_map
```
