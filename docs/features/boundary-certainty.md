---
search_title: Boundary certainty of the NextBrain segmentation
---

# Boundary certainty

Boundary certainty measures how often the segmentation of the NextBrain histological atlas nearly chose the neighbouring label along the border between two structures. NextBrain gives each 0.4 mm voxel the label with the highest posterior probability. For each pair of touching labels in a hemisphere, we computed the near-tie share, the proportion of voxels at their interface where the other label of the pair was a close second. In `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), we rated 1,728 boundaries. Their median near-tie share was 0.195, and 329 (19%) were soft, with a share of at least one third (Fig. 1d). The rating describes how close the model came to another of its own labels. It measures neither anatomical accuracy nor agreement with another segmentation.

```{figure} figures/boundary-certainty-1-light.webp
:alt: Four panels. a, a close coronal cut through the left thalamus in NextBrain colours, with one nucleus outlined partly by a solid line and partly by a dashed line. b, the same cut with the putamen outlined by a solid line all round. c, the Boundary certainty section of the first nucleus, listing its neighbours with a solid or dashed glyph, a bar and a percentage. d, a histogram of near-tie shares of all rated boundaries, most below one third.
:name: fig-boundary-certainty-1

**Firm and soft boundaries of NextBrain labels.** **a**, [The magnocellular division of the left ventral anterior nucleus](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=coronal&pos=-2&view=anterior&cortex=0&cam=-19,25,-53,-19,25,2&region=nextbrain:left:283) (`nextbrain:left:283`) on a coronal cut at y = −2 mm (surface RAS: right, anterior, superior), seen from the front with the cortex hidden. The outline is solid where the boundary is firm, dashed where it is soft and grey where it is not rated. **b**, [The left putamen](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=coronal&pos=-2&view=anterior&cortex=0&cam=-19,25,-53,-19,25,2&region=nextbrain:left:79) (`nextbrain:left:79`) on the same cut, with the same camera; all its rated boundaries are firm. **c**, The **Boundary certainty** section for the nucleus in **a**, whose near-tie share is 34% over all its rated boundaries; 6 of its 14 boundaries are soft. **d**, Near-tie shares of all rated boundaries on CDMD (n = 1,728; bins of 1/30). Blue, firm (n = 1,399); orange, soft (n = 329); dashed line, the threshold of 1/3; solid line, the median. Scale bars in **a** and **b** are valid at the depth of the camera's target.
```

## Data

The ratings use the NextBrain labels of [internal anatomy](internal-anatomy.md#segmentation) and two values that we saved for each voxel in a rerun of the segmentation, which reproduced the labels exactly: the posterior probability of the chosen label, and the label and probability of the runner-up. NextBrain's released code discards these values.

## Method

### Near ties

A labelled voxel is a near tie when the posterior probability of its label exceeds that of the runner-up by less than 0.2 and the runner-up is not background. On CDMD, 7.5% of the 14,200,198 labelled voxels are near ties.

### Boundary rating

The interface $I_{AB}$ of two labels $A$ and $B$ is the set of voxels of either label that share a face with a voxel of the other. The near-tie share of the boundary is

$$s_{AB} = \frac{\lvert \{ v \in I_{AB} : v \text{ is a near tie between } A \text{ and } B \} \rvert}{\lvert I_{AB} \rvert}.$$

A near tie with a third label is not counted. We rated only interfaces of at least 50 voxels (3.2 mm³). Boundaries across the midline are not rated, because the hemispheres were segmented separately. A boundary is soft when $s_{AB} \ge 1/3$ and firm otherwise.

## Display

When a cut shows NextBrain's labels, the outline of the selected region is solid along firm boundaries, dashed along soft ones and grey where the boundary is not rated. In the region sheet, **Boundary certainty**, under **Research data**, gives the near-tie share over all rated boundaries of the region, the number of soft boundaries and the share for each of the eight largest. A [hippocampal field](internal-anatomy.md#hippocampal-fields) has no rating of its own, but its layers do.

## Validation

**Table 1 | Boundary ratings on both brains.** The template is the [MNI template](mni-template.md).

| Measurement | CDMD | Template |
| :--- | ---: | ---: |
| Rated boundaries | 1,728 | 1,841 |
| Boundaries under 50 voxels, not rated | 2,383 | 2,461 |
| Interface voxels in rated boundaries | 99.1% | 99.2% |
| Median near-tie share | 0.195 | 0.207 |
| Mean near-tie share, weighted by interface size | 0.261 | 0.299 |
| Soft boundaries | 329 | 376 |
| Near ties whose runner-up is the label of a face neighbour | 93.2% | 93.5% |

On CDMD, 1.8% of labelled voxels have a winning posterior probability below 0.5, and 98.0% of these lie on a label boundary. The uncertain band is therefore about one voxel wide. The largest confusion is between the molecular and granular layers of the cerebellar cortex, where near ties occupy 14,250 mm³ on the left and 14,817 mm³ on the right. No published file stores these values, nor the median posterior given under Limitations.

## Limitations

The ratings depend on a single registration of the atlas to the scan and do not include the uncertainty of that registration. A firm boundary can therefore be misplaced. The left amygdala, for example, has a median winning posterior probability of 0.976, although it is the structure on which NextBrain and FreeSurfer [agree least](segmentation-agreement.md).

We rate boundaries and not whole regions, because a regional score would mainly reflect how thin the region is. On the MNI template, the ratings of the subthalamic nucleus, and of the voxels that it vacated, come from the [second run](mni-template.md#subthalamic-nucleus) that placed it.

## Code availability

Code
: [`scripts/segment_nextbrain.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/segment_nextbrain.py) and [`scripts/freesurfer/run_patched.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/freesurfer/run_patched.py) (posterior probabilities), [`brain_model/labels/boundary_certainty.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/labels/boundary_certainty.py) (ratings)

Configuration
: [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml) (`near_tie_margin`, `minimum_interface_voxels`)

Tests
: [`tests/test_boundary_certainty.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/tests/test_boundary_certainty.py), `tests/test_segment_nextbrain.py`

```bash
uv run python scripts/segment_nextbrain.py --anatomy cdmd --record   # needs FreeSurfer 8.2
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
```

The ratings are published in `boundary-certainty.json` as the interface and near-tie voxels of each pair.
