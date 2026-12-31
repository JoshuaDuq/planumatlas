---
search_title: Brain functions by region from Neurosynth meta-analyses
---

# Functions

We mapped where published activation studies of 70 cognitive functions report activation more often than on average over the brain (Fig. 1). Each function is represented by one abstract term of the Neurosynth database. We computed a meta-analytic consistency map for each term and averaged it over the 360 areas of the Human Connectome Project multimodal parcellation (HCP-MMP1.0) and over 16 deep grey-matter structures. A region is assigned to a function where its mean $z$ is at least 3. An assignment does not show that the region is specific to the function, and 24% of the assignments to cortical areas did not exceed the 95th percentile of randomly drawn studies. The maps do not measure activity in the subject or predict the effect of a lesion.

```{figure} figures/functions-1-light.webp
:alt: Three panels. a, a brain seen from the left with HCP-MMP areas painted in three blues for the language map, above a key of three z bands. b, the profile of the function, with its count of areas, a threshold slider, its study count, a Linked MRI button and a list of twelve areas ranked by z. c, the same view with areas painted in the colours of their functions, above a key of the eleven functions.
:name: fig-functions-1

**Consistency map of one function and overview of eleven functions.** **a**, [Language](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=language) (Neurosynth term "language", 1,101 studies) on the HCP-MMP areas, seen from the left. Blue, areas with a mean $z$ of at least 3, in three bands; tissue colour, areas below 3. **b**, Profile of the same function, with the 12 strongest of the 95 areas it reaches in the two hemispheres. **c**, [**All functions**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=all). Each area has the colour of the overview function with the highest association $z$ there. Areas in tissue colour are reached by none of the eleven functions or have an association $z$ below 1.96 ([Overview](#overview)). Panels **a** and **c** show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.**

| Input | Content |
| :--- | :--- |
| Neurosynth | Version 7, abstract terms: 14,371 studies and 3,228 terms (Yarkoni et al., 2011; [references](../reference/references.md#bibliography)). Open Database License (ODbL) 1.0 |
| Surface mapping | Registration fusion (RF-ANTs) from FSL's MNI152 to `fsaverage`, averaged over 1,490 subjects of the Brain Genomics Superstruct Project (Wu et al., 2018; [doi:10.1002/hbm.24213](https://doi.org/10.1002/hbm.24213)). MIT licence, CBIG commit `5bdb7f5` |
| Cortical atlases | `fsaverage` versions of HCP-MMP1.0, Julich-Brain 3.1, Schaefer 2018 (400 parcels), Destrieux and Desikan-Killiany ([cortical atlases](cortical-atlases.md)) |
| Deep structures | SynthSeg segmentation (`--parc --robust`, FreeSurfer 8.2) of the 1 mm T1-weighted image of TemplateFlow `MNI152NLin6Asym` |

The scores of the 70 functions are in `data/neuropsych-domains/area-scores.json` and those of all terms in `data/neurosynth-terms/`, with the checksums of the inputs. They are published as `neuropsych-domains.json` and `neurosynth-terms.json`, under the same licence as the database ([licence](../reference/references.md#open-database-license-neuropsych-domainsjson)). The scores are group values and are identical for the CDMD subject and the MNI template.

## Method

### Term selection

We chose one Neurosynth abstract term for each of 70 functions. A term's studies are all those whose abstract uses it, whatever the task, and their participants can be patients. Eleven functions rest on only 74–97 studies: smell, sustained attention, navigation, taste, interoception, verbal fluency, gestures, object recognition, moral reasoning, arithmetic and speech perception. We excluded one further function, consciousness (74 studies), because its map reached only two areas and no deep structure.

Abstracts can use a term in a sense other than the function's. The term "error" also covers prediction error, a quantity of reward learning, which 93 of its 464 studies mention. With these studies, the map of error monitoring reached the accumbens ($z$ 5.0 left, 4.9 right). We excluded them, and the remaining 371 studies give 1.7 and 1.8. For seven other functions we kept every study, sorted the abstracts by keyword and state the mismatch in the profile (Table 2).

**Table 2 | Functions whose term covers other topics.** Counts are approximate, from a keyword search of the abstracts returned by PubMed.

| Function | Term | Abstracts | Content |
| :--- | :--- | ---: | :--- |
| Planning | planning | 257 | 177 concern planning a movement, speech or surgery |
| Skill learning | skill | 154 | 79 concern learning or practising a skill |
| Mental rotation | rotation | 102 | 64 concern mental rotation |
| Colour perception | color | 236 | About 50 concern colour perception; 59 use Stroop or colour words |
| Scene processing | scenes | 228 | 91 concern emotional scenes |
| Mental imagery | imagery | 312 | 128 concern motor imagery |
| Orthographic processing | orthographic | 132 | 86 also use "reading"; 4 titles mention spelling |

### Consistency maps

For each term, we divided the database into the studies whose abstract uses it, at a term frequency–inverse document frequency of at least 0.001, and all other studies. We then applied the multilevel kernel density analysis (MKDA) chi-square test of NiMARE 0.22.1 with a kernel of 6 mm radius. This analysis gives two maps. The uniformity (consistency) map tests whether the term's studies report activation near a voxel more often than they do on average over the brain. The association map tests whether they do so more often than the other studies. All scores and assignments use the consistency map, and the association map serves only to colour the overview. We averaged the maps without thresholding or correction for multiple comparisons.

### Regional means

We read each map in its own template space, FSL's MNI152. For the cortex, we interpolated the map linearly at the MNI152 coordinate that registration fusion gives for each `fsaverage` vertex and averaged the values over the vertices of each HCP-MMP area. For the deep structures, we resampled the map onto the SynthSeg segmentation and averaged it over the thalamus, caudate, putamen, pallidum, hippocampus, amygdala, accumbens and ventral diencephalon of each side.

A region is assigned to every function for which its mean $z$ is at least 3, and its functions are listed by mean $z$, highest first. In the teaching set, the caudate, putamen, external and internal pallidum, accumbens, thalamus, hippocampus and amygdala take the value of the FreeSurfer structure that contains at least half of their voxels.

### Overview

**All functions** combines eleven functions in one map: executive functions, working memory, long-term (episodic) memory, language, attention, visuospatial abilities, social cognition, visual perception, motor functions, auditory perception and emotion. An area is coloured by one function. Among those with a mean $z$ of at least 3 there, we take the function with the highest mean association $z$. If this value is below 1.96 (two-sided $p$ = 0.05, uncorrected), the area has no colour.

We did not use the consistency $z$ for this choice because it grows with the number of studies. In the right anterior ventral insula, for example, visual perception (3,110 studies) has a slightly higher consistency $z$ than working memory (20.8 against 20.3) but a much lower association $z$ (0.3 against 4.3).

### Other cortical atlases

For Julich-Brain and Schaefer, we averaged the same vertex values over the parcels of each atlas. Because a parcel's mean depends on its size, an atlas was accepted only if it met a criterion set before the measurement. For each overview function, we computed the area-weighted Dice coefficient (Dice) on the `fsaverage` pial surface between the parcels with a mean $z$ of at least 3 and the vertices with a $z$ of at least 3. The median Dice had to be no more than 0.1 below that of HCP-MMP, and every function had to reach at least one parcel. Destrieux failed this criterion (Table 4), and Desikan-Killiany was not measured.

Destrieux and Desikan-Killiany regions therefore list functions through the HCP-MMP areas they overlap. For each function we give the share of the region's `fsaverage` area that lies in assigned HCP-MMP areas, and the mean $z$ over that part. Shares under 5% are omitted. The list is ordered by the product of share and $z$, because the share alone is close to 100% for many functions in small regions.

### Overlap with lesion findings

For 44 functions, we compare the map with findings of the [deficits](deficits.md) catalogue that we selected for that function. For each Destrieux parcel to which a finding is mapped, the profile gives the share of its `fsaverage` vertices that lie in areas assigned to the function, beside the share for the whole hemisphere. The language map, for example, covers 76.1% of the left middle temporal gyrus, to which a deficit of comprehension is mapped, and 31.0% of the cortex of the left hemisphere. A deep structure is reported only as reached or not reached. We did not use these comparisons to adjust the maps.

### Term search

We computed maps for all 3,228 abstract terms in the same way. Most terms are words of reporting, anatomy or method. From the others, we selected 254 that name a mental function, task, stimulus, state or behaviour and 44 that name a clinical population, in addition to the terms of the 70 functions. We screened the abstracts of the clinical terms by keyword for a second meaning. "Blind" was excluded because 194 of its 288 abstracts use the word only for trial blinding. The most mixed of the terms we kept is "alcohol", which refers to a clinical group in 106 of 130 abstracts.

## Display

A function or searched term is coloured in three bands of mean $z$: 3 to 5, 5 to 10, and 10 or more. **Display threshold** raises the lowest value that is coloured and counted, but the lists and the lesion overlap always use 3. On Julich-Brain and Schaefer, the map shows the atlas's own parcel means. With the other atlases, and for a comparison of two functions, it is drawn on HCP-MMP.

Profiles link to the term's page on neurosynth.org where one exists. That site thresholds its uniformity map at an expected false discovery rate of 0.01, whereas we average the unthresholded map over each area, and the two therefore differ. The [lesion report](lesion-report.md) uses the regions assigned to a function as the territory of that function.

## Validation

### Comparison with random studies

We compared each function with studies drawn at random. For each function, we drew the same number of studies from the whole database 200 times and counted the areas that reached a mean $z$ of 3 (Table 3). For the 70 functions before the exclusion made for error monitoring, 676 of the 2,792 function–area pairs at $z \ge 3$ (24%) were at or below the 95th percentile of the random studies in that area. The number of areas a function reaches follows its number of studies (Spearman $\rho$ = 0.76). The random scores are not stored in a published file.

**Table 3 | Areas reached by six functions and by random studies.** HCP-MMP areas with a mean $z$ of at least 3; the last column gives the mean and the 5th–95th percentiles of 200 draws.

| Function | Studies | Areas | Areas, random studies |
| :--- | ---: | ---: | ---: |
| Visual perception | 3,110 | 140 | 132 (126–139) |
| Motor functions | 2,565 | 124 | 121 (114–127) |
| Attention | 1,831 | 119 | 100 (92–108) |
| Language | 1,101 | 95 | 75 (67–82) |
| Emotion | 1,037 | 60 | 72 (65–79) |
| Reward | 922 | 47 | 67 (60–74) |

### Assigned regions

At least one function reaches 278 of the 360 areas and all 16 deep structures. Individual functions reach from 8 areas (intelligence, moral reasoning) to 140 (visual perception). Among the deep structures, reward reaches the accumbens ($z$ 24.7 left, 24.6 right), emotion, fear and face processing reach the amygdala, motor functions reach the pallidum, putamen and thalamus, and long-term memory reaches the hippocampus.

In the overview, 240 of the 360 areas are reached by at least one of the eleven functions, and 231 are coloured. In 16 of these, the two highest association $z$ values differ by less than 0.5, and the colour is uncertain. Motor functions colour 59 areas, visual perception 52, auditory perception 28, working memory 27, language 24, long-term memory 21, emotion 15, social cognition 3 and attention 2. Executive functions and visuospatial abilities colour none, although their own maps reach several areas.

### Parcels of other atlases

**Table 4 | Agreement between parcel means and the vertex map.** Median Dice over the eleven overview functions; the last two columns count assignments to the 70 functions.

| Atlas | Median Dice | Parcels | Parcels without a function | Median functions per parcel |
| :--- | ---: | ---: | ---: | ---: |
| HCP-MMP | 0.728 | 360 | 82 | 4 |
| Schaefer | 0.726 | 400 | 110 | 3 |
| Julich-Brain | 0.648 | 278 | 54 | 4 |
| Destrieux | 0.591 | 148 | 48 | 2 |

### Order of a region's functions

We chose the order on seven left-hemisphere regions with an expected function: the amygdala (fear), area 44 (language), hippocampus (episodic memory), p9-46v (working memory), area 4 (motor), fusiform face complex (faces) and V1 (visual). A criterion set beforehand required the expected function to be first in at least five regions and among the first three in all seven. Mean $z$ met it, with five in first place. The association $z$ did not, because it placed faces fourth in the fusiform face complex. On Destrieux and Desikan-Killiany, share times $z$ placed the expected function first in 8 of the 10 parcels nearest to the five cortical test regions, and among the first three in all 10.

## Limitations

A consistency map shows where studies that use a term tend to report activation. It does not test whether the region is selective for the function. Activation of a region therefore does not imply that the function was engaged (reverse inference), and the map cannot predict the effects of damage. Studies are not filtered by the health of their participants, and [Neurosynth extracts coordinates automatically](https://neurosynth.org/faq/), without distinguishing activation from deactivation.

Mean $z$ cannot be compared between functions as an effect size, because it grows with the number of studies. Large literatures reach more areas, and areas engaged by most demanding tasks, such as the anterior insula and intraparietal sulcus, reach several functions. The cut-offs of 3 and 1.96 are applied to regional means and are not statistical tests of a region.

Spatial precision is limited by the 6 mm kernel and by registration fusion, which describes the average of 1,490 people. Areas narrower than the kernel share the values of their neighbours. The orbitofrontal and anterior temporal cortex, where signal dropout is common, reach few functions. NiMARE converted the coordinates of the 16% of studies that report Talairach space, and read the 13% that state no space as MNI. The gap maps of Julich-Brain, about a quarter of the cortex, have no score.

Scores of deep structures are weaker evidence than those of cortical areas, because the kernel is large relative to small nuclei and studies report fewer subcortical coordinates. The cerebellar cortex and the brainstem are not scored. Most of their voxels lie below the whole-brain mean of a map, and averaging over the whole structure cancels strong local peaks. For motor functions, the right cerebellar cortex has a mean $z$ of −1.78, although a reproduction of the map reaches 22.4 there. The functional regions of the cerebellum are described in [cerebellar functions](cerebellar-functions.md). NextBrain nuclei are not scored.

We did not check the maps of searched terms against their names or against lesion studies. A population map shows where studies of a clinical group report coordinates, which are not all of activation. Of the 3,529 studies behind the clinical terms, 1,806 have abstracts that never mention activation, and 842 mention atrophy, grey or white matter, metabolism, perfusion or amyloid.

## Code availability

Code
: [`scripts/derive_domain_scores.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/derive_domain_scores.py) (70 functions), [`scripts/derive_term_scores.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/derive_term_scores.py) (all terms), [`scripts/measure_region_functions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/measure_region_functions.py) (Table 4 and order), [`brain_model/layers/neuropsych_domains.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/neuropsych_domains.py), [`brain_model/layers/neurosynth_terms.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/neurosynth_terms.py)

Configuration
: [`config/neuropsych-domains.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/neuropsych-domains.yaml), [`config/neurosynth-terms.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/neurosynth-terms.yaml)

Tests
: [`tests/test_neuropsych_domains.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_neuropsych_domains.py), [`tests/test_neurosynth_terms.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_neurosynth_terms.py)

```bash
# 70 functions; the first run segments the template with FreeSurfer 8.2
uv run --with nimare==0.22.1 --with nilearn==0.13.1 python scripts/derive_domain_scores.py
# all terms, on a Slurm cluster; set SLURM_ACCOUNT and NEUROSYNTH_TERMS_WORK (work directory)
bash scripts/derive_term_scores_submit_rorqual.sh <tasks> <cpus-per-task> <gb-per-cpu> <fresh output folder>
```
