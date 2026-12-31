---
search_title: Language network of the brain, LanA probabilistic atlas
---

# Language network

We projected LanA, a published probabilistic atlas of the language network, onto the cortex of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and of the MNI152NLin2009cAsym template (Fig. 1). LanA gives, for each point of the cortex, the share of 804 people whose language areas include it. A person's language areas are the 10% of cortical surface vertices, pooled over both hemispheres, with the highest *t*-values for sentences against a control condition. After projection to CDMD, the left hemisphere contains 0.619 of the overlap, against 0.612 on the source surface, `fsaverage`. On both brains, parcel means correlate with those on `fsaverage` at *r* ≥ 0.969. The map describes a group and does not locate the language network of the subject or of any other individual.

```{figure} figures/language-network-1-light.webp
:alt: Three panels. a, the left hemisphere of CDMD from its lateral side, grey, with red to yellow along the superior temporal sulcus and gyrus and over the inferior frontal gyrus. b, the right hemisphere from its lateral side, with less of it coloured, mostly red, along the superior temporal sulcus and over the frontal lobe. c, the map's panel, with the key, the share of each hemisphere's cortex at 10, 25 and 50% of people and above, and what the map leaves out.
:name: fig-language-network-1

**Overlap of the language areas of 804 people.** **a**, [Left hemisphere, lateral view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=language-network&internal=0&colors=tissue&view=left). Colour, share of people whose language areas include the vertex, from red (10%) to yellow (90%); grey, less than 10%. **b**, [Right hemisphere, lateral view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=circuits&map=language-network&internal=0&colors=tissue&view=right). **c**, Panel of the map, with the share of each hemisphere's cortex at or above 10, 25 and 50% of people. At 10% or more, the map covers 38% of the cortex of the left hemisphere and 24% of the right. Panels **a** and **b** show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

We used the surface version of LanA on `fsaverage` (Lipkin et al., 2022; [doi:10.1038/s41597-022-01645-3](https://doi.org/10.1038/s41597-022-01645-3); [figshare](https://doi.org/10.6084/m9.figshare.20425209.v1); CC BY 4.0). Its participants read or listened to sentences and to a control condition of non-word lists or degraded speech.

The projected map is published as `language-<atlas>.field`, with one byte per vertex of each atlas's cortical mesh, and as `language-network.volume`, on the 1 mm grid of the anatomy. A byte is the share multiplied by 255 and rounded.

## Method

### Projection

Each cortical vertex takes the value of the nearest `fsaverage` vertex on the registered sphere (`sphere.reg`), and the medial wall is set to 0. In the volume, each cortical voxel of the grey-matter ribbon takes the value of the nearest pial or white vertex. The left share is the share of people summed over the area of the left cortex, divided by the same sum for both hemispheres. Areas are measured on the mid-thickness surface.

We set the acceptance criteria before downloading either map (Table 1). The first five are checked again at every build, which fails if a brain does not meet them.

### Overlap by region

**Language overlap by region** gives, for the regions of five cortical atlases, the number and fraction of 1 mm³ voxels at which a chosen share of people (10–90%) is reached. The denominator is every voxel with the label of the region, including voxels at zero and outside the map.

Because the shares are stored as bytes, the number of people at a voxel is known only within a range. For a byte $q > 0$, it lies between $(q - 0.5) \times 804/255 - 0.01$ and $(q + 0.5) \times 804/255 + 0.01$. A voxel is counted only if its whole range reaches the threshold. The CSV export adds an upper bound, which also includes the voxels whose range reaches the threshold only in part.

## Display

The map is under **Circuits** › **Maps** › **Language network**. Shares of 10% or more are coloured from red to yellow, with one colour above 90%. The cut faces of the 3D view do not show the map. [Linked MRI](linked-mri.md) shows it on the scan, within the grey-matter ribbon.

## Validation

**Table 1 | Acceptance criteria.** Template, MNI152NLin2009cAsym; parcels are those of the Destrieux atlas unless stated.

| Criterion | Required | Result |
| :--- | :--- | :--- |
| Source values are shares of 804 people | 804 × value within 0.01 of a whole number; maxima within 0.005 of the published 0.90 (left) and 0.80 (right) | Within 2.4 × 10⁻⁵; 0.903 and 0.796 |
| Left share, against 0.612 on `fsaverage` | Within 0.02 | CDMD 0.619, template 0.613 |
| Parcel with the largest area at 90% of the hemisphere's maximum or more | Same as on `fsaverage` | Superior temporal sulcus in both hemispheres of both brains |
| Correlation of parcel means with `fsaverage` (Pearson *r*, parcels of 100 mm² or more) | ≥ 0.95 | CDMD 0.979 left, 0.969 right; template 0.984 left, 0.971 right |
| Ten highest left parcels | Include an inferior frontal and a lateral temporal parcel | Both, on `fsaverage` and both brains |
| Ten highest left HCP-MMP areas that are among the twenty highest for "language" in [Neurosynth](functions.md) | ≥ 6 | 6 (55b, A5, IFSp, STSdp, STSvp, TPOJ1); about 1 expected by chance |
| Left share on `fsaverage` | ≥ 0.55 | 0.612 |

## Limitations

The location of language areas varies between people, and the map gives only their overlap in a group, aligned by cortical folding. The authors of LanA advise an individual localiser wherever one can be run.

The contrast identifies areas for high-level comprehension and production of language. The perception of speech sounds and the articulation of speech lie largely outside it, and a low value does not exclude a role in language. Because the 10% of vertices are pooled over both hemispheres, a person with a strongly left-lateralised network contributes little on the right.

Projection to the nearest vertex can miss a single peak vertex, and the highest share on a brain can be slightly below that on `fsaverage` (0.899 against 0.903 on the left in CDMD). Fractions from **Language overlap by region** are measured in volume and differ from the surface fractions in the main panel. The Destrieux labels used there can extend beyond the grey-matter ribbon, where the map is zero, which lowers their fractions.

## Code availability

Code
: [`brain_model/layers/language_network.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/language_network.py) (projection and criteria), [`scripts/fetch_language_network.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_language_network.py) (source maps), [`web/src/lib/core/learning/language-parcels.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/learning/language-parcels.ts) (overlap by region)

Configuration
: [`config/language-network.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/language-network.yaml)

Tests
: `tests/test_language_network.py`, `web/src/lib/core/learning/language-parcels.test.ts`

```bash
uv run python scripts/fetch_language_network.py
uv run python -m brain_model.build --anatomy cdmd --only language_network
```
