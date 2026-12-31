---
search_title: Intracranial stimulation responses by brain region
---

# Stimulation responses

Planum shows how often single-pulse electrical stimulation of one brain region evoked a response in another, from two published sets of intracranial recordings in people with focal epilepsy (Fig. 1). For Destrieux regions and deep structures, we pooled the stereo-electroencephalography (SEEG) recordings of 26 people by anatomical label (Lyu et al., 2025). For Julich-Brain areas, we used version v2307 of the F-TRACT atlas, which aggregates 613 people and also gives the delay of the response. In F-TRACT, the median response rate falls from 0.48 for areas whose centroids lie within 20 mm of each other to 0 beyond 60 mm (Table 2). A response rate is not a measure of anatomical connection, because a response can pass through more than one synapse. The subject on screen was not stimulated.

```{figure} figures/stimulation-responses-1-light.webp
:alt: Two panels. a, the Stimulation responses section with Stimulated here and Same side chosen, listing recording labels with a bar, a percentage, and pair and people counts, from Middle thalamus at 75 percent to Orbitofrontal cortex at 50 percent. b, a brain seen from the left, coloured by Destrieux region, with the triangular part of the inferior frontal gyrus outlined in white.
:name: fig-stimulation-responses-1

**Response rates displayed for one cortical region.** **a**, **Stimulation responses** of the triangular part of the left inferior frontal gyrus, for stimulation and recording on the same side. The rates are those of its label, "Lateral frontal cortex" (Lyu et al., 2025), which was given to 92% of its 91 cortical channels (20 people, both hemispheres pooled). Each row gives a recording label, the response rate, the responding and tested channel pairs, and the number of people. The first eight rows are shown, from the middle thalamus at 75% (167 of 223 pairs, 12 people). **b**, [The region](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&region=destrieux:left:14) (outlined) on `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), with the regions in their Destrieux colours. Scale bars are valid at the depth of the camera's target.
```

## Data

In both datasets, a pair consists of one stimulated and one recorded bipolar channel, and is classed as responding or not (Table 1). The response rate between two sites is the number of responding pairs divided by the number of tested pairs.

**Table 1 | Datasets.** Numbers of regions are for the CDMD subject.

| | Lyu et al. (2025) | F-TRACT v2307 |
| :--- | :--- | :--- |
| People | 26 | 613 (625 implantations) |
| Response | Class assigned by the authors | Absolute z-score above 5 within 50 ms of stimulation |
| Sites | 26 anatomical labels, assigned by hand to each channel | 314 areas of Julich-Brain 3.0 in MNI152 space |
| Hemispheres | Pooled, by same or opposite side | Separate |
| Rate displayed | From 3 people | From 10 pairs and 3 implantations |
| Peak delay | Not used | From 10 responses |
| Displayed on | 377 regions: 86 Destrieux regions and 291 deep structures | 252 areas of Julich-Brain 3.1 |
| Licence | CC BY 4.0 | CC BY-NC-SA 4.0 |

**Lyu et al.** The table of channel pairs ([doi:10.5281/zenodo.16939708](https://doi.org/10.5281/zenodo.16939708)) accompanies Lyu et al. (2025; [doi:10.1038/s41593-025-02009-x](https://doi.org/10.1038/s41593-025-02009-x)). It lists 275,336 pairs from 27 people. The authors excluded 35,017 of them, 14,895 from one person whose data failed to cluster (`S21_196`) and the others for artefacts or bad channels. They also excluded recording sites within 5 mm of the stimulated one, but the table still classes 1,742 such pairs, 1,682 of them as responding. We removed these, which leaves 238,577 tested pairs, of which 75,217 responded.

**F-TRACT.** The atlas ([doi:10.25493/JYVR-WJ7](https://doi.org/10.25493/JYVR-WJ7)) gives, for each ordered pair of areas, the probability of a response and the numbers of channel pairs and implantations. Its peak delay is the time from stimulation to the maximum of the first peak above threshold, as a median over the responding pairs with its median absolute deviation (MAD). Trebaul et al. (2018; [doi:10.1016/j.neuroimage.2018.07.039](https://doi.org/10.1016/j.neuroimage.2018.07.039)) describe the method in an earlier cohort of 213 patients. We did not use the onset delay, which the data descriptor defines in two different ways.

Full citations are in the [references](../reference/references.md#group-data-and-templates).

## Method

### Labels of Lyu et al.

We counted the tested and responding pairs for each stimulated label, recorded label and side. A channel is in the left hemisphere if its x coordinate in MNI305 space is negative. The result is 1,242 combinations, 631 within a hemisphere and 611 across. A region shows the rates of its label, so regions with the same label have the same values.

Cortical labels were assigned to Destrieux regions through the positions of the channels. Each channel's vertex on the fs_LR 32k surface was matched to the nearest `fsaverage` vertex on the Human Connectome Project's registered spheres, and then to its Destrieux region, with the two hemispheres pooled. A region has a label if it contains at least 10 channels from at least three people and at least 60% of the channels have that label. We set these thresholds before assigning any region. Of the 73 regions that contain channels, 43 meet them, and each has the same label on both sides.

Deep labels were assigned by name to the hippocampus, amygdala, claustrum, thalamus and basal ganglia (caudate, putamen and pallidum) in FreeSurfer's subcortical segmentation and the teaching set. A NextBrain structure has the labels of the teaching-set structure that contains it.

Five of the 26 labels were assigned to no region: frontal pole, medial frontal, midcingulate, fusiform, and the border of the insula and lateral frontal cortex. They still appear as stimulated or recorded sites.

### F-TRACT areas

Each F-TRACT area was matched to the Julich-Brain 3.1 area of the same name and hemisphere. We also matched three areas whose names are written differently in version 3.1 (entorhinal cortex, transsubiculum and area TPJ). In all, 126 areas match in each hemisphere. Twelve areas that version 3.1 separated from the gap maps of version 3.0 have no counterpart, and we did not match the subiculum, because we found no source stating that the subicular complex of version 3.1 is the same map.

Of the 47,931 area pairs that were tested and include a matched area, 26,070 have a displayed rate (median, 0.05). A peak delay is displayed only with a rate, for 7,248 area pairs. For the 4,840 of these that join two different matched areas, we measured the straight-line distance between the centroids of the areas in the subject. It ranges from 2.6 to 99.9 mm.

## Display

**Stimulation responses**, in the sheet of a region, lists the response rate at each tested site when the region was stimulated (**Stimulated here**), or in the region when each site was stimulated (**Recorded here**), on the same or the opposite side. A rate can be 0. Rates are ordered from the highest to the lowest, with the numbers of pairs and of people or implantations. Sites tested in too few people or implantations are reported without a rate, and sites never tested are reported separately. Neither means that there was no response.

For a Julich-Brain area, **Peak delay by distance** plots the peak delay of each site against its centroid distance. The table **Delays and distances** gives the values with the MAD.

## Validation

We required the F-TRACT values, once matched to the areas of the subject, to follow the distance between areas (Table 2). All criteria were met.

- **Response rate.** The median displayed rate had to be above 0.3 for areas 0–20 mm apart and below 0.05 beyond 60 mm. Over all displayed rates between two different matched areas, the rate falls with distance (Spearman ρ = −0.67, 20,132 ordered pairs). An earlier release of the atlas, v2112, did not meet this criterion, because its rates rose across hemispheres, and we did not use it.
- **Peak delay.** The delay had to rise with distance (Spearman ρ > 0, $p$ < 0.001) and its median had to be shorter within a hemisphere than across. We set this criterion before comparing delays with distance. The correlation is weak (ρ = 0.245, $p$ = 5.6 × 10⁻⁶⁷, 4,840 delays), and the medians are 25.9 ms within a hemisphere (4,741 delays) and 27.4 ms across (99 delays). Lemaréchal et al. (2022; [doi:10.1093/brain/awab362](https://doi.org/10.1093/brain/awab362)) report a similar lengthening for modelled axonal delays.

**Table 2 | F-TRACT values by centroid distance in the subject.** Medians over ordered pairs of different areas.

| Distance (mm) | Response rate | Peak delay (ms) | Delays |
| :--- | ---: | ---: | ---: |
| 0–20 | 0.48 | 24.9 | 1,677 |
| 20–40 | 0.14 | 26.8 | 2,430 |
| 40–60 | 0.03 | 28.7 | 634 |
| 60–80 | 0 | 31.6 | 87 |
| > 80 | 0 | 32.7 | 12 |

Rates in the two directions of an area pair are correlated (Spearman ρ = 0.71, 9,300 area pairs displayed in both directions). In the data of Lyu et al., 42.1% of tested pairs responded within a hemisphere and 15.5% across.

## Limitations

A response rate gives the share of channel pairs that responded in these cohorts. It does not establish a direct pathway between two regions, and a low rate does not exclude one. The rate also depends on how a response is defined. The two datasets define it differently, and their rates are therefore not directly comparable.

The coverage follows the electrodes implanted in people with focal epilepsy. Some pairs of regions were tested in many people and others in few or none. Rates are pooled over channel pairs, and a person with many channels therefore weighs more than one with few. In the table of Lyu et al., 3,589 pairs from five people were tested in two stimulation blocks and count twice (1.5% of the tested pairs); 629 of them were classed differently in the two blocks.

The location of a response is only as precise as the labels. Those of Lyu et al. cover large regions, and the three thalamic labels (anterior, middle and posterior) describe the position of the contacts and do not identify a nucleus. F-TRACT assigned contacts to areas with the volumetric maps of Julich-Brain 3.0 in MNI152 space, whereas Planum shows the surface maps of version 3.1. Areas matched by name may therefore differ in position.

The peak delay is not a conduction time. It includes the time that the recorded area takes to respond, and possibly more than one synapse. The axonal delays modelled by Lemaréchal et al. (2022) are shorter (median, 10.2 ms in people over 15 years). Responses later than 50 ms are not counted. Distances are straight lines between centroids in one subject, and differ from the distances between contacts and along fibres.

## Code availability

Code
: [`scripts/fetch_stimulation_responses.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_stimulation_responses.py) and [`brain_model/layers/stimulation_responses.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/stimulation_responses.py) (Lyu et al.), [`scripts/fetch_stimulation_ftract.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_stimulation_ftract.py) and [`brain_model/layers/stimulation_ftract.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/stimulation_ftract.py) (F-TRACT)

Configuration and data
: [`config/stimulation-responses.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/stimulation-responses.yaml), [`config/stimulation-ftract.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/stimulation-ftract.yaml), [`data/stimulation-responses.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/stimulation-responses.json), [`data/stimulation-ftract.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/stimulation-ftract.json)

Tests
: [`tests/test_stimulation_responses.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_stimulation_responses.py), [`tests/test_stimulation_ftract.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_stimulation_ftract.py)

```bash
uv run python scripts/fetch_stimulation_responses.py --record
uv run python scripts/fetch_stimulation_ftract.py --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
