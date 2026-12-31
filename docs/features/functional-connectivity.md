---
search_title: Resting-state functional connectivity by brain region
---

# Functional connectivity

Planum gives the group-average correlation of resting-state functional magnetic resonance imaging (fMRI) signals between the 278 cortical areas of Julich-Brain 3.1. We averaged the published correlations of 200 healthy young adults of the Human Connectome Project (HCP; Domhof et al., 2021). For each area, the ten strongest correlations are listed and all can be displayed on the brain (Fig. 1). A [network matrix](#network-matrix) shows the correlations between 200 parcels sorted by Yeo's seven networks (Fig. 2). Over the 38,503 pairs of Julich-Brain areas, the median correlation was 0.14. An area's mean correlation increased with its size (Spearman $\rho$ = 0.57), and large areas therefore rank high in most lists. The values describe a group and were not measured in either brain shown in Planum.

```{figure} figures/functional-connectivity-1-light.webp
:alt: Three panels. a, a brain seen from above with Julich-Brain areas painted in three violets by their correlation with left area 4a, which is outlined and unpainted, the darkest violet over both central regions. b, the Functional connectivity section of the area, listing its ten strongest correlations from 0.65 down to 0.46 with a note on the data. c, a histogram of the group correlation of all pairs of areas, with most pairs between 0 and 0.3 and the three steps of the scale marked.
:name: fig-functional-connectivity-1

**Resting-state correlations of one area and distribution over all pairs.** **a**, [Julich-Brain areas](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&region=julich:left:48&view=superior&internal=0) seen from above and coloured by their correlation ($r$) with left Area 4a (outlined). The link opens the selected area, and **Paint on the brain** adds the colours. Of the other 277 areas, 11 have $r \ge 0.45$, 46 have $r$ of 0.30–0.45 and 111 have $r$ of 0.15–0.30. The remaining 109, below 0.15, have their tissue colour. **b**, The ten strongest correlations of the same area. The highest is with its right homologue ($r$ = 0.65). **c**, Correlations of all pairs of areas (n = 38,503) in bins of 0.025, coloured by the steps of the scale, with grey below 0.15. Dashed lines, limits of the steps. Values are published to 0.01, and neighbouring bars alternate in height because a bin contains two or three possible values. The scale bar is valid at the depth of the camera's target.
```

## Data

We used the "Atlas based HCP connectomes", version 1.2, on EBRAINS (Domhof et al., 2021; [doi:10.25493/3PMM-FPW](https://doi.org/10.25493/3PMM-FPW); PMID 34746628; CC BY 4.0). The HCP's open-access data use terms also apply. The participants are 200 unrelated adults aged 22–35 years from the HCP S1200 release. For each participant and parcellation, the dataset provides the Pearson correlation coefficient ($r$) between the mean blood-oxygen-level-dependent (BOLD) series of every two parcels. The resting-state data had been denoised by independent component analysis (ICA-FIX), and the four sessions were concatenated, linearly detrended and z-scored, without global signal regression. The dataset contains no group average.

Of the 20 parcellations in the dataset, we used the maximum-probability maps of Julich-Brain 3.1, the Destrieux atlas and the 200 parcels of Schaefer et al. (2018) in their 17-network version. The dataset has no matrix for HCP-MMP1.0 or for Schaefer's 400 parcels.

The group averages are published in `functional-connectivity.json` (Julich-Brain) and `network-connectivity.json` (Schaefer), as $r \times 100$, rounded. [`data/functional-connectivity.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/functional-connectivity.json) contains the results of the tests that these two matrices passed. The other results on this page are not stored in a published file.

## Method

### Group average

We Fisher-z transformed each participant's correlations, averaged every pair over the participants and transformed the mean back to $r$. Right Area PirT is empty in one participant, and its pairs are averages of 199. Each area of the brain then takes the row of the same name and hemisphere. All 278 cortical areas have values. We excluded the other rows of the matrix (subcortical structures, gap maps and empty rows).

### Acceptance criteria

We set criteria for each atlas before reading any group value, and an atlas that fails one is not published. For the motor system, the right homologue had to be among the three strongest partners of left Area 4a in Julich-Brain, and of the left precentral gyrus in Destrieux. For the default mode network in Destrieux, the ten strongest partners of the left posterior-ventral cingulate gyrus had to include a medial prefrontal parcel and the angular gyrus. Julich-Brain 3.1 has no posterior cingulate area. Its seed was left Area p32, with area PGa or PGp of the inferior parietal lobule as the expected partner.

We also required that areas bordering a seed on `fsaverage` make up at most half of its ten strongest partners, in the median over all seeds.

### Network matrix

We sorted the correlations between Schaefer's 200 parcels by Yeo's seven networks (Fig. 2). The 7- and 17-network versions of the parcellation contain the same parcels. We gave each parcel the network of the 7-network parcel with the same centroid, using the tables of the parcellation's authors (ThomasYeoLab/CBIG, MIT licence). The 17-network names do not indicate it reliably ([functional networks](functional-networks.md#the-17-networks)).

The dataset does not name the rows of this matrix, which we read in the order of the 17-network parcellation, as its processing script indicates. To test this order, we correlated $r$ with the distance between the centroids of the two parcels. Spearman's $\rho$ was −0.230, lower than under all of 1,000 random orders (−0.065 to 0.060). The test does not distinguish this order from that of the 7-network version, for which $\rho$ was −0.183.

We first built the matrix from Julich-Brain, with each area in the network that covers most of it. Our criterion, set beforehand, was that the mean correlation (Fisher-z) within each network, excluding the diagonal, exceed the mean with every other network. Only four of the seven networks met it. Salience / ventral attention (0.21 within, 0.22 with dorsal attention), frontoparietal control (0.22, 0.25) and limbic (0.04, 0.08) did not. The last two also failed when we kept only the areas with at least half, or 70%, of their surface in one network. We therefore used Schaefer's parcels, each of which belongs to a single network by construction.

```{figure} figures/functional-connectivity-2-light.webp
:alt: The Correlation matrix dialog on a dark ground. On the left, a square matrix of Schaefer's 200 parcels in magma colours, dark for weak and pale yellow for strong correlation, with coloured strips for Yeo's seven networks along the top and left edges and bright square blocks along the diagonal; a scale from 0 to 0.65 below it. On the right, a seven-by-seven table of mean correlations between networks, the diagonal in bold, then notes, three source links and a Save PNG button.
:name: fig-functional-connectivity-2

**Resting-state correlations between Schaefer's 200 parcels, sorted by Yeo's seven networks.** Panel opened with **Correlation matrix** in the key of [**Yeo 7 networks**](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=network). Left, group-average $r$ of every pair of parcels, from 0 to 0.65. Within each network, the parcels of the left hemisphere precede those of the right. Coloured strips, networks; white lines, borders between networks; grey, diagonal. Right, mean correlation (Fisher-z) between networks, with the mean within each network in bold. The value within the limbic network (underlined) is lower than its mean with the default mode network. Values are averages of 200 healthy young adults (Domhof et al., 2021).
```

## Display

In the region sheet of a Julich-Brain area, **Functional connectivity (resting fMRI)** lists the ten strongest partners. These can include areas that border the selected one. **Paint on the brain** colours the other areas in three steps, which begin at $r$ of 0.15, 0.30 and 0.45. We set the lowest step at the median correlation, rounded up to a multiple of 0.05. Pairs below it, 51.8% of the total, have no colour. The scale has no negative range, because only 1.5% of the pairs are negative.

The network matrix is the same for both brains. Its colour scale ends at the 99th percentile of the pairs, rounded up to a multiple of 0.05 (0.65). Values below 0 have the darkest colour.

## Validation

Julich-Brain met the criteria for the seeds and for bordering areas. Right Area 4a was the strongest partner of left Area 4a, and PGa and PGp were the sixth and ninth partners of left Area p32. The median share of bordering areas among the ten strongest partners was 0.20 (quartiles, 0.1–0.3).

Destrieux failed the default mode criterion and is not published. The strongest partners of the left posterior-ventral cingulate gyrus were the precuneus, the calcarine and parieto-occipital sulci, the right posterior-ventral cingulate gyrus, and the lingual and middle occipital gyri. The other criteria were met.

In the network matrix, the median $r$ over 19,900 pairs was 0.233 (95th percentile, 0.511), and 0.58% of the pairs were negative. Six of the seven networks met the criterion that Julich-Brain had failed (Table 1). The limbic parcels lie in the orbitofrontal cortex and the temporal pole, where fMRI loses signal, and we published the matrix with this exception.

**Table 1 | Mean correlation within and between networks.** Fisher-z means over pairs of Schaefer's 200 parcels, excluding the diagonal. Every network except limbic correlates more within itself than with any other.

| Network | Parcels | Within | Highest with another network |
| :--- | ---: | ---: | :--- |
| Visual | 29 | 0.54 | 0.37 (dorsal attention) |
| Somatomotor | 35 | 0.49 | 0.36 (dorsal attention) |
| Dorsal attention | 26 | 0.46 | 0.37 (visual) |
| Salience / ventral attention | 22 | 0.41 | 0.35 (dorsal attention) |
| Limbic | 12 | 0.12 | 0.16 (default mode) |
| Frontoparietal control | 30 | 0.34 | 0.28 (dorsal attention) |
| Default mode | 46 | 0.32 | 0.21 (frontoparietal control) |

## Limitations

The values are averages of healthy young adults at rest. They do not describe an individual, with or without a lesion. A correlation is not evidence of a connection, because two areas can correlate through a third or through shared noise.

Correlations between Julich-Brain areas increase with the size of the areas, because the mean of a larger number of voxels contains less noise. The areas contain 12 to 1,558 voxels of 2 mm (median, 218). An area's mean $r$ follows its number of voxels ($\rho$ = 0.57 over 278 areas; 0.61 without the orbitofrontal and ventral temporal cortex). [Achard et al. (2023)](../reference/references.md#group-data-and-templates) reported 0.55 for the same estimator in other data. Over all pairs, $r$ follows the product of the two sizes ($\rho$ = 0.44) and not the distance between the areas ($\rho$ = −0.04). We publish the values without a correction for size.

Large areas are therefore frequent among the strongest partners, whose median size is 408 voxels, and small areas are the most affected. The median $r$ between an area and its homologue is 0.07 when the smaller of the two has fewer than 25 voxels, and 0.59 when it has 200 or more. The homologue ranks first for only 16% of the areas. These low ranks do not result from an error in the labels. When we compared each area's correlations with the mirrored correlations of all areas in the other hemisphere, the best match was the homologue for 78% of the areas, and it was among the five best for 98%.

The values depend on preprocessing. Without global signal regression, almost all correlations are positive. They were also measured on volumetric parcels on a 2 mm grid in MNI152 space, whereas the areas shown on the brain were projected from `fsaverage`. The authors of the dataset extended Schaefer's parcels by about one 1 mm voxel into unlabelled voxels before resampling, and each parcel's signal therefore includes some voxels outside the cortex.

## Code availability

Code
: [`scripts/derive_functional_connectivity.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/derive_functional_connectivity.py) (group averages and criteria), [`brain_model/layers/functional_connectivity.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/functional_connectivity.py), [`brain_model/layers/network_matrix.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/network_matrix.py)

Configuration
: [`config/functional-connectivity.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/functional-connectivity.yaml)

Tests
: [`tests/test_functional_connectivity.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_functional_connectivity.py), `web/src/lib/core/catalog/functional-connectivity.test.ts`, `web/src/lib/core/catalog/network-matrix.test.ts`

```bash
# archives of the dataset in data/cache/functional-connectivity
uv run python scripts/derive_functional_connectivity.py
uv run python -m brain_model.build --anatomy cdmd
```
