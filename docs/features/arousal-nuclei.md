---
search_title: Brainstem arousal nuclei in 3D
---

# Arousal nuclei

Planum displays ten brainstem nuclei that sustain wakefulness, segmented with FreeSurfer's SegmentAAN (Olchanyi et al., 2025; [doi:10.1002/hbm.70357](https://doi.org/10.1002/hbm.70357); Fig. 1). We compared SegmentAAN with registration of the Harvard Ascending Arousal Network Atlas 2.0, using acceptance criteria fixed before either method was run. In the subject, `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), the centroids of the three nuclei that NextBrain also labels lay 0.44–1.23 mm from NextBrain's with SegmentAAN (limit, 3 mm). Neither method met our criterion for containment in the brainstem, and we changed that criterion twice after seeing the results. We report the results before and after both changes. A mask shows the approximate location of a nucleus and not its outline in the subject.

```{figure} figures/arousal-nuclei-1-light.webp
:alt: Two views of sixteen small coloured brainstem nuclei on black, with nothing around them. a, from the left, a magenta and a violet nucleus in front, a red sheet and a lilac mass behind them, and blue, yellow and turquoise columns below. b, from behind, the paired nuclei side by side about the midline, red sheets either side of a central lilac mass above turquoise, blue and yellow columns.
:name: fig-arousal-nuclei-1

**The ten arousal nuclei segmented by SegmentAAN.** **a**, [The 16 regions of the ten nuclei](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cortex=0&system=Brainstem&view=left&cam=-110,-5,12,0,-5,12&hidden=learning:caudal-medulla,learning:left:inferior-colliculus,learning:left:medulla,learning:left:midbrain,learning:left:pons,learning:left:red-nucleus,learning:left:vta,learning:right:inferior-colliculus,learning:right:medulla,learning:right:midbrain,learning:right:pons,learning:right:red-nucleus,learning:right:vta) (four midline nuclei and six on each side), seen from the left with anterior to the left. **b**, [The same nuclei](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cortex=0&system=Brainstem&view=posterior&cam=0,-5,122,0,-5,12&hidden=learning:caudal-medulla,learning:left:inferior-colliculus,learning:left:medulla,learning:left:midbrain,learning:left:pons,learning:left:red-nucleus,learning:left:vta,learning:right:inferior-colliculus,learning:right:medulla,learning:right:midbrain,learning:right:pons,learning:right:red-nucleus,learning:right:vta), seen from behind. The cortex and the brainstem structures of the teaching set are hidden. Colours are those of the Harvard atlas's lookup table. CDMD `sub_013`. Both panels have one scale, and the scale bars are valid at the depth of the camera's target.
```

## Data

The ten nuclei are the dorsal and median raphe, locus coeruleus, laterodorsal and pedunculotegmental nuclei, mesencephalic reticular formation, periaqueductal grey, parabrachial complex, oral pontine reticular nucleus and ventral tegmental area (VTA).

**Table 1 | Inputs.**

| Input | Content | Licence |
| :--- | :--- | :--- |
| Harvard Ascending Arousal Network Atlas 2.0 (Edlow and Kinney, 2023; [doi:10.5061/dryad.zw3r228d2](https://doi.org/10.5061/dryad.zw3r228d2)) | Masks of the ten nuclei on the MNI152 template at 1 mm, traced by hand from histology and ex-vivo magnetic resonance imaging (MRI) of other brains | CC0 1.0 |
| SegmentAAN, FreeSurfer 8.2 | A probabilistic atlas of the same nuclei, traced by hand at 750 µm on diffusion MRI of five ex-vivo brains, guided by 200 µm 7 T MRI in all five and by immunostains in two | FreeSurfer Software License |
| CDMD reconstruction, FreeSurfer 8.2 | T1-weighted (T1) scan and automatic subcortical segmentation (aseg), 1 mm | CC0 1.0 (scan) |
| NextBrain segmentation of CDMD, 0.4 mm | Dorsal raphe, periaqueductal grey and VTA ([internal anatomy](internal-anatomy.md)) | |

The histology of the Harvard atlas was described by Edlow et al. (2012; [doi:10.1097/NEN.0b013e3182588293](https://doi.org/10.1097/NEN.0b013e3182588293)) for version 1.0 and by Edlow et al. (2024; [doi:10.1126/scitranslmed.adj4303](https://doi.org/10.1126/scitranslmed.adj4303)) for version 2.0. The release does not specify its MNI152 template, and we assumed FSL's (MNI152NLin6Asym).

Two of its files needed correction. The file of the left pedunculotegmental nucleus contains both sides, and we subtracted the right side from it. Two voxels belong to both the dorsal raphe and the periaqueductal grey, and we assigned them to the periaqueductal grey. With these changes the single masks reproduce the release's combined volume exactly.

## Method

### Registration of the Harvard atlas

We registered FSL's MNI152 template, masked to the brain, to the subject's skull-stripped T1 with SynthMorph in FreeSurfer 8.2 (joint affine and deformable registration; Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)). The masks were transformed to aseg's 1 mm grid by nearest neighbour.

### Segmentation with SegmentAAN

SegmentAAN, called AANSegment in its paper, segments the nuclei by Bayesian inference with its probabilistic atlas as the prior. Its authors describe this atlas as a probabilistic version of the Harvard atlas, but it is not made from the 2.0 masks. We ran it on the subject's FreeSurfer 8.2 reconstruction, which gave labels at 0.375 mm.

### Acceptance criteria

We fixed two criteria and a selection rule on 16 November 2026, before either method was run. Both criteria apply to the nuclei as each method placed them.

1. **Centroid distance.** The dorsal raphe, periaqueductal grey and VTA must each have a centroid within 3 mm of NextBrain's. NextBrain labels each side separately, and both sides were taken together.
2. **Containment.** At least 95% of each of the 16 regions must lie in the envelope, defined as aseg's Brain-Stem label.

Of the methods that met both, we would publish the one with the smaller mean centroid distance or, if the difference was under 0.25 mm, the one with the higher mean Dice overlap coefficient (Dice). If neither did, nothing would be published.

### Changes made after the results were seen

Both methods failed the containment criterion (Table 2), and we changed it twice on 17 November 2026. The outputs of both methods were unchanged.

The first change extended the envelope to aseg's left and right ventral diencephalon (VentralDC), because aseg gives this label to the ventral midbrain, which contains the VTA. The ventricles remained excluded. Both methods failed again.

The second change lowered the limit to 90% for the periaqueductal grey alone, the only region for which SegmentAAN still failed (90.7%). Of this nucleus, 9.0% lay in aseg's 4th-Ventricle label, which includes the aqueduct that it surrounds. SegmentAAN then met all criteria, and the registered Harvard atlas did not.

Both changes depart from our practice of fixing criteria in advance. The region sheet of the periaqueductal grey states the exception and the measured share.

### Published masks

SegmentAAN's nuclei were restricted to Brain-Stem and VentralDC, which removed the part of the periaqueductal grey that lay in the aqueduct's label. They were converted to surfaces in the same way as the other deep structures ([internal anatomy](internal-anatomy.md#meshing-and-bounded-smoothing)).

## Display

The nuclei are listed in the **Anatomy** tree under **Brainstem**, as **Arousal nuclei (SegmentAAN)**, at every level of internal anatomy, on CDMD and on the MNI template. NextBrain's labels of the same names are listed separately. In the region sheet, **Segmentation limits** gives the method and, for the three nuclei with the lowest published agreement, SegmentAAN's Dice against manual labels.

## Validation

### Results against the criteria

**Table 2 | The two methods on CDMD.** Values in bold did not meet the criterion. Shares are of the region with the lowest value, which is given in parentheses.

| Measurement | Criterion | Registered Harvard atlas | SegmentAAN |
| :--- | :--- | ---: | ---: |
| Dorsal raphe, centroid distance to NextBrain (Dice) | ≤ 3 mm | **3.67 mm** (0.22) | 1.23 mm (0.25) |
| Periaqueductal grey, centroid distance to NextBrain (Dice) | ≤ 3 mm | 1.29 mm (0.51) | 0.44 mm (0.72) |
| VTA, centroid distance to NextBrain (Dice) | ≤ 3 mm | **5.00 mm** (0.03) | 1.20 mm (0.15) |
| Share in Brain-Stem (original criterion) | ≥ 95% | **28.9%** (VTA) | **3.0%** (VTA) |
| Share in Brain-Stem and VentralDC (first change) | ≥ 95% | **82.7%** (periaqueductal grey) | **90.7%** (periaqueductal grey) |
| The same, except the periaqueductal grey | ≥ 95% | 96.8% (dorsal raphe) | 98.8% (dorsal raphe) |
| Periaqueductal grey (second change) | ≥ 90% | **82.7%** | 90.7% |

Under the original criterion, SegmentAAN's right and left pedunculotegmental nuclei (53.6% and 65.0%) and periaqueductal grey (89.6%) also fell below 95%, as did the periaqueductal grey of the registered atlas (82.7%).

The registered VTA lay 4.6 mm posterior and 1.9 mm inferior to NextBrain's, which may itself be displaced anteriorly ([below](#the-vta-against-cit168)). The registered dorsal raphe was displaced almost entirely inferiorly. The repository records the distances and not these directions. The two atlases also differ in the extent of these nuclei. The VTA of the Harvard atlas 2.0 includes the parabrachial pigmented wings and the whole rostrocaudal extent, and had a volume of 322 mm³ in the subject, against 182 mm³ for NextBrain's. The Harvard dorsal raphe extends further caudally (221 against 92 mm³).

On the [MNI template](mni-template.md#arousal-nuclei), we applied the criteria as changed, including the exception for the periaqueductal grey. SegmentAAN met them and the registered atlas did not.

### Published accuracy

Olchanyi et al. (2025) compared SegmentAAN with the manual labels of one rater in ten healthy controls. The Dice was 0.18 in the laterodorsal tegmental nucleus, 0.19 in the parabrachial complex and 0.38 in the locus coeruleus, and over 0.5 on average in the other nuclei. The 95% Hausdorff distance was under 2 mm except in the parabrachial complex (2.17 mm).

### The VTA against CIT168

The centroid criterion assumes that NextBrain's labels are correctly placed, which is uncertain for the VTA. On the MNI template, we compared NextBrain's VTA with that of CIT168, a probabilistic atlas in MNI152NLin2009cAsym (Pauli et al., 2018; [doi:10.1038/sdata.2018.63](https://doi.org/10.1038/sdata.2018.63); VTA and parabrachial pigmented nucleus together). NextBrain's centroid lay 4.5 mm anterior to CIT168's. The red nucleus, measured in the same way as a control, differed by 1.4 mm along the same axis.

**Table 3 | VTA of the two methods on the MNI template.** Distances are in MNI millimetres.

| Measurement | Registered Harvard atlas | SegmentAAN |
| :--- | ---: | ---: |
| Centroid distance to CIT168 | 1.0 mm | 3.2 mm |
| Centroid distance to NextBrain | 5.5 mm | 1.7 mm |
| Share inside CIT168's VTA | 0.20 | 0.25 |

CIT168 favours the registered atlas by centroid and neither method by overlap. We kept SegmentAAN, because the registered atlas also failed for the dorsal raphe and the periaqueductal grey, which this comparison does not concern. We made these measurements once, and no file in the repository records them.

## Limitations

No manual labels of these nuclei exist for either brain shown. SegmentAAN's prior comes from five ex-vivo brains, and its agreement with manual labels was low in three nuclei. The masks are not probabilistic, and the position of their borders is uncertain.

Seven of the ten nuclei have no independent reference in the subject. NextBrain labels the other three but defines them differently, so a low Dice against it is expected. For the VTA, the 3 mm limit measures agreement with NextBrain and not anatomical accuracy, because NextBrain's own label may be displaced.

We changed the containment criterion twice after seeing the results. It can no longer be regarded as a test fixed in advance, and the periaqueductal grey was published although only 90.7% of it lay inside the envelope. The published mask lacks the part that was removed, and is therefore thinner along the aqueduct.

## Code availability

Code
: [`scripts/register_arousal_nuclei.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_arousal_nuclei.py), [`brain_model/layers/arousal_nuclei.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/arousal_nuclei.py)

Configuration
: [`config/arousal-nuclei.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/arousal-nuclei.yaml)

Results
: `data/cdmd/arousal-registration.json` and `data/mni152/arousal-registration.json` (both methods; for CDMD, before and after the first change)

Decision records
: [containment criterion](https://github.com/JoshuaDuq/planumatlas/blob/main/web/docs/decisions/0013-arousal-nuclei-containment.md), [exception for the periaqueductal grey](https://github.com/JoshuaDuq/planumatlas/blob/main/web/docs/decisions/0014-arousal-nuclei-grey-exception.md)

Tests
: `tests/test_arousal_nuclei.py`

The Harvard atlas must be downloaded by hand from Dryad and unzipped into `data/cache/arousal-nuclei/`.

```bash
uv run python scripts/register_arousal_nuclei.py check           # checksums of the downloaded atlas
uv run python scripts/register_arousal_nuclei.py synthmorph      # FreeSurfer 8.2
uv run python scripts/register_arousal_nuclei.py segment-aan     # FreeSurfer 8.2 with the MATLAB Runtime R2019b
uv run python scripts/register_arousal_nuclei.py publish --record
```
