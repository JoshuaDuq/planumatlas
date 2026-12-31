---
search_title: ENIGMA cortical thickness and volume differences in brain disorders
---

# Disorder effects

We assigned published differences in cortical thickness and subcortical volume between patients and controls to the regions for which they were reported, for eleven disorders (Fig. 1). The effect sizes come from 21 tables of the ENIGMA consortium, republished by the ENIGMA Toolbox (Larivière et al., 2021; [doi:10.1038/s41592-021-01186-4](https://doi.org/10.1038/s41592-021-01186-4)). A difference is displayed if it survives a false discovery rate (FDR) of 5% in its table. This leaves 425 differences over 84 regions, most of them small (median $\lvert d \rvert$ 0.24; Fig. 2). Three of the source papers used a stricter correction, under which 77 of these differences are not significant. The values are averages of groups scanned at many sites and describe neither the subject on screen nor an individual patient.

```{figure} figures/disorder-effects-1-light.webp
:alt: Three panels. a, a brain seen from the left with nearly the whole cortex painted dark blue. b, the same view with the cortex hidden, in which the hippocampus and thalamus are dark blue, the lateral ventricle amber and the pallidum pale amber. c, the Case–control differences section of the left hippocampus, listing seven disorders with their effect sizes and a note on the data. A key of the four steps runs under the panels.
:name: fig-disorder-effects-1

**Case–control differences in schizophrenia, and the disorders listed for one region.** **a**, [Left view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=desikan&detail=aseg&view=left&region=aseg:left:17) with the differences in cortical thickness in schizophrenia on the Desikan-Killiany regions. The cortex is thinner in 66 of 68 regions ($d \le -0.2$ in 61, dark blue; $d > -0.2$ in 5, light blue). **b**, [The same view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=desikan&detail=aseg&view=left&region=aseg:left:17&cortex=0) without the cortex. The hippocampus (outlined) and the thalamus are smaller (dark blue), the lateral ventricle is larger (dark amber) and the left pallidum is larger by less than 0.2 (light amber). **c**, **Case–control differences** for the left hippocampus: Cohen's $d$ for volume, patients minus controls, in the seven disorders with a significant difference. The links open the view without the colouring, which appears once a disorder is chosen in the list. The brain is `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). Scale bars are valid at the depth of the camera's target.
```

## Data

The tables are in the [ENIGMA Toolbox repository](https://github.com/MICA-MNI/ENIGMA) (commit `b08974b`, `enigmatoolbox/datasets/summary_statistics`; BSD 3-Clause licence). Each compares patients with controls in the thickness of the 68 Desikan-Killiany regions or the volume of 16 structures: the accumbens, amygdala, caudate, hippocampus, pallidum, putamen, thalamus and lateral ventricle of each side (Table 1).

**Table 1 | Source tables and displayed differences.** The number after each study is its PubMed identifier. Patients and controls are medians over the regions of the table. The last column counts the regions with a difference at an FDR of 5% and, in parentheses, those also significant under the paper's stricter correction. TLE, temporal lobe epilepsy with hippocampal sclerosis.

| Disorder | Measure | Study | Patients | Controls | Displayed |
| :--- | :--- | :--- | ---: | ---: | ---: |
| Schizophrenia | Thickness | van Erp et al., 2018 ([29960671](https://pubmed.ncbi.nlm.nih.gov/29960671/)) | 4,392 | 5,033 | 66 |
| | Volume | van Erp et al., 2016 ([26033243](https://pubmed.ncbi.nlm.nih.gov/26033243/)) | not given | not given | 12 |
| Bipolar disorder, adults | Thickness | Hibar et al., 2018 ([28461699](https://pubmed.ncbi.nlm.nih.gov/28461699/)) | 1,834 | 2,574 | 56 |
| Bipolar I disorder | Volume\* | Hibar et al., 2016 ([26857596](https://pubmed.ncbi.nlm.nih.gov/26857596/)) | 1,304 | 2,522 | 8 (6) |
| Major depressive disorder, adults | Thickness | Schmaal et al., 2017 ([27137745](https://pubmed.ncbi.nlm.nih.gov/27137745/)) | 1,896 | 7,645 | 13 |
| Major depressive disorder | Volume\* | Schmaal et al., 2016 ([26122586](https://pubmed.ncbi.nlm.nih.gov/26122586/)) | 1,682 | 7,037 | 2 |
| Obsessive-compulsive disorder, adults | Thickness | Boedhoe et al., 2018 ([29377733](https://pubmed.ncbi.nlm.nih.gov/29377733/)) | 1,478 | 1,420 | 2 |
| | Volume\* | Boedhoe et al., 2017 ([27609241](https://pubmed.ncbi.nlm.nih.gov/27609241/)) | 1,442 | 1,421 | 4 |
| Attention-deficit/hyperactivity disorder (ADHD), all ages | Thickness\* | Hoogman et al., 2019 ([31014101](https://pubmed.ncbi.nlm.nih.gov/31014101/)) | 2,234 | 1,926 | 6 |
| | Volume\*† | Hoogman et al., 2017 ([28219628](https://pubmed.ncbi.nlm.nih.gov/28219628/)) | 1,651 | 1,471 | 10 |
| Autism spectrum disorder | Thickness\* | van Rooij et al., 2018 ([29145754](https://pubmed.ncbi.nlm.nih.gov/29145754/)) | 976 | 1,058 | 24 |
| 22q11.2 deletion syndrome | Thickness | Sun et al., 2020 ([29895892](https://pubmed.ncbi.nlm.nih.gov/29895892/)) | not given | not given | 56 |
| | Volume | Ching et al., 2020 ([32046535](https://pubmed.ncbi.nlm.nih.gov/32046535/)) | 429 | 328 | 13 |
| Left TLE | Thickness | Whelan et al., 2018 ([29365066](https://pubmed.ncbi.nlm.nih.gov/29365066/)) | 412 | 1,344 | 34 (15) |
| | Volume | Whelan et al., 2018 | 413 | 1,409 | 10 (7) |
| Right TLE | Thickness | Whelan et al., 2018 | 338 | 1,291 | 27 (6) |
| | Volume | Whelan et al., 2018 | 336 | 1,278 | 9 (5) |
| Genetic generalised epilepsy | Thickness | Whelan et al., 2018 | 297 | 1,046 | 4 (2) |
| | Volume | Whelan et al., 2018 | 362 | 1,204 | 7 (1) |
| Parkinson's disease | Thickness | Laansma et al., 2021 ([34288137](https://pubmed.ncbi.nlm.nih.gov/34288137/)) | 2,281 | 1,164 | 53 (38) |
| | Volume | Laansma et al., 2021 | 2,272 | 1,149 | 9 (4) |

\* One estimate for the two hemispheres together, assigned to both sides. The 425 differences therefore correspond to 398 estimates. † No values for the lateral ventricles.

Effect sizes are Cohen's $d$, patients minus controls (`d_icv` in the Toolbox), so a negative value means a thinner cortex or a smaller volume in patients. The covariates differ between studies and measures and are given in each paper. For example, [Hibar et al. (2018)](https://pmc.ncbi.nlm.nih.gov/articles/PMC5668195/) adjusted cortical thickness for age and sex, and included intracranial volume in a separate analysis of surface area.

Correction notices have been published for three of the papers: van Erp et al., 2016 ([10.1038/mp.2015.118](https://doi.org/10.1038/mp.2015.118)), Boedhoe et al., 2017 ([10.1176/appi.ajp.2016.17310correction](https://doi.org/10.1176/appi.ajp.2016.17310correction), [10.1176/appi.ajp.2017.1742correction](https://doi.org/10.1176/appi.ajp.2017.1742correction)) and Hoogman et al., 2017 ([10.1016/S2215-0366(17)30213-4](https://doi.org/10.1016/S2215-0366(17)30213-4)). The Toolbox does not state whether its tables incorporate them.

We excluded the Toolbox's tables of surface area and of subgroups, and those of anorexia, antisocial behaviour, psychosis risk and schizotypy, which its documentation does not describe. We also withheld the table of subcortical volumes in autism ([below](#withheld-table-of-volumes-in-autism)).

## Method

### Significance

A difference is significant if its FDR-adjusted $p$ is below 0.05. We used the adjusted values printed in the table where every region has one (14 tables). For the other seven we applied the [Benjamini–Hochberg procedure](https://doi.org/10.1111/j.2517-6161.1995.tb02031.x) to the uncorrected $p$ values. A value printed as "<0.001" was read as 0.001.

### Stricter corrections in the source papers

Three papers used a stricter correction, and the region sheet marks each difference that is not significant in its paper. Whelan et al. (2018) applied a Bonferroni correction over all 336 comparisons of their study ($p$ < 1.49 × 10⁻⁴), which excludes 55 of the displayed differences in epilepsy (42 cortical regions and 13 volumes). Laansma et al. (2021) applied one over the regions of each measure, which excludes 20 differences in Parkinson's disease (15 cortical regions and five volumes). Hibar et al. (2016) controlled the FDR over all 225 tests of their study ($p$ < 4.91 × 10⁻³), which excludes the thalamus of both sides in bipolar I disorder.

### Errors in the source tables

We corrected three errors. In the table of volumes in schizophrenia, the $p$ values of the left pallidum, putamen, thalamus and lateral ventricle are printed in each other's rows. The left thalamus, for example, has $d$ = −0.30 with a confidence interval of −0.44 to −0.16 beside $p$ = 0.514. We returned the four values to their rows, where each agrees with its $d$ and standard error and with Table 2 of van Erp et al. (2016). In the 12 tables whose intervals are in units of $d$, no other interval contradicts its $p$ value.

In the table of cortical thickness in autism, the numbers of patients and controls are exchanged. Van Rooij et al. (2018) enrolled 1,571 patients and 1,651 controls, yet Table 2 of the paper counts up to 1,657 patients per region, and the Toolbox repeats the exchange. We restored the two numbers, which do not affect the effect sizes.

In the table of cortical thickness in left TLE, the $p$ value of the left superior temporal gyrus is printed as 0. We computed it from $d$ and the standard error ($p$ = 3.2 × 10⁻⁴). The region is therefore not significant under the paper's correction, in agreement with Table 3 of Whelan et al. (2018).

### Withheld table of volumes in autism

The Toolbox's table of subcortical volumes in autism matches no analysis published in the paper it is attributed to (van Rooij et al., 2018). The paper's mega-analysis found smaller volumes of the pallidum, putamen, amygdala and accumbens ($d$ = −0.08, −0.10, −0.08 and −0.13) and no difference in the thalamus ($d$ = 0.00). Its meta-analysis, after which the table is named, also found a smaller pallidum, amygdala and accumbens ($d$ = −0.09, −0.09 and −0.10). The table gives no significant difference in the pallidum, amygdala or accumbens (FDR $p$ = 0.28–0.56) and a smaller thalamus ($d$ = −0.09, FDR $p$ = 0.043). Its $p$ of 0.039 for the putamen is also not possible with $d$ = −0.03 in about 2,055 people. We did not have access to the paper's supplement, and the origin of the table is unknown. The table of cortical thickness was kept, because its directions agree with those of the paper's meta-analysis.

### Assignment to regions

Each cortical estimate was assigned to the Desikan-Killiany region of the same name and side, and each volume to the corresponding structure of FreeSurfer's automatic subcortical segmentation (aseg). A teaching-set structure shows the values of the aseg structure that contains most of it. Both segments of the pallidum, for example, show those of the whole globus pallidus.

## Display

**Case–control differences**, in the sheet of a region, lists the significant differences from the largest to the smallest, with $d$, its direction and the population studied. Choosing a disorder colours its significant differences on the brain, with the cortex divided by the Desikan-Killiany atlas. Blue is thinner or smaller and amber is thicker or larger, in two steps each, divided at Cohen's conventional small effect ($\lvert d \rvert$ = 0.2). The lateral ventricles are coloured only when FreeSurfer's segmentation is shown. Any other region without colour has no significant difference, was not reported, or belongs to the withheld table.

```{figure} figures/disorder-effects-2-light.webp
:alt: A dot plot with one row per disorder and Cohen's d on the horizontal axis. Most dots lie between minus 0.6 and 0, schizophrenia and the epilepsies reach further left, and 22q11.2 deletion syndrome spreads to both sides. Dots are coloured in two blues below zero and two ambers above.
:name: fig-disorder-effects-2

**Distribution of the displayed differences, by disorder.** Each dot is the Cohen's $d$ (patients minus controls) of one Desikan-Killiany region or aseg structure with a significant difference (n = 425, from 398 estimates). An estimate for both hemispheres together is drawn on each side. The number of differences is given beside each row. Of the 425, 343 are negative, and 91% have $\lvert d \rvert < 0.5$. In 22q11.2 deletion syndrome 56 of 69 are positive, whereas in every other disorder most are negative. Colours are those of the viewer, and the dashed lines mark $d = \pm 0.2$, where the colour steps divide.
```

**Explore both hemispheres · all estimates** shows all 906 regional values of the 21 tables (807 distinct estimates), with the 425 significant differences as filled dots and the others as hollow dots. It does not test for a difference between hemispheres or between disorders, which [cannot be inferred from a difference in significance](https://doi.org/10.1038/nn.2886).

## Validation

We set the following criteria before deriving the published values, although the two epilepsy results had already been seen. All were met.

- In left and right TLE, the hippocampus on the side of the sclerosis had to have the largest volume reduction of the 16 structures (Whelan et al., 2018). Its $d$ was −1.73 (left) and −1.91 (right), followed by the thalamus of the same side (−0.84 and −0.73).
- In schizophrenia, both hippocampi had to be smaller and both lateral ventricles larger (van Erp et al., 2016). The values were −0.43 for each hippocampus, and +0.35 (left) and +0.34 (right) for the ventricles.
- The Benjamini–Hochberg procedure had to reproduce at least 85% of the decisions of each table that gives both adjusted and uncorrected $p$ values. Agreement was 87.5–100% (median, 100%; 13 tables).

For the three papers with a stricter correction, the regions that meet the paper's threshold are those that the paper reports.

## Limitations

The effects are differences between group averages, and the distributions of patients and controls overlap at every effect size shown. If both are taken as normal with equal variance, the overlap is about 92% at $d$ = 0.2, 81% at 0.47 (the 90th percentile of the displayed differences) and 34% at 1.91, the largest. A difference therefore does not describe an individual.

The data are cross-sectional and show neither causes nor progression. Medication, illness duration, comorbidity and site differ between cohorts and are only partly adjusted for. We did not correct across the eleven disorders.

The ADHD tables average over an effect of age. The cortex was thinner in children only (Hoogman et al., 2019), and the volume differences were largest in children and not significant in adults (Hoogman et al., 2017; ages 4 to 63 years, median 14).

The thickness values in autism come from the meta-analysis across sites of van Rooij et al. (2018). In the paper's main analysis, which pools the participants, three of the 12 regions displayed on each side do not differ (superior temporal gyrus, supramarginal gyrus and insula), and six frontal and cingulate regions that are not significant in the table are thicker.

The estimates are averages over whole regions and do not show where in a large region, such as the superior frontal gyrus, a difference lies. In the six tables that pool the hemispheres (Table 1), equal values on the left and right are not evidence of symmetry.

## Code availability

Code
: [`scripts/fetch_disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_disorder_effects.py) (tables, significance and criteria), [`brain_model/layers/disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/disorder_effects.py) (assignment to regions)

Configuration and data
: [`config/disorder-effects.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/disorder-effects.yaml) (source files and checksums, corrections and criteria), [`data/disorder-effects.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/disorder-effects.json) (all 906 values)

Tests
: [`tests/test_disorder_effects.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_disorder_effects.py), `web/src/lib/core/catalog/disorder-effects.test.ts`, `web/src/lib/core/catalog/bilateral-effects.test.ts`

```bash
uv run python scripts/fetch_disorder_effects.py --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```
