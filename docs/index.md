# Planum methods

```{rst-class} hero-lede
How we built, display and validated each layer of the Planum brain atlas.
```

Planum is an atlas of the human brain that presents cortical and deep parcellations, white-matter tracts and published group findings on one anatomy, where they can be read against one another (Fig. 1). The anatomy is that of a single healthy adult, subject `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD; [Tian et al., 2022](reference/references.md#reference-datasets-and-tools)). We reconstructed it from the T1-weighted scan with FreeSurfer 8.2 and the tracts from the diffusion scan of the same person. The [MNI template](features/mni-template.md) or a [user's own scan](features/your-scan.md) can be used instead.

Each page describes one feature: its data, method, display and limitations, and its validation where one was carried out. Planum is for research and education. It is not a medical device and must not inform diagnosis, treatment or any other clinical decision.

```{figure} ../.github/assets/readme/overview-light.webp
:alt: Three panels. a, the brain seen from the front in an exploded view, the two hemispheres in Destrieux colours pulled apart sideways, with the deep structures in NextBrain colours spread apart one by one between them, the corpus callosum on the midline, and the brainstem, cerebellum and cervical cord below. b, the left arcuate fasciculus and corticospinal tract inside a translucent cortex, coloured by orientation. c, the left hemisphere with language areas painted in three blues, and a key of the three z bands under it.
:name: fig-index-1

**Anatomy, tracts and group evidence on one brain.** All panels show CDMD `sub_013`. **a**, [Exploded view](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&view=anterior&explode=1) from the front, with the hemispheres in the colours of the Destrieux parcels and the deep structures in those of NextBrain. The cerebellar lobules, corpus callosum and ventricles are those of the teaching set. Structures are displaced without deformation ([dissection and display](features/dissection-and-display.md#exploded-view)). **b**, [Left arcuate fasciculus and corticospinal tract](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left), reconstructed from the subject's diffusion MRI and seen from the left inside a cortex at 16% opacity. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior). **c**, [Neurosynth consistency map for language](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=language), averaged within HCP-MMP areas and seen from the left. Areas with a mean *z* of at least 3 are coloured in the three bands of the key. Scale bars are valid at the depth of the camera's target.
```

(why-one-brain)=
## Why one brain

The folds of a template are an average, which smooths them where people differ, and its tracts come from other people's diffusion scans. With a single subject, the surfaces, sections, MRI and tracts all come from the same person and correspond to one another.

The CDMD contains 26 healthy adults (17 women and 9 men, aged 22 to 72 years) scanned with gradients of up to 300 mT/m, and is in the public domain (CC0). Age and sex are reported for the group only. Among its 33 published FreeSurfer 6 reconstructions, which include seven rescans, we chose `sub_013` because its surfaces had the fewest topological defects (14). Its field of view also includes the cervical cord.

This choice has two costs. One brain cannot show how much people differ, and its folding is not typical everywhere. Group data must also be registered to it, with the errors given below.

(how-accurate)=
## Accuracy

**Table 1 | Measured accuracy and agreement.** Values are for CDMD `sub_013` unless the template or a user's scan is named. Dice, Dice overlap coefficient (0, no overlap; 1, identical).

| Quantity | Measurement | Page |
| :--- | :--- | :--- |
| Surface of a deep structure | Smoothing displaces no point of the surface by more than 0.6 mm. A few thin structures are drawn from another surface | [Internal anatomy](features/internal-anatomy.md) |
| Outline of a deep structure | NextBrain and FreeSurfer's aseg agree at Dice 0.77–0.89 on the 0.4 mm grid | [Segmentation agreement](features/segmentation-agreement.md) |
| Cortical areas projected from `fsaverage` | FreeSurfer's own parcellations, projected in the same way, agree with the subject's on 94% (Desikan-Killiany) and 83–84% (Destrieux) of the cortex | [Cortical atlases](features/cortical-atlases.md) |
| Coordinate from an MNI template | Dice is 0.80–0.92 for deep grey matter and the lateral ventricles and 0.72–0.74 for the cortex, across two templates | [Published coordinates](features/published-coordinates.md) |
| Cortical parcel at a template coordinate | The parcel agrees with the subject's own parcellation at 47% of points in template cortex. **Coordinate** therefore reports each region's share of a sphere of 5 mm radius | [Published coordinates](features/published-coordinates.md) |
| Fine structure registered from the template | The median distance between centroids is 1.2 mm (90th percentile, 2.9 mm). Structures under 100 mm³ take no value from a registered map | [Registration accuracy](features/registration-landing.md) |
| Tracts on the template | 93.4% of the published streamline length lies in the template's white matter | [Tracts](features/tracts.md) |
| Structure of a user's scan | MindSnap and FreeSurfer 8.2's aseg agree at a median Dice of 0.858 over 32 structures in 21 healthy adults (0.779–0.872 per scan, lower with age) | [Your scan](features/your-scan.md) |
| Outline of an old stroke on a user's scan | SynthStroke and the published masks agree at a median Dice of 0.78 in 12 chronic left-hemisphere strokes chosen as visible on T1 (0.54–0.89) | [Lesions in a scan](features/lesions-in-a-scan.md) |

(methods)=
## Methods by feature

::::{container} methods-directory

:::{container}
<h3 id="stage-and-tools">Stage and tools</h3>

- [Sections and cuts](features/sections-and-cuts.md)
- [Linked MRI](features/linked-mri.md)
- [Dissection and display](features/dissection-and-display.md)
- [Practice](features/practice.md)
- [Lesion report](features/lesion-report.md)
- [Published coordinates](features/published-coordinates.md)
- [Overlays](features/overlays.md)
- [Sharing and snapshots](features/sharing-and-snapshots.md)
- [Claude connector](features/claude-connector.md)
:::

:::{container}
<h3 id="anatomy">Anatomy</h3>

- [Cortical atlases](features/cortical-atlases.md)
- [Atlas comparison](features/atlas-comparison.md)
- [Internal anatomy](features/internal-anatomy.md)
- [Boundary certainty](features/boundary-certainty.md)
- [Segmentation agreement](features/segmentation-agreement.md)
- [Donor tissue](features/donor-tissue.md)
- [Registration accuracy](features/registration-landing.md)
- [MNI template](features/mni-template.md)
- [Your scan](features/your-scan.md)
- [Lesions in a scan](features/lesions-in-a-scan.md)
- [Spinal cord](features/spinal-cord.md)
- [Arousal nuclei](features/arousal-nuclei.md)
- [Tracts](features/tracts.md)
:::

:::{container}
<h3 id="functional-and-vascular-layers">Functional and vascular layers</h3>

- [Functional networks](features/functional-networks.md)
- [Functional divisions](features/functional-divisions.md)
- [Cerebellar functions](features/cerebellar-functions.md)
- [Striatal networks](features/striatal-networks.md)
- [Arterial territories](features/arterial-territories.md)
- [Receptor fingerprints](features/receptor-fingerprints.md)
- [Cell density by layer](features/cortical-layers.md)
- [Cortical thickness](features/cortical-thickness.md)
- [Sulcal depth](features/sulcal-depth.md)
- [Body map](features/body-map.md)
- [Language network](features/language-network.md)
:::

:::{container}
<h3 id="evidence-and-tours">Evidence and tours</h3>

- [Functions](features/functions.md)
- [Deficits](features/deficits.md)
- [Deficit catalogue](deficits/index.md)
- [Circuits](features/circuits.md)
- [Visual field map](features/visual-field-map.md)
- [Stroke cases](features/stroke-cases.md)
- [Stimulation responses](features/stimulation-responses.md)
- [Functional connectivity](features/functional-connectivity.md)
- [Disorder effects](features/disorder-effects.md)
:::

::::


[References](reference/references.md) lists the sources, their citations and the terms of their data.

## Common basis

Coordinates are in FreeSurfer surface RAS (right, anterior, superior) millimetres, centred on the conformed 256³ volume, unless MNI152 is named. Values are for CDMD `sub_013` unless the template is named. The template is MNI152NLin2009cAsym at 0.9 of its size, reconstructed and segmented with the procedure used for the subject.

An offline Python compiler (`brain_model`) turns the reconstruction and the source atlases into meshes, label volumes and data layers. Its validator checks them against their sources and writes its measurements to `validation.json`. A WebGL 2 viewer renders them in the browser.

## Citation

> Duquette, J. (2026). *Planum* [Computer software]. [doi:10.5281/zenodo.24428325](https://doi.org/10.5281/zenodo.24428325). RRID:SCR_029332.

This DOI resolves to the latest release. The DOI of the release in use is in [`CITATION.cff`](https://github.com/JoshuaDuq/planumatlas/blob/main/CITATION.cff). The sources of the view shown should be cited as well: **References for this view**, in the Provenance sheet, lists them as text, BibTeX or RIS. Some sources also require an [acknowledgement](reference/references.md#citation).

## Data availability

The published models and tracts are in the repository under `public/models/` and `public/diffusion/`, with the measurements of each build in `validation.json` and the origin of each tract file in `provenance.json`. Third-party data keep the terms of their origin, which are listed with the required acknowledgements in [References](reference/references.md#licences).

(code-availability)=
## Code availability

The viewer, the compiler, the published assets and these pages are in one repository, [JoshuaDuq/planumatlas](https://github.com/JoshuaDuq/planumatlas), under the GNU AGPL 3.0 or later. Each page ends with the code of its feature.

We generate the figures of these pages and of the README with [`scripts/figures.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/figures.mjs). Anatomical panels are captures of the viewer, cropped and composed without recolouring, and the plots are drawn from the published files and the evaluations in `data/`. Colours in the plots follow the palette for colour-blind readers of Wong (2011; [doi:10.1038/nmeth.1618](https://doi.org/10.1038/nmeth.1618)).

```bash
npm ci --prefix web
npx --prefix web playwright install chromium
npm run dev --prefix web          # in a second terminal: the viewer at http://127.0.0.1:5173/
node scripts/figures.mjs          # every figure; name figures to render only those
```

The figures of a user's scan need a computer with WebGPU and the path of a FreeSurfer licence in `FS_LICENSE`.

```{toctree}
:hidden:
:caption: Stage and tools

features/sections-and-cuts
features/linked-mri
features/dissection-and-display
features/practice
features/lesion-report
features/published-coordinates
features/overlays
features/sharing-and-snapshots
features/claude-connector
```

```{toctree}
:hidden:
:caption: Anatomy

features/cortical-atlases
features/atlas-comparison
features/internal-anatomy
features/boundary-certainty
features/segmentation-agreement
features/donor-tissue
features/registration-landing
features/mni-template
features/your-scan
features/lesions-in-a-scan
features/spinal-cord
features/arousal-nuclei
features/tracts
```

```{toctree}
:hidden:
:caption: Functional and vascular layers

features/functional-networks
features/functional-divisions
features/cerebellar-functions
features/striatal-networks
features/arterial-territories
features/receptor-fingerprints
features/cortical-layers
features/cortical-thickness
features/sulcal-depth
features/body-map
features/language-network
```

```{toctree}
:hidden:
:caption: Evidence and tours

features/functions
features/deficits
deficits/index
features/circuits
features/visual-field-map
features/stroke-cases
features/stimulation-responses
features/functional-connectivity
features/disorder-effects
```

```{toctree}
:hidden:
:caption: References

reference/references
reference/privacy
reference/connector-privacy
```

```{toctree}
:hidden:
:caption: Project

Open the viewer <https://planumatlas.com/>
Source on GitHub <https://github.com/JoshuaDuq/planumatlas>
```
