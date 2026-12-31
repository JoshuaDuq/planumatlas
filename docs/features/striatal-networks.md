---
search_title: Functional networks of the striatum
---

# Striatal networks

Choi et al. (2012; [doi:10.1152/jn.00270.2012](https://doi.org/10.1152/jn.00270.2012)) assigned each voxel of the human striatum to the cortical network, among the seven of Yeo et al. (2011), that its resting-state connectivity most resembles in a group of 1,000 adults. We registered this map to the caudate, putamen and nucleus accumbens of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), and measured the share of each structure in every network (Fig. 1). The striatum of the registered template overlapped the subject's own with a mean Dice overlap coefficient (Dice) of 0.876. The map covered 82.8–98.7% of each structure, and the remaining voxels were filled from their neighbours. The networks describe a group and were not measured in the subject.

```{figure} figures/striatal-networks-1-light.webp
:alt: The same coronal cut through the CDMD striatum twice. a, striatal voxels in Yeo network colours and all other tissue in its neutral tissue colour. b, the whole cut in Yeo network colours. A key of the seven networks runs under both.
:name: fig-striatal-networks-1

**Striatal networks on a coronal cut.** **a**, [Striatal networks](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=striatal&cam=0,14,-185,0,14,-12&cut=coronal&pos=12&view=anterior) on a cut through the head of the caudate, the putamen and the nucleus accumbens (surface RAS y = 12 mm), seen from the front, with the subject's right on the left. Tissue outside the striatum is not coloured by network. **b**, [The same cut](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&colors=network&cam=0,14,-185,0,14,-12&cut=coronal&pos=12&view=anterior) under **Yeo 7 networks**. Each cortical parcel has the colour of its dominant network. In both panels, paler striatal voxels have a confidence below 0.5 or were filled from a neighbour. Both show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

We used the seven-network atlas and its confidence map as distributed with FreeSurfer 8.2 (`average/Choi_JNeurophysiol12_MNI152`), in the version with the loose mask. This mask extends beyond the striatum of the group, whereas the tight mask excludes about a third of the caudate. The confidence of a voxel is the fraction of its 25 most correlated cortical vertices that belong to its assigned network. The paper and the atlas's page on the FreeSurfer wiki state no separate licence, and we treat the files as covered by the FreeSurfer Software License.

The atlas is in the space of FSL's MNI152 template, for which we used the 1 mm T1-weighted image and brain mask of TemplateFlow's `tpl-MNI152NLin6Asym`. File names and checksums are in [`config/striatal-networks.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/striatal-networks.yaml).

## Method

### Registration

We registered the skull-stripped template to the subject's skull-stripped T1-weighted image with SynthMorph (Hoffmann et al., 2024; [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197); FreeSurfer 8.2, joint affine and deformable). With the resulting transform, the atlas and its confidence map were resampled by nearest neighbour to the 1 mm grid of the subject's FreeSurfer segmentation (aseg). To score the registration, we transformed a segmentation of the template's striatum, obtained with SynthSeg (`--robust`), in the same way.

Two acceptance criteria were set before the atlas was transformed. The mean Dice between the template's structures and the subject's, over the left and right caudate, putamen and accumbens, had to be at least 0.8. The atlas also had to cover at least 75% of each structure. We applied the same procedure and criteria to the [MNI template](mni-template.md#registered-group-maps).

### Filling and confidence

We restricted the atlas to the six striatal structures of aseg. A voxel that the atlas did not cover took the network of the nearest covered voxel in the same structure. On CDMD, 3% of the striatum was filled in this way. Another 1% has a confidence below 0.5, which means that fewer than half of its 25 most correlated vertices belong to its network.

### Shares

For each structure of aseg, NextBrain and the teaching set, we counted the voxels in each network. A structure has shares only if at least half of it lies in the labelled striatum, and shares below 1% are omitted. The part of a structure outside the atlas is reported separately.

A structure under 100 mm³ has no shares. The networks that make up at least 1% of the striatal voxels within 3 mm of it are listed instead ([registration accuracy](registration-landing.md#the-small-structure-rule)). On CDMD, this applies to both olfactory tubercles and to the right posteroventral putamen.

## Display

The map is drawn on cut faces only. **Colour** › **Striatal networks** colours the striatum alone (Fig. 1a). Under **Yeo 7 networks**, the striatum has the same colours beside those of the cortex ([functional networks](functional-networks.md)). Voxels that were filled or have a confidence below 0.5 are paler. Where a structure of NextBrain or the teaching set extends beyond aseg's striatum, it has no network colour.

In the region sheet, **Network** lists the networks that make up at least 5% of a structure and the proportions of its voxels that are confident, of low confidence or filled.

## Validation

The registration met both criteria. The mean Dice was 0.876, from 0.778 in the right accumbens to 0.918 in the left putamen. Before filling, the atlas covered 82.8% of the right accumbens, 89.0% of the left accumbens, 95.4% of the right caudate, 96.0% of the left caudate and 98.7% of each putamen. These values are published in `validation.json` (`striatal_networks.checks`).

**Table 1 | Largest network shares of the striatal structures.** Percentage of the voxels of each aseg structure in CDMD `sub_013`.

| Structure | Network | Left | Right |
| :--- | :--- | ---: | ---: |
| Caudate | Frontoparietal control | 48.9% | 57.3% |
| Caudate | Default mode | 44.6% | 35.0% |
| Putamen | Salience / ventral attention | 31.1% | 43.7% |
| Putamen | Frontoparietal control | 24.2% | 22.8% |
| Putamen | Somatomotor | 19.2% | 18.2% |
| Accumbens | Limbic | 84.9% | 89.1% |

## Limitations

The map describes a group, and each voxel shows only the network that its connectivity most resembles.

Registration from a group template displaces the borders between networks by a few millimetres. Filling affects the accumbens most, with 11% of its voxels filled on the left and 17% on the right.

Choi et al. are least confident around the dorsal putamen, where signal from the adjacent insula was only partly removed. The salience / ventral attention share of the putamen may therefore partly reflect the insula.

## Code availability

Code
: [`scripts/register_striatal_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_striatal_networks.py) (registration), [`brain_model/layers/striatal_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/striatal_networks.py) (criteria, filling, confidence and shares)

Configuration
: [`config/striatal-networks.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/striatal-networks.yaml)

Tests
: [`tests/test_striatal_networks.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_striatal_networks.py)

```bash
# needs FreeSurfer 8.2 (SynthMorph and SynthSeg)
uv run python scripts/register_striatal_networks.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
```
