---
search_title: Visual field map of V1, V2 and V3
---

# Visual field map

We predicted which part of V1, V2 and V3 represents each position of the visual field in one subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), from cortical folding alone (Fig. 1). The prediction is the template that Benson and Winawer (2018) fitted to the average retinotopy of 181 participants of the Human Connectome Project (HCP), projected onto the subject's surface. No retinotopy was measured in the subject. In eight people with measured maps, the template alone had a mean absolute error of 34° of polar angle and 1.3° of eccentricity. The HCP data extend to an eccentricity of 8°, and about 43% of the predicted V1–V3 area lies beyond it, where every position is extrapolated. An atlas of 25 visual maps is also outlined, without positions beyond V3.

```{figure} figures/visual-field-map-1-light.webp
:alt: Two rows. In each, the visual-field disc with a dot 5 degrees from fixation, the dot radius and the predicted V1, V2 and V3 territory in square millimetres, beside the occipital lobes of both hemispheres seen from the midline, the right hemisphere on the left of the image, with V1 to V3 in greys and the predicted response in red to yellow. Top, a dot in the upper right and a patch below the calcarine sulcus of the left hemisphere, with 38, 32 and 34 square millimetres. Bottom, a dot in the lower left and a patch above the calcarine sulcus of the right hemisphere, with 85, 37 and 65 square millimetres.
:name: fig-visual-field-map-1

**Predicted response of V1–V3 to a dot in two opposite quarters of the visual field.** **a**, Position of the dot, at (4°, 3°) with a radius of 1.5°, and the predicted territory in the left hemisphere (V1, 38 mm²; V2, 32 mm²; V3, 34 mm²). Eccentricity is on a log scale, and the dashed ring marks 8°, the limit of the measured data. **b**, [The response to that dot](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=visual-field&view=right&internal=0&dot=4,3,1.5). Both hemispheres are seen from the midline, the right one on the left of the image. V1, V2 and V3 are in three greys, and the response runs from 0.159 (red) to 1 (yellow) of the largest response. It lies in the left hemisphere, ventral to the calcarine sulcus. **c**, **d**, The same for [a dot at (−4°, −3°)](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=visual-field&view=right&internal=0&dot=-4,-3,1.5). The response lies in the right hemisphere, dorsal to the calcarine sulcus (V1, 85 mm²; V2, 37 mm²; V3, 65 mm²). All panels show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.** Citations are given in the [references](../reference/references.md#group-data-and-templates).

| Input | Content | Licence |
| :--- | :--- | :--- |
| Retinotopic template | Benson template v4.0 (Benson et al., 2014; Benson & Winawer, 2018): polar angle, eccentricity, population receptive field (pRF) size σ and visual area at each `fsaverage` vertex, from [neuropythy](https://github.com/noahbenson/neuropythy) commit `a3d240f` | AGPL-3.0 |
| Visual areas | Maximum-probability atlas of 25 topographic maps covering 22 visual areas, from 53 people (Wang et al., 2015), as distributed on `fsaverage` with the HCP 7T retinotopy dataset ([OSF bw9ec](https://osf.io/bw9ec/)) | CC BY 4.0 |
| Surfaces | FreeSurfer's registered spheres of `fsaverage` and the subject, and the subject's white and pial surfaces | |

Benson and Winawer (2018) fitted the template to the group-average maps of the HCP 7T retinotopy dataset (Benson et al., 2018), whose stimulus extended to an eccentricity of 8°. The template continues to 90° and is an extrapolation beyond 8°. Their Bayesian method combines this template, as the prior, with a person's own measurements. The subject has none, and we used the template alone. We publish the positions of V1, V2 and V3 and exclude the template's nine other areas as less certain.

The atlas of Wang et al. divides V1, V2 and V3 into ventral and dorsal maps. The others are hV4, VO1–2, PHC1–2, TO1–2, LO1–2, V3A, V3B, IPS0–5, SPL1 and FEF.

## Method

### Projection onto the subject

1. At each `fsaverage` vertex, polar angle $\theta$ and eccentricity $e$ were converted to a position in the visual field, $x = s\,e\sin\theta$ and $y = e\cos\theta$, with $s = +1$ in the left hemisphere (right half-field) and $s = -1$ in the right.
2. Each vertex of the subject's registered sphere was located in the `fsaverage` triangle that contains it.
3. We interpolated $x$, $y$ and σ linearly within that triangle, using only the corners in V1–V3.
4. The visual area, and the area of the Wang atlas, are those of the nearest `fsaverage` vertex.

We accepted a projection only if at least 99% of the vertices of V1 lay in the half-field opposite their hemisphere, and if V1 mapped the lower field on average above its median height and the upper field below it. The Wang atlas was accepted only if every area reached both hemispheres and if its V1, V2 and V3 overlapped the predicted areas with Dice coefficients (Dice) of at least 0.7, 0.6 and 0.5 in each hemisphere. We fixed these three minima before the first build.

### Territory of a dot

The territory of a dot with centre $(x_0, y_0)$ and radius $r$ is the cortex whose predicted pRF centre lies inside it. For each hemisphere and area,

$$T = \sum_{i:\,(x_i - x_0)^2 + (y_i - y_0)^2 \le r^2} a_i,$$

where $a_i$ is the area of vertex $i$ on the midthickness surface, one third of the area of each triangle around it.

### Predicted response

The colours show the response predicted by the linear pRF model (Dumoulin & Wandell, 2008; [doi:10.1016/j.neuroimage.2007.09.034](https://doi.org/10.1016/j.neuroimage.2007.09.034)). For a vertex whose pRF centre lies at a distance $d$ from the centre of the dot, the response is

$$R = \frac{P(d)}{P(0)}, \qquad P(0) = 1 - e^{-r^2/2\sigma^2},$$

where $P(d)$ is the share of a two-dimensional Gaussian of width σ that lies inside the dot. A response of 1 is therefore the vertex's response to the same dot centred on its pRF. Responses of at least 0.159 are coloured, the value that a large dot produces one σ beyond its edge.

## Display

The map belongs to the **Circuits** tab and is linked from V1 in the tour of the visual pathway ([circuits](circuits.md)). The two hemispheres are shown from the midline, side by side with their occipital poles together. The right hemisphere is rotated for this view and is not mirrored, so that each half of the visual field is represented on its own side of the image. Tracts and simulated lesions are hidden in this view. While a section is open, both hemispheres are in their anatomical position. V1, V2 and V3 have three greys, darker beyond 8°. A dot placed in the visual field gives its response on the cortex and its territory in mm², and a click on V1–V3 gives the predicted pRF centre and σ at that point.

**Compare dot positions** gives the territories of nine dots of the same radius, equally spaced on a line through fixation. The hatched part of a bar is the territory with pRF centres beyond 8°. **Name the visual areas** outlines and labels the areas of the Wang atlas.

The map is shown on CDMD only, because on the Montreal Neurological Institute (MNI) [template](mni-template.md) the right V1 of the Wang atlas overlapped the predicted V1 with a Dice of 0.687, below the minimum of 0.7.

## Validation

**Table 2 | Predicted areas of CDMD `sub_013` and their overlap with three atlases.** Values are left / right. Areas are measured on the midthickness surface, and Dice is weighted by it. For Julich-Brain 3.1, V1 is hOc1, V2 is hOc2, and V3 is hOc3v with hOc3d.

| Area | Surface (mm²) | Dice, HCP-MMP1.0 | Dice, Julich-Brain | Dice, Wang et al. |
| :--- | ---: | ---: | ---: | ---: |
| V1 | 2,235 / 2,570 | 0.90 / 0.89 | 0.68 / 0.72 | 0.720 / 0.720 |
| V2 | 2,230 / 2,389 | 0.76 / 0.78 | 0.56 / 0.54 | 0.677 / 0.659 |
| V3 | 1,745 / 1,929 | 0.78 / 0.72 | 0.57 / 0.46 | 0.567 / 0.595 |

The agreement with HCP-MMP1.0 is not independent evidence, because that atlas was also drawn from HCP data. The share of the predicted V1–V3 area beyond 8° is 40.8% on the left and 44.1% on the right.

The V1 of the Wang atlas exceeds its minimum of 0.7 by only 0.02. Its overlap with the template's V1 is similar on `fsaverage` itself (0.707 left, 0.690 right), so most of the disagreement was present before the projection. These two values, the third decimals of Table 2 and the percentages of V1 under Limitations are not stored in a published file.

## Limitations

The map is a group template placed by the subject's folding, and it cannot show where the subject departs from the group. Benson and Winawer (2018) tested the template in eight people against their measured maps. Its mean absolute error was 34° ± 12° of polar angle and 1.3° ± 0.17° of eccentricity (mean ± s.d.), and between 1.25° and 8.75° the median error was 5.9° and 0.46°. The smallest dot (radius 0.1°) and the whole square millimetres of a territory are finer than this error.

A territory contains the cortex whose pRF centres lie inside the dot. It is not the extent of cortex that would respond, which also depends on pRF size. The response is scaled to the largest response of each vertex to that dot, so the colours do not predict the amplitude that a scan would measure.

The Wang atlas and the template disagree most far from fixation. The atlas's V1 covers 1,424 mm² on the left and 1,558 mm² on the right, less than the predicted V1. It covers 90% and 93% of the predicted V1 within 8° and 30% and 23% beyond. Its smallest areas on this subject measure only a few square millimetres (right IPS5, 4.8 mm²; left TO2, 6.8 mm²).

## Code availability

Code
: [`brain_model/layers/retinotopy.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/retinotopy.py) (projection and scores), [`web/src/lib/core/learning/visual-field.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/learning/visual-field.ts) (territory and response)

Configuration
: [`config/retinotopy.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/retinotopy.yaml) (sources, checksums and minima)

Tests
: [`tests/test_retinotopy.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_retinotopy.py), `web/src/lib/core/learning/visual-field.test.ts`

```bash
uv run python scripts/fetch_retinotopy.py
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
