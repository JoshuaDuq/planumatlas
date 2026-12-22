# Donor tissue

The region detail of a NextBrain region shows a Luxol fast blue (LFB) section through that structure, with the structure outlined (Fig. 1). The section comes from one of the five donor hemispheres NextBrain was built from (Casamitjana et al. 2025), and the outline is that donor's own label. The tissue is another person's brain, not the brain shown, and the caption says so first. Of the 263 NextBrain labels Planum draws, 214 have a plate, and each plate's outline overlaps the donor's label at an intersection over union of at least 0.86 ([Validation](#validation)); the 49 others name a different region in the donors' labelling protocol and have none.

```{figure} figures/donor-tissue-1-light.webp
:alt: Three panels. a, a coronal cut through the midbrain of the brain shown, NextBrain's labels in colour and the left red nucleus outlined. b, the Donor tissue section of the region detail: a blue-stained tissue section with a rounded structure outlined in white at its lower left, the letters S, L and R at its edges, a 10 mm scale bar, zoom buttons, and a caption that begins "Not this brain." c, the same section closer, the outlined structure filling a third of the picture, with a 5 mm scale bar.
:name: fig-donor-tissue-1

**Tissue under a NextBrain label in one of the atlas's donors.** **a**, The left red nucleus (outlined) in the brain shown, on a coronal NextBrain cut at surface RAS (right, anterior, superior) y = −7 mm ([live view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&region=nextbrain:left:385&cut=coronal&pos=-7&view=anterior&cortex=0&cam=-8,12,-75,-8,12,7)). **b**, The **Donor tissue** section of that region detail: a Luxol fast blue section of donor 3, a right hemisphere, with that donor's own red nucleus outlined in white. The stain colours myelin blue, and black is bare slide. The plate is on its whole field of 32.9 mm. **c**, The same plate after one **Zoom in**, a field 16.5 mm wide. The letters S, L and R mark the superior, left and right edges of the section. The scale bar in **a** is valid at the depth of the camera's target.
```

## Data

| Input | Content | Pinned by |
| :--- | :--- | :--- |
| Donor sections | LFB sections of five hemispheres, registered to each donor's MRI, with label maps in the same frame: 0.1 mm sections for the index, about 7.9 µm sections for the plates. One [UCL BrainAtlas repository](../reference/references.md#cortical-and-subcortical-atlases) per donor | a commit per donor in `config/donor-sections.yaml` |
| Full atlas | `3dAtlas/atlas.labels.argmax.nii.gz` of the study's deposit ([doi:10.5522/04/24243835](https://doi.org/10.5522/04/24243835)) | sha256 in `config/donor-sections.yaml` |
| Simplified atlas | The `atlas_simplified` priors Planum segments with ([internal anatomy](internal-anatomy.md)) | tree sha256 in `scripts/segment_nextbrain.py` |
| Planum's labels | `data/nextbrain-cdmd/nextbrain-lut.txt` | `data/sources.json` |

Three donors are right hemispheres (P57-16, P41-16, P58-16) and two are left (P85-18, EX9-19). The sides were read from each hemisphere's FreeSurfer surfaces in the deposit.

## Method

`scripts/build_donor_sections.py` builds the plates in four steps.

### Correspondence

The donors' labels follow NextBrain's full protocol. Planum segments with the simplified atlas, whose brainstem protocol redraws some labels under the same code. For each code, the Dice coefficient was computed between the full atlas's argmax and the argmax of the simplified atlas's priors on their shared grid. A label has a plate only when that Dice is at least 0.5 (`min_same_code_dice`).

Of the 263 labels, 214 pass (median Dice 0.89). The 49 others name another region in the full protocol, among them the pons (0.01), the ventral tegmental area (0.02) and the periaqueductal grey (0.40). The substantia nigra, which Planum draws as one structure (label 9001), is compared as the union of the pars compacta and pars reticulata (0.54). The layers of a [hippocampal field](internal-anatomy.md#hippocampal-fields) are compared one by one, and the field itself has no plate.

### Section index

Every 0.1 mm section was read with its label map. For each label on a section the index holds its area, its area on stained tissue, and the share of its border that meets bare slide. A pixel is stained tissue when it is neither the black mask nor white slide. Ninety-one sections were left out: 73 whose image and label map differ in size, and 18 with no LFB image.

### Selection

A section qualifies for a label when:

- the label covers at least 1 mm² of stained tissue;
- at least 98% of the label lies on stained tissue;
- the label's border meets bare slide no more often than is usual for that label (its median over all sections, never under 2%);
- at least 90% of the section's labelled area lies on stained tissue.

Some donor sections carry one label under another's code: on donor 3's block 40, slice 32, the internal segment of the globus pallidus is labelled as the external segment, and both slices beside it name it correctly. A section is therefore compared with the two beside it in its block. Each connected piece holding at least 10% of the cut must lie at least half under the same label on one of them, within 0.3 mm, about the least distance between sections. `data/donor-sections.json` records the lowest piece's share as `neighbour_agreement`.

The plate is the qualifying section with the widest cut of the label that passes this comparison, over all five donors. Each label has one plate.

### Plate

The high-resolution section was cropped around the label and turned so that superior is up, or anterior on axial blocks. The turn comes from the block's `matrix.txt` and the donor MRI's header. The field is 3.8 times the label's extent and at least 16 mm. It shrinks to the tissue around the label, keeps the label a tenth of the field from each edge, and moves to hold the most tissue. Each plate is a 1,440-pixel WebP with the label's contour as an SVG path.

Two checks refuse a plate, and the next widest section is tried: the path must overlap the label placed by the same transform (intersection over union at least 0.85), and at least 90% of the label must lie on stained tissue in the plate. Forty labels took a later section (`skipped` in `data/donor-sections.json`): 25 after the comparison with the neighbouring sections, six after one of these two checks, the others after a section whose label did not fit its plate or whose high-resolution image and label map differ in size.

The 214 plates are 206 coronal, 6 sagittal and 2 axial sections. Their fields run from 16 to 81 mm (median 34 mm). They hold 28.6 MB in all (median 124 KB).

## Display

`web/src/lib/core/catalog/donor-sections.ts` reads the plate index and each plate's record, and refuses a malformed one. A region is filed under its NextBrain code, so the left and right regions of a label share a plate, on CDMD and the MNI template alike.

The region detail of a NextBrain region with a plate has a **Donor tissue** section under **Research data**. The plate loads when the section opens. The caption reads **Not this brain.**, then the donor's number, the hemisphere's side, the stain and the plane. A line under it gives the paper, the donor's case, the block and the slice. Letters mark the picture's top, left and right edges, and a scale bar gives its size.

The plate opens on its whole field. The **Zoom in** and **Zoom out** buttons zoom to 4× on the label; a pinch zooms about the fingers. A drag moves the zoomed view, and so do the arrow keys from either button. Once the view has moved, the buttons zoom on its centre.

The plates, their code and their wording stay off the first visit.

### Compare donor sections

From **Donor tissue**, choose **Compare donor sections**. The list offers one plate per other NextBrain code in the published index. Search by label, anatomical group or code. **Same donor only** filters by the donor number in `public/histology/nextbrain-donors/index.json`. Only the chosen second picture is read, through the same verified asset reader. Both plates identify their donor hemisphere, section plane, case, block and slice. The donor’s side can differ from the selected side in the atlas. The [original study](https://doi.org/10.1038/s41586-025-09708-2) and [data deposit](https://doi.org/10.5522/04/24243835) describe the donor sections.

Both square windows have the same width on screen and in millimetres. **Full plates** sets that width to the larger of the two fields, taken from each plate record’s `field_mm`. The zoom buttons reduce or increase the width by a factor of $\sqrt{2}$ per step, up to fourfold magnification relative to the full view. A window of width $w$ mm shows $w p / f$ plate pixels for a plate with field $f$ mm and side $p$ pixels. When the window exceeds the plate, the plate stays centred and the unused space is hatched. Each view pans independently by dragging or with the arrow keys. **Recenter** returns to the label, subject to the edges of the plate. **Outlines** toggles the donor contours on both plates.

Turn on **Ruler** and pick two points in one window. With that window focused, the arrow keys move the crosshair, Shift makes smaller steps and Enter places a point. Another pick starts a new pair. The ruler rejects the hatched margins. It stores points in plate coordinates, so the line follows the section through pan and zoom. The ruler gives the Euclidean distance between the two points in plate pixels multiplied by $f / p$, displayed to 0.1 mm. This is display precision. The approximate length applies only to the prepared section. The two crops have no spatial registration to one another, and plane, level and donor may differ.

## Validation

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Orientation | A section's superior edge is drawn up and its right on the right | pass (`tests/test_build_donor_sections.py`) |
| Outline placement | An asymmetric label is outlined where the picture shows it | pass |
| Tissue | A label off the stained tissue is refused | pass |
| Neighbouring sections | A piece that both neighbours name otherwise is refused | pass |
| Neighbour agreement of the built plates | ≥ 0.5 | 0.50 at least, median 0.93, 214 plates |
| Outline overlap of the built plates | Intersection over union ≥ 0.85 | 0.86 at least, 214 plates |
| Reader | A malformed index or plate is refused | pass (`donor-sections.test.ts`) |
| Section | Caption, marks, zoom, drag, arrow keys and a failed load | pass (`DonorSection.svelte.test.ts`) |

## Limitations

- The section is from another person. Three donors are right hemispheres, so a left region can show a right hemisphere, and the reverse.
- One section in one stain cannot show a structure's whole extent.
- A label that neighbouring sections share by mistake passes the comparison between them.
- The outline is the donor's label under NextBrain's full protocol. It is not Planum's segmentation of the brain shown.
- Forty-nine labels have no plate, most of them in the brainstem, the hypothalamus and the thalamus.
- The planes are those the blocks were cut in, which are close to the anatomical planes, not exact.

## Code availability

- `scripts/build_donor_sections.py`, `config/donor-sections.yaml`
- `data/donor-sections.json`: each label's Dice, its qualifying sections and its plate
- `public/histology/nextbrain-donors/`
- `web/src/lib/core/catalog/donor-sections.ts`, `web/src/features/inspector/DonorSection.svelte`
