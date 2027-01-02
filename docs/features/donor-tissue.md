---
search_title: Histological sections of human brain structures
---

# Donor tissue

For 212 of 263 NextBrain labels, we show a histological section of the structure from one of the five donor hemispheres on which the NextBrain atlas was built (Casamitjana et al., 2025; [doi:10.1038/s41586-025-09708-2](https://doi.org/10.1038/s41586-025-09708-2); Fig. 1). The sections are stained with Luxol fast blue (LFB), and the outline is the donor's own label. For each label we chose the section with the largest area of the structure, after excluding damaged sections and inconsistent labels. Another 49 labels denote a different region in the donors' labelling protocol, and two have no section that shows the structure. For the brainstem we show seven axial sections of one donor, with cranial nerve nuclei and tracts outlined. The tissue is that of another person, and the outlines are not our segmentation of the subject.

```{figure} figures/donor-tissue-1-light.webp
:alt: Three panels. a, a coronal cut through the midbrain of the brain shown, NextBrain's labels in colour and the left red nucleus outlined. b, the Donor tissue section of the region detail: a blue-stained tissue section with a rounded structure outlined in white at its lower left, the letters S, L and R at its edges, a 10 mm scale bar, zoom buttons, and a caption that begins "Not this brain." c, the same section closer, the outlined structure filling a third of the picture, with a 5 mm scale bar.
:name: fig-donor-tissue-1

**Section of the red nucleus from a NextBrain donor.** **a**, The left red nucleus (outlined) of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), on a coronal cut labelled by NextBrain at surface RAS (right, anterior, superior) y = −7 mm, seen from the front with the subject's left on the image's right ([live view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&region=nextbrain:left:385&cut=coronal&pos=-7&view=anterior&cortex=0&cam=-8,12,-75,-8,12,7)). **b**, The **Donor tissue** section of the region sheet: an LFB section of donor 3, a right hemisphere, with the donor's red nucleus outlined in white. Myelin is blue, and black is bare slide. The field is 32.9 mm wide. **c**, The same section after one **Zoom in**, with a field of 16.5 mm. S, L and R mark the superior, left and right edges. The scale bar in **a** is valid at the depth of the camera's target.
```

## Data

The sections are published in one [UCL BrainAtlas repository](../reference/references.md#cortical-and-subcortical-atlases) per donor, with their label maps. Both are registered to the donor's magnetic resonance imaging (MRI) scan and are available at 0.1 mm and about 7.9 µm per pixel. We also used two versions of the NextBrain atlas: the full atlas of the study's deposit ([doi:10.5522/04/24243835](https://doi.org/10.5522/04/24243835)) and the simplified atlas with which we [segmented the subject](internal-anatomy.md).

Donors 1 to 3 (P57-16, P41-16 and P58-16) are right hemispheres, and donors 4 and 5 (P85-18 and EX9-19) are left. The deposit is released under CC0 1.0. The repositories state no licence, and the UCL Research Data Repository confirmed in December 2026 that they are to be treated as CC0 ([licences](../reference/references.md#nextbrain)).

## Method

### Correspondence of labels

The donors' labels follow the protocol of the full atlas. The simplified atlas redraws some brainstem labels under the same code. For each label we therefore computed the Dice overlap coefficient (Dice) between the most probable labels of the two atlases on their shared grid, and required at least 0.5. Of the 263 labels, 214 met this criterion (median Dice, 0.89). The other 49 denote a different region in the full protocol, among them the pons (0.01), the ventral tegmental area (0.02) and the periaqueductal grey (0.40). The substantia nigra, which we display as one structure, was compared as the union of its pars compacta and pars reticulata (0.54).

We excluded two of the 214 labels because their section showed another structure. The donor's label for the arcuate nucleus of the hypothalamus appears to contain the pituitary stalk, and that for the olfactory tubercle outlines white matter around the accumbens.

### Selection of sections

We measured every label on every section at 0.1 mm per pixel, excluding 73 sections whose image and label map differ in size, 18 sections without an LFB image, and blocks 9 and 34 of donor 1, whose registration to the donor's MRI is reversed from front to back.

A section qualified for a label if:

- the label covered at least 1 mm² of stained tissue;
- at least 98% of the label, and at least 90% of the section's labelled area, lay on stained tissue;
- no more of the label's border met bare slide than is usual for that label (the median over its sections, or 2% if that is higher).

Some sections carry one label under the code of another. On block 40, section 32 of donor 3, for example, the internal segment of the globus pallidus is labelled as the external segment, although both neighbouring sections label it correctly. We therefore compared each section with its two neighbours in the block. At least half of every connected piece with at least 10% of the label's area had to lie under the same label on one neighbour, with a tolerance of 0.3 mm. Among the sections that met all criteria, over all five donors, we used the one with the largest stained area of the label.

### Outlines

We cropped the high-resolution image around the label and turned it so that superior, or anterior on axial sections, is up. The outline is the contour of the donor's high-resolution label. We rejected a section, and tried the one with the next largest area, if:

- the outline and the label had an intersection over union under 0.85;
- under 90% of the label lay on stained tissue;
- the borders of the label on the high-resolution map and on the 0.1 mm map of the same section were more than 0.5 mm apart (95th percentile of the distances).

The last criterion detects high-resolution label maps that are displaced from their own tissue. Those of several sections in block 41 of donor 5 are shifted by about 3.5 mm, and two of donor 2 (block 10, section 3 and block 22, section 14) are transposed. The 0.1 mm maps do not have these errors.

For 44 labels, at least one section with a larger area was rejected, in 25 of them by the comparison with neighbouring sections. The 212 sections shown are 204 coronal, 6 sagittal and 2 axial, with fields of 16 to 81 mm (median, 34 mm).

### Brainstem sections

For the brainstem we show axial sections of one donor, whose labels include cranial nerve nuclei that Planum does not draw in three dimensions. We defined eight levels, from the superior colliculus to the dorsal column nuclei. For each we listed the structures and their expected arrangement, for example that the dorsal motor nucleus of the vagus lies lateral to the hypoglossal nucleus. The 37 relations were taken from [*Neuroanatomy Online*](https://nba.uth.tmc.edu/neuroanatomy/) (UTHealth). We fixed the levels, relations and thresholds before measuring any position.

For each donor and level, we took the section in which the main structures of the level were largest relative to their largest area in that donor (geometric mean). Every listed structure had to cover at least 0.2 mm², lie at least 90% on stained tissue and agree with a neighbouring section [as above](#selection-of-sections). A level passed if every relation held between the centroids by more than 0.3 mm. All sections come from the donor that passed the most levels, for which we required at least six. Donor 1 was not measured, because its brainstem blocks carry labels of cerebral gyri.

The sections also cross structures that do not define their level, such as the medial longitudinal fasciculus. We held these to the same criteria for size, tissue and neighbouring sections, and to one relation each from the same source, 30 in all. We wrote them before measuring the positions of these structures, and corrected one afterwards: the source places the dorsal motor nucleus of the vagus lateral to the hypoglossal nucleus, where we had written posterior. They played no part in the choice of a section. Two labels had no relation, because *Neuroanatomy Online* gives the fibres other names at that level: the lateral lemniscus at the superior colliculus and the inferior cerebellar peduncle at the dorsal column nuclei.

The outlines were drawn from the 0.1 mm label maps. On four of the seven sections used, the high-resolution maps are displaced from these, by a median of 0.5 mm on two sections and by 3.7 and 3.8 mm on the other two. We required the stained tissue to overlap between the two resolutions (Dice of at least 0.95), and applied the first two criteria for [outlines](#outlines) to each structure.

## Display

**Donor tissue** is in the region sheet of a NextBrain region. The left and right regions of a label have the same section, on CDMD and on the [MNI template](mni-template.md). The brainstem sections are shown for the brainstem, midbrain, pons and medulla, and for the periaqueductal grey, pontine nuclei and inferior olive, which have no section of their own. Structures are numbered from anterior to posterior. Clicking or tapping an outline marks that structure, as its row in the list does, and its name appears beside its number. Where outlines overlap, the smaller one is marked. **Zoom in** goes to the marked structure. The Anatomy search also finds the structures outlined on them, such as the hypoglossal nucleus, and the sections by level, such as the open medulla, when no region that can be selected has that name. A structure or level whose label is exactly the words typed is also listed after the regions. A result opens the section, with the structure marked.

**Compare donor sections** shows a second label's section beside the first at the same scale. The two sections are not registered to each other. **Ruler** gives the straight distance between two points of a section to 0.1 mm. The length is approximate and applies only to the prepared section.

## Validation

For the 212 sections, the intersection over union of outline and label was at least 0.86. The label's borders on the two maps of the same section were at most 0.30 mm apart (95th percentile within a section; median over sections, 0.20 mm). In the comparison with neighbouring sections, the piece of a label with the lowest agreement lay under the same label by a median of 0.93 of its area (minimum, 0.50).

Of the eight brainstem levels, donor 3 passed seven, donors 4 and 5 six each, and donor 2 four. The seven sections shown are therefore those of donor 3, a right hemisphere. Its inferior colliculus level failed because the colliculus lies 0.29 mm behind the periaqueductal grey, against the 0.3 mm required. The tissue of the two resolutions overlapped with a Dice of at least 0.96, and the 72 outlines overlapped their labels with an intersection over union of at least 0.87 (median, 0.96). The hypoglossal nucleus at the level of the dorsal column nuclei was rejected, because only 82% of its 0.2 mm² label lay on tissue. Of the 30 structures with a relation that do not define their level, 27 met every criterion. The mesencephalic trigeminal nucleus at the superior colliculus was too small (0.05 mm²) and disagreed with the neighbouring sections, and only 69% of the medial longitudinal fasciculus at the dorsal column nuclei lay on tissue. At the same level, the dorsal motor nucleus of the vagus lay only 0.13 mm lateral to the hypoglossal nucleus.

## Limitations

The section comes from another person, sometimes from the opposite hemisphere, and is not registered to the subject. One section in one stain does not show the whole extent of a structure.

The outline follows the full protocol and is not our segmentation of the subject. A labelling error shared by neighbouring sections would pass the comparison between them. The 51 labels without a section are mostly in the brainstem, hypothalamus and thalamus.

The brainstem sections come from one side of one donor. We tested the arrangement of the nuclei and not the position of each border. These sections are oblique, and the one through the rostral pons also crosses the inferior colliculus. All sections follow the planes in which the blocks were cut, which are close to the anatomical planes but do not coincide with them.

## Code availability

Code
: [`scripts/build_donor_sections.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/build_donor_sections.py), [`scripts/build_brainstem_sections.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/build_brainstem_sections.py)

Configuration
: [`config/donor-sections.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/donor-sections.yaml), [`config/brainstem-sections.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/brainstem-sections.yaml)

Results
: `data/donor-sections.json` (Dice, qualifying sections and measurements of each label), `data/brainstem-sections.json`, `public/histology/`

Tests
: `tests/test_build_donor_sections.py`, `tests/test_build_brainstem_sections.py`

```bash
uv run python scripts/build_donor_sections.py       # FreeSurfer 8.2 for the simplified atlas
uv run python scripts/build_brainstem_sections.py
```
