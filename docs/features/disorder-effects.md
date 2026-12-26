# Disorder effects

For a selected Desikan-Killiany region or FreeSurfer deep structure, the region sheet lists the disorders whose patients differ from controls in that region's cortical thickness or volume, and can paint one disorder's differences on the brain (Fig. 1a,b). The values are the ENIGMA consortium's case–control effect sizes, as the ENIGMA Toolbox republishes them (Larivière et al. 2021): 21 tables for eleven disorders, with patient groups of 297 to 4,392 people where a table gives its count, scanned at many sites. The short list and the brain paint show a difference only where it survives a false discovery rate (FDR) of 5% within its own table. These are 425 regional differences over 84 regions, mostly small (median $\lvert d \rvert$ 0.24; Fig. 2). They come from 398 distinct estimates: six tables give one value for the two hemispheres together, which is listed on both sides. The autism volume table is withheld ([Withheld table](#withheld-table)). Nothing is measured in this brain.

```{figure} figures/disorder-effects-1-light.webp
:alt: Three panels. a, a brain seen from the left with nearly the whole cortex painted dark blue. b, the same view with the cortex hidden, in which the hippocampus and thalamus are dark blue, the lateral ventricle amber and the pallidum pale amber. c, the Case–control differences section of the left hippocampus, listing seven disorders with their effect sizes and a note on the data. A key of the four steps runs under the panels.
:name: fig-disorder-effects-1

**Case–control differences of one disorder, painted on the regions they were reported for.** **a**, [The brain](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=desikan&detail=aseg&view=left&region=aseg:left:17) from the left with the Desikan-Killiany atlas and aseg structures, after the Schizophrenia row of **Case–control differences** was activated for the left hippocampus. Schizophrenia has a significant difference in 78 of the 84 regions, and the cortex is thinner in 66 of them (dark blue for $d \le -0.2$, n = 61; paler blue, n = 5). **b**, [The same](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=desikan&detail=aseg&view=left&region=aseg:left:17&cortex=0) with the cortex hidden. The hippocampus (outlined) and the thalamus are smaller (dark blue), the lateral ventricle is larger (amber), and the left pallidum is larger by less than 0.2 (paler amber). **c**, The **Case–control differences** section of the left hippocampus, with the seven disorders that differ there, their Cohen's $d$ for volume, patients minus controls, and the strip that names the painted disorder. The key gives the four steps, split at $\lvert d \rvert = 0.2$. The paint is not written to a link, so each link opens the selection and the row paints. Regions with no significant difference keep their tissue colour. Values are the ENIGMA consortium's, and nothing is measured in this brain. Scale bars are valid at the depth of the camera's target.
```

## Data

| Input | Detail |
| :--- | :--- |
| Source | ENIGMA Toolbox repository ([MICA-MNI/ENIGMA](https://github.com/MICA-MNI/ENIGMA)) at commit `b08974b`, `enigmatoolbox/datasets/summary_statistics`; BSD 3-Clause, whose licence ships as `public/models/licenses/ENIGMA-Toolbox-BSD-3-Clause.txt`. Toolbox paper: PubMed identifier (PMID) 34194050 |
| Tables | One case–control comparison per disorder and measure, each SHA-256 pinned in `config/disorder-effects.yaml`: cortical thickness on the 68 Desikan-Killiany regions and volume of 16 structures (accumbens, amygdala, caudate, hippocampus, pallidum, putamen, thalamus, lateral ventricle, each side). The attention-deficit/hyperactivity disorder (ADHD) volume table reports 14 of the 16 and has no lateral ventricle |
| Disorders | Schizophrenia (thickness PMID 29960671, volume 26033243); bipolar disorder (adults 28461699; bipolar I 26857596); major depressive disorder (adults 27137745; 26122586); obsessive-compulsive disorder, OCD (adults 29377733; adults 27609241); ADHD (all ages 31014101; all ages 28219628); autism spectrum disorder (thickness, meta-analysis 29145754); 22q11.2 deletion syndrome (29895892; 32046535); left and right temporal lobe epilepsy (TLE) with hippocampal sclerosis and genetic generalised epilepsy (29365066); Parkinson's disease (34288137). Every PMID was checked against PubMed by its digital object identifier (DOI), and the records were read again on 2026-12-10. Three carry errata: van Erp et al. 2016 ([10.1038/mp.2015.118](https://doi.org/10.1038/mp.2015.118)), Boedhoe et al. 2017 ([10.1176/appi.ajp.2016.17310correction](https://doi.org/10.1176/appi.ajp.2016.17310correction), [10.1176/appi.ajp.2017.1742correction](https://doi.org/10.1176/appi.ajp.2017.1742correction)) and Hoogman et al. 2017 ([10.1016/S2215-0366(17)30213-4](https://doi.org/10.1016/S2215-0366(17)30213-4)); which of them the toolbox's tables reflect is not stated |
| Effect size | Cohen's d, patients minus controls (`d_icv` in the Toolbox). Adjustments depend on the study and measure. For example, [Hibar et al.](https://pmc.ncbi.nlm.nih.gov/articles/PMC5668195/) adjusted cortical thickness for age and sex and included intracranial volume in the separate surface area analysis. |
| Left out | The toolbox's surface-area tables (one measure keeps the section to one list), the anorexia, antisocial-behaviour, psychosis-risk and schizotypy tables (not documented by the toolbox page), every subgroup comparison, and the autism volume table (withheld) |

## Method

`scripts/fetch_disorder_effects.py` downloaded each table at the pinned commit, checked its SHA-256 and read every row that carries a d. From each row it kept the region and d, rounded to three decimals. From each table it kept the median patient and control counts where the table gives them, reading a thousands separator as part of the count (some tables write `"1,465"`).

A row was called significant where its table's FDR stayed below 0.05. Where every row of a table has an FDR-corrected p, that p decided (14 of the 21 tables). Otherwise the Benjamini–Hochberg procedure was run over the table's uncorrected p (7 tables; SciPy 1.18.1, `scipy.stats.false_discovery_control`, method `bh`). A p written `"<0.001"` was read as 0.001, which only makes the test more conservative. The standard error (SE) and confidence interval (CI) columns do not decide significance, because the OCD and Parkinson's disease tables give them in millimetres of thickness, not in units of d (Parkinson's disease, left banks of the superior temporal sulcus: d −0.104 with a CI of −0.040 to −0.012; the CI is the source table's and is not kept in the derived file). Where every interval of a table is centred on its d (12 tables), each is read against its row's p: an interval that excludes zero beside p ≥ 0.05, or that includes zero beside p < 0.05, stops the run.

That check found one misprinted table. In the schizophrenia volume table the p values of the left pallidum, putamen, thalamus and lateral ventricle sit one row too low, with the ventricle's on the pallidum's row: the left thalamus has d −0.30 and a CI of −0.44 to −0.16 beside p = 0.514. `p_from_row` in the config moves the four back. Each then agrees with its own d and SE, and with Table 2 of van Erp et al. (2016), which reports both sides together: thalamus p = 1.31 × 10⁻⁶, putamen 0.36, pallidum 0.02, lateral ventricle 1.38 × 10⁻⁹. The file on the toolbox's main branch still had the error on 2026-12-21. Before the correction Planum showed the left putamen as larger and gave no difference in the left thalamus.

The autism thickness table exchanges its patient and control counts. van Rooij et al. (2018) enrolled 1,571 patients and 1,651 controls, yet Table 2 of the paper counts up to 1,657 patients per cortical region, and the toolbox's file repeats the exchange with medians of 1,058 patients and 976 controls. `groups_swapped` in the config puts the two counts back. The differences do not depend on it: their direction agrees with the paper's text.

### Stricter corrections in the papers

Three papers used a stricter correction than a 5% FDR within each table, so the list holds differences those papers do not call significant. The config gives each paper's threshold and count (`paper_p`), and the run stops if the table does not hold that count.

| Table | The paper's correction | Significant in the paper | Listed by Planum |
| :--- | :--- | ---: | ---: |
| Parkinson's disease, thickness | Bonferroni over the regions | 38 of 68 | 53 |
| Parkinson's disease, volume | Bonferroni over the volumes | 4 of 16 | 9 |
| Bipolar I disorder, volume | One FDR over all 225 tests of the study, p < 4.91 × 10⁻³ | 6 of 16 | 8 |
| Left TLE, thickness | Bonferroni over all 336 comparisons of the study, p < 1.49 × 10⁻⁴ | 15 of 68 | 34 |
| Left TLE, volume | The same | 7 of 16 | 10 |
| Right TLE, thickness | The same | 6 of 68 | 27 |
| Right TLE, volume | The same | 5 of 16 | 9 |
| Genetic generalised epilepsy, thickness | The same | 2 of 68 | 4 |
| Genetic generalised epilepsy, volume | The same | 1 of 16 | 7 |

The 77 differences beyond the papers are 55 in epilepsy (42 cortical regions and 13 volumes), 20 in Parkinson's disease (15 cortical regions and five volumes: left caudate and pallidum, right amygdala, thalamus and lateral ventricle), and the thalamus of both sides in bipolar I disorder. Whelan et al. (2018) give their FDR-adjusted p values in a supplement. In left TLE the toolbox's table prints p = 0 for the left superior temporal gyrus. Its d and SE (−0.399 and 0.111) give p = 3.2 × 10⁻⁴, over the threshold, and Table 3 of the paper leaves it out. A p printed as 0 is therefore computed from d and SE. Each is listed with "not significant in the paper". Across bipolar I and II together, Hibar et al. (2016) report a smaller thalamus (d −0.148, p = 4.27 × 10⁻³), which the study note says. The other four tables whose FDR Planum computes (schizophrenia, depression, OCD and ADHD volumes) list the structures their papers' abstracts report.

### Withheld table

The autism volume table, `asd_meta-analysis_case-controls_SubVol.csv`, matches no analysis published in the paper it is attributed to (van Rooij et al. 2018). Values are Cohen's d:

| Structure | Toolbox table (FDR p) | Paper, mega-analysis | Paper, meta-analysis |
| :--- | ---: | ---: | ---: |
| Pallidum | −0.03 (0.56) | −0.08, significant | −0.09, significant |
| Amygdala | −0.06 (0.28) | −0.08, significant | −0.09, significant |
| Accumbens | −0.05 (0.29) | −0.13, significant | −0.10, significant |
| Thalamus | −0.09 (0.043) | 0.00, not significant | not reported in the text |
| Putamen | −0.03 (0.039) | −0.10, significant | not reported in the text |
| Lateral ventricle | +0.11 (0.031) | +0.11, significant | +0.13, significant |

A d of −0.03 also cannot reach p = 0.039 in about 2,055 people. The paper's supplement was not reached, so the source of the table is unknown. `withheld` in the config keeps it out, and the section and the explorer say so in its place. The thickness table is kept. The paper's meta-analysis reports thicker cortex in three of 11 frontal regions and thinner cortex in eight of nine temporal regions and the supramarginal gyrus. The table gives the eight temporal regions and the supramarginal gyrus in the same direction, two frontal regions that are thicker (superior and rostral middle frontal), and a thinner insula, which the paper's text does not name.

A table with neither p on every row, an unknown structure or a region listed twice stops the run. The checks fixed in the config, listed under Validation, ran on the result. The derived table `data/disorder-effects.json` was written only once all had passed. The script also copied the ENIGMA Toolbox repository's licence, after checking its SHA-256, to the published licences.

At build, `brain_model/layers/disorder_effects.py` carried each cortical row to the Desikan-Killiany region of its name and hemisphere, and each subcortical row to the structure of FreeSurfer's `aseg` segmentation that the config names. A row with no region stops the build. The module published `disorder-effects.json`. For each disorder the file holds its names, each measure's paper, counts, population and note, any withheld measure with its reason, and its significant differences only. It also lists the 84 regions that some table reports. The file is 18 kB, 4 kB gzipped.

## Display

**Case–control differences** sits inside the sheet's **Research data** row and starts closed (Fig. 1c). It appears only for a region that some table reports: a Desikan-Killiany region, one of the 16 `aseg` structures, or a teaching-set unit, which reads the `aseg` structure it stands for. A unit's section names that structure, so both pallidal segments say they show the whole globus pallidus. Opened, it lists every significant difference largest first. Each row has a swatch in the paint's colour, the disorder over a caption line, and d at the row's end. The caption gives the direction (thinner or thicker, smaller or larger), the population where the name does not say it, "both sides together" where one estimate serves the two hemispheres, and "not significant in the paper" where the paper's stricter correction drops the difference. For the left hippocampus the list reads: left temporal lobe epilepsy with hippocampal sclerosis −1.73, 22q11.2 deletion syndrome −0.79, schizophrenia −0.43, bipolar I disorder −0.20, and three more.

In **Anatomy**, a row paints its disorder: every significant difference is coloured on the brain. The cortex is painted on Desikan-Killiany, which the paint chooses as the reader's atlas. A ruled strip names the painted disorder with its paper and **Restore previous view**, which ends the paint. Where the table reports both sample counts, the strip shows the median number of patients and the median number of controls across regions. It also states what the paper found beyond the table: the age result of the two ADHD studies and the stricter corrections above. A withheld table is named under the list. Another tab or another atlas also ends the paint, and a masthead colour lifts it. Painting a disorder ends a connectivity paint and the reverse. The paint is not written to links. The lateral ventricles paint only where FreeSurfer's segmentation is shown: the teaching set has no unit for them.

The scale (`d_scale`) has two steps each way, split at Cohen's conventional small effect, 0.2. It was chosen after the significant |d| were measured (median 0.24, 90th percentile 0.47, maximum 1.91; n = 431 differences, before the autism volumes were withheld) and three steps each way were tried. No six colours stayed apart from the cortex, deep grey and ventricle tissue colours under dichromacy. Thinner or smaller differences take sRGB (105, 130, 245) where |d| is below 0.2 and (10, 25, 130) where it is 0.2 or more. Thicker or larger differences take (252, 190, 25) and (175, 90, 0) on the same split. Each differs from those three tissue colours by an OKLab ΔE of at least 13.0 and from the others by at least 28.2, under normal vision and simulated protanopia and deuteranopia (Machado, Oliveira & Fernandes 2009, severity 1; IEEE Trans. Vis. Comput. Graph. 15, 1291–1298, [doi:10.1109/TVCG.2009.113](https://doi.org/10.1109/TVCG.2009.113)).

```{figure} figures/disorder-effects-2-light.webp
:alt: A dot plot with one row per disorder and Cohen's d on the horizontal axis. Most dots lie between minus 0.6 and 0, schizophrenia and the epilepsies reach further left, and 22q11.2 deletion syndrome spreads to both sides. Dots are coloured in two blues below zero and two ambers above.
:name: fig-disorder-effects-2

**Distribution of the published case–control differences, by disorder.** Every significant case–control difference of `disorder-effects.json` (n = 425 regional differences from 398 estimates, Cohen's $d$, patients minus controls), by disorder, with the number of differences beside each row. An estimate that serves both hemispheres is drawn on both sides. Of the 425, 343 are negative and 91% have $\lvert d \rvert < 0.5$ (median $\lvert d \rvert$ 0.24). In 22q11.2 deletion syndrome 56 of 69 are positive; in every other disorder most are negative. Each dot is one Desikan-Killiany region or aseg structure. Colours are the viewer's four steps, and the dashed lines mark $d = \pm 0.2$, where the steps divide. This figure excludes differences that did not survive a false discovery rate of 5% within their own table. The bilateral explorer shows these estimates as hollow dots.
```

### Explore both hemispheres

**Explore both hemispheres · all estimates** opens the complete case–control tables in **Case–control differences**. The default region is the one reported for the current selection. Each row pairs the two sides of one region in one study. Select a study name to see all its regions, or a region name to follow that pair across studies. Thickness and volume use separate controls and separate, symmetric scales. A hemisphere button opens its atlas region. In Anatomy the paint command still shows only the differences passing the threshold, for both measures.

The 906 regional values come from the repository's `data/disorder-effects.json`, derived from the pinned [ENIGMA Toolbox](https://pubmed.ncbi.nlm.nih.gov/34194050/) tables above. This file loads with the dialog. They hold 807 distinct estimates: the six tables that pool the hemispheres repeat 99 of theirs on the other side, and their rows show one dot for both. Filled dots denote the 425 values passing the within-table correction. Hollow dots show the remaining ones. A zero is the reported value at the available precision. The [ADHD volume study](https://pubmed.ncbi.nlm.nih.gov/28219628/) has a zero for each pallidum in the Toolbox file and no entry for either lateral ventricle. These are separate patient–control comparisons. [A difference in significance does not establish a difference in effects](https://doi.org/10.1038/nn.2886). The display supplies no interaction test or individual prediction.

Each **Study and data file** disclosure names the exact file, its primary article, applicable correction notices, any p values moved between rows, any exchanged counts, the paper's result beyond the table, median available counts and whether the pipeline took published FDR results or used [Benjamini–Hochberg](https://doi.org/10.1111/j.2517-6161.1995.tb02031.x). The CSV contains one row per side of each pair in the current view. It carries the revision and source digest, article links and the full ENIGMA Toolbox BSD 3-Clause notice in the first row. Unreported values are blank with a separate status.

Before displaying a table, `studyGrid` verifies the archived validation results, source revision, FDR threshold, paper, file name, counts, correction method, unique side and region matches, and agreement with every retained estimate in the published atlas. The mapping uses Desikan-Killiany names and the explicit FreeSurfer label ids in `config/disorder-effects.yaml`. A mismatch withholds the table. The ADHD ventricular pair is the only allowed gap. The autism volume table is withheld by the config and is named by its reason, not as a mismatch.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Left TLE with hippocampal sclerosis | Left hippocampus is the largest volume loss of the 16 structures (Whelan et al. 2018) | passes: d −1.73; right hippocampus −0.20; left thalamus next, −0.84 |
| Right TLE with hippocampal sclerosis | Right hippocampus is the largest volume loss | passes: d −1.91; left hippocampus −0.17; right thalamus −0.73 |
| Schizophrenia | Both hippocampi smaller, both lateral ventricles larger (van Erp et al. 2016) | passes: −0.43, −0.43; +0.35, +0.34 |
| Schizophrenia, left side | Thalamus smaller, pallidum larger, no difference in the putamen (van Erp et al. 2016, Table 2) | passes: −0.30, +0.19; putamen +0.05, not significant |
| Intervals | In the 12 tables whose intervals are in units of d, no interval contradicts its row's p at 0.05 | passes after the four moved values |
| FDR route | Where a table publishes both, Benjamini–Hochberg over its uncorrected p reproduces its own FDR decisions in at least 85% of rows | passes: 87.5–100%, median 100% (n = 13 tables) |
| Stricter corrections | The rows below each paper's threshold are the ones the paper reports | passes: Parkinson's disease 20 left and 18 right cortical regions, left amygdala, thalamus and putamen, right putamen; bipolar I hippocampus, amygdala, lateral ventricle; epilepsy as in Tables 2 and 3 of Whelan et al. (2018) |
| `tests/test_disorder_effects.py` | The reading, significance and refusal rules under Method hold on constructed tables and on the published file | passes |
| `web/src/lib/core/catalog/disorder-effects.test.ts` | Rows largest first, a teaching unit reading its structure's; colours by direction and the split; files naming a region no table reports, or a zero d, refused | passes |
| `web/src/features/inspector/inspector.svelte.test.ts` INSP-54 | The left hippocampus lists 7 disorders largest first in a section that starts closed; a row paints its disorder; the strip gives the paper and **Restore previous view**; another tab offers no paint | passes |
| `brain_model.validate` | The published file equals the assignment recomputed from the manifest's regions; the shipped licence has its pinned SHA-256 | passes |
| `bilateral-effects.test.ts` | Both anatomies: identity, coverage and threshold decisions for all 21 tables, the studies that pool the hemispheres, the rows beyond a paper's correction, the withheld table, and a study withheld on any mismatch | passes |

The criteria on epilepsy, the schizophrenia hippocampi and ventricles, and the FDR route were fixed in `config/disorder-effects.yaml` (`validation`) before the derivation was written, and the derivation stops when one fails. The two epilepsy values had been measured on these tables on 2026-11-12, before anything was built.

`tests/test_disorder_effects.py` checks each rule on its own. The table's FDR decides where present and Benjamini–Hochberg otherwise, with `"<0.001"` as its bound and thousands separators read. Tables without p, unknown structures and repeated regions stop the run. A check fails when another structure loses more. Definitions without both names, with a third colour, a repeated id or a quoted PMID are refused, as is derived data with a failed check. Every row reaches its region, a row without one stops the build, and only significant rows are published.

Of the 84 reported regions, those with a significant difference number 78 in schizophrenia (74 smaller), 69 in 22q11.2 deletion syndrome (56 larger, 50 of them cortical regions that are thicker), 64 in bipolar disorder, 62 in Parkinson's disease, 44 in left TLE, 36 in right TLE, 24 in autism, 16 in ADHD, 15 in major depression, 11 in genetic generalised epilepsy and 6 in OCD. Counted as distinct estimates, those of the six pooled tables halve: autism 12, ADHD 8, bipolar disorder 60, depression 14 and OCD 4. `brain_model.validate` writes each disorder's count, with how many of its differences are smaller and how many larger, to `validation.json` (`disorder_effects`).

## Limitations

The values are group differences between patients and controls scanned elsewhere, not measurements of this brain. The two groups overlap at every effect size shown: by about 92% at d 0.2, 81% at 0.47 (the 90th percentile) and 34% at 1.91, the largest, taking both as normal with equal variance. A difference between averages does not describe one person.

Medication, illness duration, comorbidity and site differ between cohorts and are only partly adjusted for. ENIGMA's tables are cross-sectional: a difference is not a cause and not a progression.

Significance is decided within each table. The eleven disorders were not corrected against one another.

Several tables are narrower than their disorder's name. Each row of the list names the population of an adult table, of the bipolar I table or of the ADHD tables, which pool all ages.

The ADHD tables average over an age effect. In Hoogman et al. (2019) cortical thickness was lower in children only, in the fusiform gyrus and temporal pole, with no difference in adolescents or adults. In Hoogman et al. (2017), whose participants were 4 to 63 years old with a median age of 14, the volume differences were largest in children and not significant in adults.

Six tables give one estimate for the two hemispheres together: the volumes of bipolar I disorder, depression, OCD and ADHD, and the thickness of ADHD and autism. A left and a right region then carry the same number, which is no evidence that the two sides are alike.

The autism thickness table is the paper's meta-analysis across sites. In its main analysis, a mega-analysis of the pooled participants, three of the 12 regions listed do not differ: the superior temporal gyrus (p = 0.062), supramarginal gyrus (0.079) and insula (0.113). The mega-analysis also finds thicker cortex in six regions the table does not list: the medial orbitofrontal cortex, pars triangularis, pars orbitalis, frontal pole, posterior cingulate and isthmus cingulate. The study note says so. Two tables give no patient or control count: the subcortical table of schizophrenia and the cortical table of 22q11.2 deletion syndrome.

Desikan-Killiany is reported per gyrus. A difference in a large region, such as the superior frontal gyrus, says nothing about where in it.

## Code availability

Code
: [`scripts/fetch_disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_disorder_effects.py), [`brain_model/layers/disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/disorder_effects.py), [`web/src/lib/core/catalog/disorder-effects.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/catalog/disorder-effects.ts)

Configuration
: [`config/disorder-effects.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/disorder-effects.yaml); derived table in [`data/disorder-effects.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/disorder-effects.json)

Tests
: [`tests/test_disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_disorder_effects.py), `web/src/lib/core/catalog/disorder-effects.test.ts`, `web/src/features/inspector/inspector.svelte.test.ts`, `brain_model.validate`

```bash
uv run python scripts/fetch_disorder_effects.py --record   # tables cached in data/cache/disorder-effects
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_disorder_effects.py
npm test --prefix web
```
