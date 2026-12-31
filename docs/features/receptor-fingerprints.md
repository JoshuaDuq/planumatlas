---
search_title: Neurotransmitter receptor densities by brain region
---

# Receptor fingerprints

We assigned published densities of up to 17 neurotransmitter receptors to 30 Julich-Brain areas, the putamen, the globus pallidus and two thalamic nuclei (Fig. 1). The densities were measured by quantitative in vitro autoradiography in post-mortem brains by Zilles, Palomero-Gallagher, Ruland, Amunts and colleagues, and are published on EBRAINS as 36 datasets of two to six donors each. The set of densities of one area is its receptor fingerprint. Each fingerprint was assigned to the atlas regions named after the area or structure in which it was measured, 94 regions in all. The subject on screen was not sampled, and because the published values pool the two hemispheres, left and right regions have the same densities.

```{figure} figures/receptor-fingerprints-1-light.webp
:alt: Four panels. a, a translucent grey brain seen from the left with Area 44 outlined in the inferior frontal gyrus. b, the Receptor densities section of that area, with a bar and a mean ± SD for each of sixteen receptors, grouped by transmitter. c, the same brain with the putamen in orange. d, the Receptor densities section of the putamen, with fifteen receptors.
:name: fig-receptor-fingerprints-1

**Receptor fingerprints of a cortical area and of the putamen.** **a**, [Julich-Brain area 44](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=left&region=julich:left:2&focus=1) of the left hemisphere. **b**, Fingerprint of its ventral part, 44v (9 hemispheres from 5 donors aged 72–79 years). **c**, [Left putamen](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=left&region=learning:left:putamen&focus=1). **d**, Fingerprint of the putamen (3 hemispheres from 2 donors aged 72–77 years). Values are means ± standard deviation in fmol/mg. The length of a bar is the mean divided by the highest mean of the same receptor among the 36 fingerprints. The putamen has the highest D<sub>1</sub> density (252 fmol/mg) and a full bar, whereas the bar of 44v (69 ± 32 fmol/mg) has 27% of that length. Panels **a** and **c** show `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), and scale bars are valid at the depth of the camera's target.
```

## Data

Each dataset gives the mean density of every receptor in one area or structure, its standard deviation (SD) over the sampled hemispheres, and the sex and age of the donors (Table 1). The donors are seven people (AR01–AR07) aged 61 to 79 years, and each of them contributed to at least four datasets. We used version 2.0 of the four hippocampal datasets and version 1.0 of the others. Their DOIs are listed under [receptor datasets](../reference/references.md#receptor-datasets), and their licence is CC BY-NC-SA 4.0 ([terms](../reference/references.md#cc-by-nc-sa-40-receptor-fingerprints-f-tract-cortical-layers)).

**Table 1 | Datasets.** Donors, hemispheres and receptors are numbers per dataset.

| Area or structure measured | Datasets | Donors | Hemispheres | Receptors |
| :--- | ---: | ---: | ---: | ---: |
| 3b, 4p, 7A, 44 (dorsal, ventral), 45, FG1, FG2, PF, PFcm, PFm, PFop, PFt, PGa, PGp, TE 1.0, TE 2.1, hOc1 | 18 | 3–6 | 4–9 | 15–16 |
| hOc2 (dorsal, ventral), hOc3d, hOc3v | 4 | 3 | 6 | 15 |
| IFS1–IFS4, IFJ1, IFJ2 | 6 | 4 | 7 | 17 |
| CA1, CA2, CA3, dentate gyrus | 4 | 3 | 3 | 14 |
| Putamen, globus pallidus, mediodorsal and anterior thalamic nuclei | 4 | 2 | 3 | 15 |

The first group is described in Zilles et al. (2015; [doi:10.1016/j.cortex.2014.07.007](https://doi.org/10.1016/j.cortex.2014.07.007)). Ruland et al. (2022; [doi:10.1016/j.cortex.2022.03.019](https://doi.org/10.1016/j.cortex.2022.03.019)) identified the areas of the inferior frontal sulcus and junction (IFS and IFJ), whose six datasets are documented by that study and by Palomero-Gallagher and Zilles (2018; [references](../reference/references.md#group-data-and-templates)). For the other 12 datasets we cite only the EBRAINS record.

Fourteen receptors were measured in every dataset: AMPA, kainate and NMDA (glutamate); GABA<sub>A</sub> and GABA<sub>B</sub>; M<sub>1</sub>, M<sub>2</sub>, M<sub>3</sub> and α<sub>4</sub>β<sub>2</sub> (acetylcholine); α<sub>1</sub> and α<sub>2</sub> (noradrenaline); 5-HT<sub>1A</sub> and 5-HT<sub>2</sub> (serotonin); and D<sub>1</sub> (dopamine). The benzodiazepine binding site of the GABA<sub>A</sub> receptor was measured in 32 datasets (all but the hippocampal ones), mGluR2/3 (glutamate) in 17, and A<sub>1</sub> (adenosine) in the six of the IFS and IFJ.

We withheld one published value, the SD of D<sub>1</sub> in area IFS1. It is given as 863 fmol/mg, which is the mean of A<sub>1</sub> in the same file, whereas the SD of D<sub>1</sub> is 27–44 fmol/mg in the five neighbouring areas, measured in the same brains. Areas PF, PFcm, PFop, PGa and PGp have no published SD for α<sub>2</sub>.

## Method

Each fingerprint was assigned by name to the corresponding regions of both hemispheres. Cortical and hippocampal fingerprints were assigned to the Julich-Brain area of the same name (60 regions). The dorsal and ventral parts of areas 44 and hOc2 were measured separately, and these two areas have both fingerprints. Fingerprints of the deep structures were assigned to the corresponding structures of FreeSurfer's subcortical segmentation (4 regions), NextBrain (24) and the teaching set (6). A structure measured as a whole gives the same values to each of its subdivisions: the posteroventral putamen, the two segments of the globus pallidus, the five divisions of the mediodorsal nucleus, and the anteroventral, anteromedial and anterodorsal nuclei.

EBRAINS also publishes fingerprints of areas 9, 46 and 47. We excluded them because no Julich-Brain area has these names.

## Display

**Receptor densities**, in the sheet of a region, gives the mean ± SD of each receptor in fmol/mg. Each bar is the mean divided by the highest mean of that receptor among the 36 fingerprints (Fig. 1b,d). Bars can therefore be compared between regions for one receptor, and not between receptors.

**Compare receptor densities** shows two fingerprints side by side with the difference between their means, or one receptor across all datasets, and exports the values as CSV. The difference is not a statistical test. The same donors can contribute to both datasets, and the published values are summaries that do not allow a paired comparison.

## Limitations

Each fingerprint rests on two to six donors aged 61 to 79 years. The number of hemispheres is that of the dataset, and some receptors may have been measured in fewer.

The densities do not show differences between the hemispheres. Ruland et al. (2022) report major differences in the cyto- and receptor architecture of IFS1–IFS4, IFJ1 and IFJ2, which the pooled values cannot reproduce.

The assignment rests on names alone. The densities do not vary within a region, and they do not show how receptors are distributed in the subject.

## Code availability

Code
: [`scripts/fetch_receptor_fingerprints.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_receptor_fingerprints.py) (download and reading), [`brain_model/layers/receptor_fingerprints.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/receptor_fingerprints.py) (assignment)

Configuration
: [`config/receptor-fingerprints.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/receptor-fingerprints.yaml) (source files and checksums, assigned regions, withheld value)

Tests
: [`tests/test_receptor_fingerprints.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_receptor_fingerprints.py), `web/src/lib/core/catalog/receptor-fingerprints.test.ts`

```bash
uv run python scripts/fetch_receptor_fingerprints.py --record   # writes data/receptor-fingerprints.json
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
