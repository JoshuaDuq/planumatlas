---
search_title: Functional atlas of the human cerebellum
---

# Cerebellar functions

Nettekoven et al. (2024; [doi:10.1038/s41467-024-52371-w](https://doi.org/10.1038/s41467-024-52371-w)) divided the human cerebellar cortex into 32 functional regions, 16 on each side, by combining seven task-based functional magnetic resonance imaging (fMRI) datasets. We registered this group atlas to the cerebellar cortex of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) and measured the share of each lobule in every region (Fig. 1). The registered atlas labels 98.5% of the subject's cerebellar cortex, and 99.5% of the labelled voxels are on the correct side. Lobules transformed in the same way overlapped the subject's own lobules with a mean Dice coefficient (Dice) of 0.65, which corresponds to border errors of a few millimetres. The atlas describes a group and does not show the functional organisation of the subject.

```{figure} figures/cerebellar-functions-1-light.webp
:alt: A sagittal and an axial cut through the CDMD cerebellum under the Cerebellar functions colour. Cerebellar cortex voxels on the cut faces, and the lobule surfaces the cut exposes, are coloured by functional region; all other tissue keeps its neutral tissue colour.
:name: fig-cerebellar-functions-1

**Functional regions of the cerebellar cortex.** **a**, [Sagittal cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=cerebellar&cam=110,-30,45,-25,-30,45&cut=sagittal&pos=-25&view=right) 25 mm left of the midline (surface RAS x = −25 mm), seen from the right, with anterior to the right. **b**, [Axial cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=cerebellar&cam=0,110,45,0,-28,45,0,0,-1&cut=axial&pos=-28&view=superior) at surface RAS z = −28 mm, seen from above, with anterior up and the subject's left on the left. Colours are those of the published atlas. On the cut faces, each voxel of the cerebellar cortex has the colour of its functional region. The smooth surfaces are lobules exposed by the cut, coloured by the region 1 mm below each point. White matter, brainstem and cerebrum have their tissue colour. Both panels show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

We used the symmetric atlas of 32 regions in the space of the spatially unbiased infratentorial template (SUIT), with the SUIT template and the SUIT lobules (Diedrichsen et al., 2009). The authors constructed the atlas in the symmetric MNI152NLin2009aSym space and also distribute it in SUIT space. All files come from the repository DiedrichsenLab/cerebellar_atlases at commit `6857dfa` and are listed with their checksums in [`config/cerebellar-functions.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/cerebellar-functions.yaml). Their licence, CC BY-NC 3.0, permits non-commercial use only.

The 16 regions of each side belong to four domains: motor (M1 oculomotor, M2 tongue, M3 hand and M4 lower body), action (A1–A3), multiple demand (D1–D4), and social, linguistic and spatial (S1–S5). Because the atlas is symmetric, a region's name states only what the authors found on both sides. Findings on one side, such as the response of right S1 to verb generation, are given in the description of the region.

## Method

### Registration

We registered the SUIT template to the subject's skull-stripped T1-weighted image with SynthMorph (Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197); FreeSurfer 8.2, joint affine and deformable). The image was first restricted to the cerebellum, fourth ventricle and brainstem of the subject's FreeSurfer segmentation (aseg), dilated by 4 voxels.

The functional atlas and the SUIT lobules were then resampled to the 1 mm grid of aseg by nearest neighbour. We placed the label images on the template by their world coordinates, because they are stored with the left–right axis reversed relative to the template and reading them by voxel index would exchange the hemispheres. The functional atlas was restricted to aseg's cerebellar cortex. The same procedure and criteria were applied to the [MNI template](mni-template.md#registered-group-maps).

### Acceptance criteria

We set three criteria before transforming the atlas:

1. The mean Dice between the transformed SUIT lobules and the subject's lobules, segmented by CerebNet ([Faber et al., 2022](https://doi.org/10.1016/j.neuroimage.2022.119703)), is at least 0.6. The comparison covers 25 lobules, ten on each side (I–IV, V, VI, crus I, crus II, VIIb, VIIIa, VIIIb, IX and X) and five in the vermis (VI–X).
2. The atlas labels at least 95% of aseg's cerebellar cortex.
3. At least 97% of the labelled voxels are on the side of their region.

### Shares

For each CerebNet lobule and for the whole cerebellar cortex of aseg, we counted the voxels in each functional region and divided by all voxels of the structure. Shares below 1% are not published, and the part without a region is reported separately.

**Compare cerebellar lobules** ranks the 25 lobules by their overlap with a chosen region or domain, as a percentage of each lobule and as a percentage of all matching voxels in the 25 lobules. Because shares below 1% are not published, each value is given as a range that contains every result compatible with the published shares.

## Display

**Colour** › **Cerebellar functions** colours the cerebellar cortex on cut faces and on the surface of the lobules. A point of the surface has the colour of the region 1 mm below it. Where the atlas has no region, the tissue colour is shown. The colours of S3 and S4 are close to that of white matter.

In the region sheet of a lobule, **Functional regions** lists the regions that it contains, with their domains and shares. Left lobule V, for example, is 49.4% M3 (hand), 21.3% M2 (tongue) and 11.1% A2. The 49.4% is the largest share of any region in a lobule, and no lobule belongs mostly to one region.

## Validation

The registration met the three criteria, with a mean lobule Dice of 0.65, 98.5% of the cerebellar cortex labelled and 99.5% of the labelled voxels on their own side. Dice ranged from 0.49 (left I–IV, left V and left X) to 0.81 (vermal VIII). Among the lobules of the hemispheres, it was highest in right IX (0.78), left IX (0.76) and right crus II (0.74). The value for each lobule is in `validation.json` (`cerebellar_functions.checks`).

We also examined the outer surface of the cerebellum, read 1 mm below the surface of CerebNet's labels. A region was present at 94% of the points, and most of the others were exposed white matter. All 32 regions reach the surface, but not in proportion to their volume. The action regions make up 7.3% of the labelled volume and 2.7% of the surface. These surface measurements are not stored in a published file.

## Limitations

The atlas describes a group. Nettekoven et al. (2024) showed that functional borders in an individual are located more accurately when the atlas is combined with that person's own localiser data than with the atlas alone.

Registration from a group template displaces borders by a few millimetres, and the position of a region's border on a cut is therefore approximate. Shares are less sensitive to this error, because they are summed over the volume of a lobule. On the surface, 15% of the coloured area is in patches under 25 mm² and 36% in patches under 100 mm², which are smaller than the registration error. A small patch is not evidence of a separate functional region.

The atlas has no vestibular region. In its own SUIT space, before any registration, it assigns 56–59% of lobule X (the flocculus) and 52% of vermal lobule X (the nodulus) to the multiple-demand regions. These lobules belong to the vestibulocerebellum and take part in eye movements ([Kheradmand & Zee, 2011](https://doi.org/10.3389/fneur.2011.00053)).

## Code availability

Code
: [`scripts/register_cerebellar_functions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_cerebellar_functions.py) (registration), [`brain_model/layers/cerebellar_functions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/cerebellar_functions.py) (criteria and shares), [`web/src/lib/engine/tissues/map-surface.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/tissues/map-surface.ts) (surface colour)

Configuration
: [`config/cerebellar-functions.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/cerebellar-functions.yaml)

Tests
: [`tests/test_cerebellar_functions.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_cerebellar_functions.py), `web/src/features/stage/cerebellar-lobules.test.ts`

```bash
# needs FreeSurfer 8.2 (SynthMorph)
uv run python scripts/register_cerebellar_functions.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
```
