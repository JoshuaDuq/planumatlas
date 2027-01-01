---
search_title: How lesion studies of deficits were mapped to brain regions
---

# Deficits

We compiled a catalogue of 222 acquired deficits in adults and mapped them to the atlas regions that published studies of patients associate with them (Fig. 1). The catalogue contains 598 findings from 1,624 PubMed-indexed studies. Each finding cites the studies that support it and any that qualify it, and states its limitations and how the reported anatomy was converted to atlas regions. We mapped 389 findings to 185 distinct regions. The other 209 have no region, because their anatomy or evidence did not meet the criteria below. The catalogue is a curated selection of the literature and does not result from a systematic review. Its clinical accuracy has not been validated, and it does not predict the deficit of an individual patient.

The [deficit catalogue](../deficits/index.md) lists every deficit. The 191 deficits with at least two findings each have a page with the regions, findings and studies.

```{figure} figures/deficits-1-light.webp
:alt: Three panels. a, a brain seen from the right with an opaque beige cortex, the superior frontal gyrus painted magenta and the inferior frontal opercular and triangular parts green, above a key of the two findings with colours. b, the same view with the cortex hidden, in which both putamina and the right caudate and pallidum are painted green among unpainted deep structures. c, the side panel showing the finding "Chronic impairment of emotional speech expression" with its regions, reported finding, and study design and limitations.
:name: fig-deficits-1

**Findings of one deficit profile and their evidence.** **a**, [The expressive aprosodia profile](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=deficits&deficit=aprosodia&view=right) on the brain seen from the right, with each finding in the colour of the key. The first of the three findings has no region and is absent from the key. **b**, The same view with the cortex hidden, showing the deep structures of the third finding (green): both putamina and the right caudate and pallidum. **c**, The third finding, with its regions, reported result, study design and limitations. It rests on a lesion–symptom mapping study of 673 people (Peters et al. 2026, *Cortex*, [10.1016/j.cortex.2026.08.016](https://doi.org/10.1016/j.cortex.2026.08.016), PMID 42767166). All panels show CDMD `sub_013` with the Destrieux atlas and the teaching-set structures. Scale bars are valid at the depth of the camera's target.
```

## Data

The catalogue is published as [`data/neuropsychology.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/neuropsychology.yaml) (revision 2026-12-31; Table 1). Findings were extracted from the full text of 1,557 studies and from the abstract alone of 67. Each profile has between one and six findings, and 534 of the 598 findings cite at least one qualifying study. Of the 567 group studies that support a finding (lesion mapping, meta-analyses and case series), 561 have a recorded number of patients. The other six do not report one for the analysis concerned.

**Table 1 | Contents of the catalogue.**

| Records | Number in each category |
| :--- | :--- |
| 1,624 studies, 1970–2026 | Case series 613, case reports 576, lesion–symptom mapping 416, meta-analyses 19 |
| 222 deficits | Sensorimotor 72; perception and visuospatial abilities 44; language, reading and number 34; attention and executive functions 30; social and emotional functions 27; memory 15 |
| 598 findings | Bilateral 224 (59 of them in patients all affected on both sides), left 138, right 126, either side 110 |
| 820 assignments of a region to a finding | Destrieux parcels 445, FreeSurfer deep structures 148, NextBrain structures 147, teaching-set structures 80 |

## Method

### Study selection

A study is eligible if it is indexed in PubMed, has a DOI and uses one of four patient designs: lesion–symptom mapping, meta-analysis of lesion mapping, case series or case report. Studies that have been retracted or carry an expression of concern are excluded, and published corrections are recorded. The catalogue does not record a search strategy, the studies that were considered and rejected, or an independent second extraction.

Each cited study has one of two roles. A supporting study reports the finding. A qualifying study narrows, extends or opposes it, for example with another task, a different lesion site, an overlapping cohort or a failed replication. Every finding has at least one supporting study.

The number of patients is that of the analysis behind the finding, which can be smaller than the number enrolled. It includes the study's own lesion comparison group and excludes healthy controls and control lesions taken from other studies. A finding that concerns single cases or one subgroup counts only those patients.

### Mapping to regions

We assigned the lesion site reported for each finding to regions of the Destrieux atlas, FreeSurfer's deep structures, NextBrain or the teaching set. The assignment is a judgement, and a note with each finding explains it, including any whole parcel that stands for a part of it.

Some findings have fewer regions than the study reports, or none. A result is not mapped if its anatomy has no parcel, its location is unresolved, its statistics are uncorrected or it rests on normative connectivity. White matter is not mapped, except for the segments of the corpus callosum. Regions that a study only reports as connected to the lesion site are not mapped either. For example, the association of personal neglect with the right postcentral and supramarginal cortex did not survive the study's adjustment for lesion volume and is not mapped.

For 66 findings the main site has no region although other sites do, and the profile states the missing site (for arm paresis, the corticospinal tract). A deficit is included only if at least one of its findings has a region.

Findings are classified by the side of the injury. Left and right findings rest on injury to that side, or on a lesion map of a mixed cohort that is significant on that side alone, and have regions only there. Either-side findings rest on patients injured on one side only, some on the left and others on the right. Bilateral findings rest on injury to both sides or the midline, or on cohorts that mix these with one-sided injury or leave the side unresolved. A field of the catalogue marks the bilateral findings whose supporting patients all had injury on both sides, or injury on one side with reduced blood flow on the other. Profiles label only these “Bilateral”. Findings mapped only to midline structures, such as the corpus callosum, are labelled “Midline”, and the others “Left, right or both”, because one-sided injury was enough in some of their patients or the side is not known.

### Search

A query is compared with the name, domain, synonyms and findings of each deficit. If nothing matches, a side at the start or end of the query is ignored, so “left hemianopia” finds homonymous hemianopia. The name of a syndrome finds the deficits that are among its defining signs and have a finding at its lesion site (Table 2). Weber syndrome therefore finds midbrain ptosis but not hemiparesis, which has no midbrain finding.

**Table 2 | Syndromes found by name.**

| Syndrome | Deficits found | Source |
| :--- | :--- | :--- |
| Weber | Midbrain ptosis | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Benedikt | Midbrain ptosis, Holmes tremor | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Claude | Midbrain ptosis | [Broadley et al. 2001](https://doi.org/10.1007/s004150170030) |
| Parinaud, dorsal midbrain | Vertical gaze palsy, impaired ocular convergence | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Foville | Horizontal gaze palsy | [Schmidt 2000](https://doi.org/10.1007/s003470070090) |
| Wallenberg, lateral medullary | Crossed sensory loss, central Horner syndrome, cerebellar ataxia, dysphagia, ocular lateropulsion | [Schmidt 2000](https://doi.org/10.1007/s003470070090); ocular lateropulsion, [Kim et al. 2004](https://doi.org/10.1212/wnl.62.12.2287) |
| Dejerine, medial medullary | Post-stroke hemiparesis | [Rousslang et al. 2020](https://doi.org/10.25259/JCIS_172_2019) |
| Dejerine–Roussy, thalamic pain | Central post-stroke pain | [Patel et al. 2017](https://doi.org/10.1016/j.jocn.2017.06.025) |
| Gerstmann | Finger agnosia, left–right disorientation, acalculia, acquired dysgraphia | [Ardila 2020](https://doi.org/10.1007/s11910-020-01069-9) |
| Bálint | Simultanagnosia, optic ataxia, acquired oculomotor apraxia | [Rizzo & Vecera 2002](https://doi.org/10.1136/jnnp.72.2.162) |
| Korsakoff | Amnesia | [Arts et al. 2017](https://doi.org/10.2147/NDT.S130078) |
| Pure motor stroke | Post-stroke hemiparesis | [Arboix et al. 2001](https://doi.org/10.1136/jnnp.71.2.239) |
| Dysarthria–clumsy hand | Dysarthria | [Arboix et al. 2004](https://pubmed.ncbi.nlm.nih.gov/14742595/) |

## Display

A profile shows the regions of all its findings together. A region cited by several findings has the colour of the first, and a finding without a region is hatched in the key. With more than three findings some colours can be hard to distinguish, and findings can be shown one at a time. When all the regions are cortical and the cerebellum or brainstem covers some of them, the internal anatomy is hidden if this brings more of them into view, or shows all of them and more than twice as much of the least visible. Each finding gives the number of supporting studies of each design with their patients, and the number of qualifying studies. These counts do not grade the evidence.

The colours stay on the brain when another cortical atlas is chosen if the deficit's regions are all subcortical. Otherwise they are removed, because the cited parcels belong to one atlas, and return when that atlas is chosen again. While they are removed, the squares beside the findings are empty.

The sheet of a region lists the deficits mapped to it, those with the most supporting studies first. For a region of another cortical atlas, it lists the deficits of the Destrieux parcels that cover at least 10% of its pial area. The [lesion report](lesion-report.md#method) ranks deficits by the share of their cited regions that a simulated lesion reaches.

**Compare deficits** lists the regions and publications that two profiles share and exports the evidence as CSV. A shared region does not establish that the lesions overlap, and separate regions do not establish a dissociation. Profiles also link to related [activation maps](functions.md#overlap-with-lesion-findings), [circuits](circuits.md) and, for aphasia, [stroke cases](stroke-cases.md).

## Validation

We have not validated the clinical content of the catalogue. Automated checks cover only the identity and consistency of its records. The title, author surnames, year, DOI and corrections of every study must match its PubMed record, and the other works cited in Planum are checked in the same way by their first author. Every region must exist in the atlas under the recorded name and on the side of the finding.

## Limitations

The number of studies or findings linked to a region does not estimate how often damage there causes a deficit, and the absence of a link is not evidence against an association. Deficits without any mapped finding have no profile.

A case report does not show that the same lesion is required in everyone. Consortium, cohort and registry studies can share participants, and their patient counts cannot be added together. Group associations drawn on one reference brain do not predict an individual patient's deficit, and the catalogue is neither diagnostic nor prognostic.

Mapped regions are atlas labels and do not show the extent of a lesion. A parcel is coloured whole where a study implicated only part of it. Only one level of internal anatomy is displayed at a time, and a structure mapped on another level is not drawn.

## Code availability

Code
: [`web/src/lib/core/clinical/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/clinical) (record checks and search), [`web/src/features/deficits/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/deficits) (display), [`scripts/fetch_references.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_references.py) (citation records), [`web/build/deficit-pages.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/build/deficit-pages.ts) (pages of the deficit catalogue)

Data
: [`data/neuropsychology.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/neuropsychology.yaml) (catalogue), [`data/reference-records.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/reference-records.json) (citation records)

Tests
: `web/src/lib/core/clinical/*.test.ts`, `web/src/lib/core/learning/references.test.ts`, `web/build/deficit-pages.test.ts`

```bash
uv run python scripts/fetch_references.py   # rewrites the citation records from PubMed, Crossref and DataCite
npm run deficit-pages --prefix web          # rewrites the pages of the deficit catalogue
npm test --prefix web -- clinical references deficit-pages
```
