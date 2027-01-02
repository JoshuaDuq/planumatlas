---
search_title: Brain regions and tracts inside a simulated lesion
---

# Lesion report

A lesion report lists the tissue, regions, functions, deficit findings and tracts inside a sphere placed on the brain. The sphere, of 3 to 30 mm radius, is measured against the subject's label volumes, on a grid of 1 mm (0.8 mm for NextBrain). Functions and deficits are ranked by how much of their regions lies inside, and the reconstructed streamlines that enter the sphere can be counted. For a 15 mm sphere, the measured volume was within 0.1% of the geometric volume, and the tissue, region and streamline counts equalled an independent measurement of the same files. The report describes overlap on one brain and does not predict deficits.

```{figure} figures/lesion-report-1-light.webp
:alt: Five panels. a, a tissue-coloured brain seen from the left with a dashed ring and centre dot over the posterior end of the lateral sulcus and white patches of cortex inside the ring. b, a coronal cut coloured by region with the same ring over the left hemisphere. c, the report panel listing the lesion's size and centre, then five functions with bars and percentages, then the first three deficits. d, the view of a with gyri painted in six colours and a key of six functions. e, the same with a key of six deficit findings.
:name: fig-lesion-report-1

**A sphere of 15 mm radius over the posterior ramus of the left lateral sulcus, and its report.** **a**, [The lesion](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=tissue&lesion=-45,-25,30,15) from the left. The ring marks the sphere's extent, the dot its centre, and white the cortex inside the radius. **b**, [Coronal cut at y = −25 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&lesion=-45,-25,30,15&cut=coronal&pos=-25&view=anterior) through the centre, seen from the front (left hemisphere on the image's right), with the Destrieux labels. **c**, The report: 14.1 cm³ in the left hemisphere, the functions with the largest shares of their left territories inside (multisensory integration 22%, voice perception 17%, speech perception 16%) and the first three deficits (somatosensory loss, with up to 82% of a cited region inside). **d**, **e**, The view of **a** with the whole territories of the leading functions (**d**) and the cited regions of the leading findings (**e**). A region shared by several items takes the colour of the first in the key. All panels show CDMD `sub_013`; the centre is at (−45, −25, +30) mm, surface RAS. Scale bars are valid at the depth of the camera's target.
```

## Data

The published anatomies are `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and the [MNI template](mni-template.md) (Montreal Neurological Institute). Each has the inputs of Table 1.

**Table 1 | Inputs.**

| Input | Use |
| :--- | :--- |
| Label volumes of nine atlases: Destrieux with FreeSurfer's aseg, HCP-MMP, Julich-Brain, Schaefer, Desikan-Killiany, NextBrain, [arterial territories](arterial-territories.md), [Nettekoven cerebellar functions](cerebellar-functions.md) and [Choi striatal networks](striatal-networks.md) | Tissue and region volumes |
| FreeSurfer `wmparc` | Gyral white matter, within 5 mm of the cortex |
| Neurosynth [function territories](functions.md): HCP-MMP areas and aseg structures with a mean consistency of *z* ≥ 3 | Functions |
| [Deficit findings](deficits.md), with their side and cited regions | Deficits |
| Reconstructed bundles of the subject, or of the HCP1065 atlas on the template ([tracts](tracts.md)) | Streamline counts |

## Method

### Tissue and regions

A voxel belongs to the sphere when its centre lies within the radius $r$ of the centre $\mathbf{c}$, in surface RAS (right, anterior, superior) millimetres. For each region we report the volume inside, $V_\text{inside}$, and the share $V_\text{inside}/V_\text{whole}$ of the region's total volume in the same label grid.

Tissue classes come from the labels of `aparc.a2009s+aseg`: cortex, white matter (with the corpus callosum and white-matter hypointensities), cerebrospinal fluid, brainstem, cerebellar cortex and deep grey matter, which contains the remaining labelled structures. On a scan with an [outlined lesion](lesions-in-a-scan.md), the lesion is a further class. Unlabelled voxels, and the part of the sphere beyond the label grid, are counted as outside the brain. Arterial territories are the exception to the share above: each is reported as a fraction of the lesion volume that lies in any territory.

### Functions

The share of function $f$ is

$$s_f = \frac{\sum_{a \in T_f \cap L} V_\text{inside}(a)}{\sum_{a \in T_f} V_\text{whole}(a)},$$

where $L$ is the set of regions the sphere overlaps and $T_f$ the function's territory in the hemispheres the sphere overlaps, with midline structures. A hemisphere counts as overlapped when its largest region volume inside the sphere is at least 1% of the largest on either side. Functions with a share under 1% are counted but not listed.

### Deficit findings

A finding is listed when the sphere overlaps at least one region it cites, and its share is the largest share among those regions. A deficit takes the largest share of its findings, and deficits are listed by share. Many findings cite the same parcel and therefore have equal shares. The order among them carries no meaning.

Some findings rest only on patients affected on both sides ([mapping to regions](deficits.md#mapping-to-regions)). When the sphere overlaps the regions such a finding cites in one hemisphere only, a deficit it reaches only through such findings is listed after the others, with the statement that it was reported after injury to both sides. For any other bilateral finding with regions in both hemispheres, the finding's details state which side the sphere overlaps. Findings under 1% are listed separately.

### Streamlines

We count the bundles of each hemisphere the sphere extends into and the bundles that cross the midline (the seven callosal segments and the middle cerebellar peduncle). Some streamlines of a lateral bundle pass the midline, by up to 13.4 mm on CDMD (left cingulum) and 1.3 mm on the template (right corticospinal tract). A bundle is therefore also counted when the sphere lies on the other side but within the distance that bundle reaches. On a [user's scan](your-scan.md#tractseg-and-nextbrain-folders) the bundles of both sides are always counted. A streamline is counted once when at least one of its points lies within $r$ of the centre. A segment that crosses the sphere between two outside points is not counted.

The whole superior longitudinal fasciculus (SLF) is counted beside TractSeg's SLF I–III because these do not cover it: 19% of the points of the left SLF, and 11% of the right, lie more than 5 mm from any SLF I–III streamline. On the MNI template only the atlas's 22 lateral bundles are counted.

## Display

**Lesion**, under **Add**, places the sphere on the brain or on a cut face. **On the brain** colours the cortex inside the sphere, the whole territories of the six leading functions, or the cited regions of the six leading findings. A bundle can be drawn with only the streamlines that enter the sphere.

## Validation

We measured a 15 mm sphere centred at (−45, −25, 30) mm on CDMD with a separate NumPy script that read the same published files. Every value in Table 2 was equal in both.

**Table 2 | Measurements of one sphere.** Volumes in mm³.

| Quantity | Inside | Whole |
| :--- | ---: | ---: |
| Cortex | 5,693 | – |
| White matter | 7,069 | – |
| Cerebrospinal fluid | 1,127 | – |
| Outside the brain | 258 | – |
| Lateral sulcus, posterior ramus (Destrieux) | 964 | 1,181 |
| TPOJ1 (HCP-MMP) | 732 | 851 |
| Supramarginal white matter (`wmparc` 3031) | 2,167 | 6,520 |
| Left arcuate fasciculus, streamlines | 3,025 | 3,639 |

The tissue classes sum to 14,147 mm³, within 0.1% of the sphere's volume (14,137 mm³).

## Limitations

A sphere has none of the vascular, white-matter or network shape of a real lesion, and its report is not a prediction for a patient. Functions and deficits are group associations mapped onto a reference anatomy. Function territories summarise peaks reported across studies and do not map the effects of lesions. A share refers to the function's own territory, which makes high shares more likely for small territories than for large ones, such as those of language or motor function.

White matter is not mapped to findings, except for the corpus callosum. A small lesion of the internal capsule can therefore list no deficit, although capsular strokes cause hemiparesis. The report states this next to its deficits when the sphere contains white matter or brainstem, and the streamline counts show which bundles it enters.

Of the 598 findings, 221 can never be listed: 209 cite no region, among them those on fornix injury and mammillary body atrophy, and 12 cite only cerebellar lobules, which have no label volume.

Streamline counts come from one diffusion scan, or from an average of 1,065 other people on the template. They are not axon counts and do not measure disconnection. The reconstructed corticospinal bundle reaches mostly the leg area of the motor cortex, so a lesion of the hand or face area crosses few of its streamlines or none ([tracts](tracts.md#limitations)). A streamline assigned to two bundles is counted in each ([shared streamlines](tracts.md#cdmd-bundles)), so counts cannot be added between bundles. The whole SLF and SLF I–III are separate reconstructions of overlapping tracts, and their counts cannot be added either.

## Code availability

Code
: [`web/src/lib/engine/lesion/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/lesion) (volumes and streamlines), [`web/src/lib/core/lesion/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/lesion) (functions, findings and report)

Tests
: `web/src/lib/engine/lesion/*.test.ts`, `web/src/lib/core/lesion/*.test.ts`

```bash
npm test --prefix web -- lesion
```
