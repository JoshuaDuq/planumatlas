<p align="center">
  <a href="https://planumatlas.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset=".github/assets/planum-dark.svg">
      <img src=".github/assets/planum-light.svg" alt="Planum" width="216">
    </picture>
  </a>
</p>

<p align="center"><strong>An open three-dimensional atlas of the human brain on a single anatomy</strong></p>

<p align="center">
  <a href="https://planumatlas.com/"><strong>Open Planum</strong></a> ·
  <a href="https://planumatlas.com/docs/">Methods</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="#citation">Citation</a>
</p>

<p align="center">
  <a href="https://github.com/JoshuaDuq/planumatlas/actions/workflows/deploy.yml"><img alt="Build" src="https://img.shields.io/github/actions/workflow/status/JoshuaDuq/planumatlas/deploy.yml?branch=main&label=build"></a>
  <a href="LICENSE"><img alt="Licence: AGPL-3.0-or-later" src="https://img.shields.io/badge/licence-AGPL--3.0--or--later-28615d"></a>
  <a href="https://doi.org/10.5281/zenodo.24428325"><img alt="DOI: 10.5281/zenodo.24428325" src="https://img.shields.io/badge/DOI-10.5281%2Fzenodo.24428325-28615d"></a>
</p>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/overview-dark.webp">
  <img src=".github/assets/readme/overview-light.webp" alt="Three panels. a, the brain seen from the front in an exploded view, the two hemispheres in Destrieux colours pulled apart sideways, with the deep structures in NextBrain colours spread apart one by one between them, the corpus callosum on the midline, and the brainstem, cerebellum and cervical cord below. b, the left arcuate fasciculus and corticospinal tract inside a translucent cortex, coloured by orientation. c, the left hemisphere with language areas painted in three blues, and a key of the three z bands under it.">
</picture>

<sub><b>Fig. 1 | Anatomy, tracts and group evidence on one brain.</b> All panels show subject <code>sub_013</code> of the MGH Connectome Diffusion Microstructure Dataset (CDMD). <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&view=anterior&explode=1">Exploded view</a>, seen from the front. The hemispheres carry the Destrieux parcels and the deep structures are NextBrain’s. Each structure is moved whole along its own direction from the centre until it clears the structures nearer the centre; the caudate, putamen and lateral ventricle of each side move as one piece. The cerebellar lobules, corpus callosum and ventricles are those of the teaching set, drawn on this level. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left">Left arcuate fasciculus and corticospinal tract</a> reconstructed from the subject’s own diffusion MRI, seen from the left inside a cortex at 16% opacity. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior). <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=language">Neurosynth consistency map for language</a>, averaged within HCP-MMP areas and seen from the left. Areas with a mean <i>z</i> of at least 3 are painted in the three bands of the key; unpainted cortex is below that threshold. Scale bars are valid at the depth of the camera’s target.</sub>

## Overview

**Atlases of the human brain divide the same tissue by different criteria: the folds of the cortex<sup><a href="#ref-1">1</a>,<a href="#ref-2">2</a></sup>, multimodal magnetic resonance imaging<sup><a href="#ref-3">3</a></sup>, cytoarchitecture<sup><a href="#ref-4">4</a></sup>, functional connectivity<sup><a href="#ref-5">5</a></sup> or histology<sup><a href="#ref-6">6</a></sup>. The evidence that gives a region its meaning is as varied, from automated meta-analyses of functional imaging<sup><a href="#ref-7">7</a></sup> to stroke lesions<sup><a href="#ref-8">8</a></sup>, intracranial stimulation<sup><a href="#ref-9">9</a></sup> and case–control comparisons<sup><a href="#ref-10">10</a></sup>. Planum draws these layers on one anatomy in the browser, so that they can be read against one another. The anatomy is a single healthy adult from a public-domain dataset<sup><a href="#ref-11">11</a></sup>, whose cortical surfaces, sections and white-matter tracts all come from the same scans; a standard template<sup><a href="#ref-12">12</a></sup> can be chosen instead. Five cortical parcellations, three levels of internal anatomy, 35 tract bundles and published group findings for each region are shown with their sources and their limits, and the agreement of carried layers with this brain’s own labels is reported where it has them. Every view is a link that restores it.**

Planum runs in any browser with WebGL 2, in English and French, with keyboard and touch controls. It is free and needs no account or installation, and a file opened in it is read on the reader’s computer and never uploaded. Guided tours follow the main pathways step by step. A coordinate or a statistical map from a study can be placed on the brain to see where it falls.

> [!IMPORTANT]
> Planum is for research and education. It is not a medical device and must not inform diagnosis, treatment or any other clinical decision.

**Table 1 | Layers drawn in Planum.** Counts are of regions drawn over both hemispheres. Fig. 1 shows three of the layers.

| Layer | Source and contents |
| :--- | :--- |
| **Subject** | MGH CDMD `sub_013` (CC0)<sup><a href="#ref-11">11</a></sup>, reconstructed with FreeSurfer 8.2 |
| **Template** | MNI152NLin2009cAsym (ICBM 152 2009c)<sup><a href="#ref-12">12</a></sup> as a second brain, with bundles of the HCP1065 population-averaged tract atlas<sup><a href="#ref-13">13</a></sup> |
| **Cortex** | Destrieux<sup><a href="#ref-1">1</a></sup> (148 parcels) · Desikan-Killiany<sup><a href="#ref-2">2</a></sup> (68 regions) · HCP-MMP<sup><a href="#ref-3">3</a></sup> (360 areas) · Julich-Brain<sup><a href="#ref-4">4</a></sup> (278 areas) · Schaefer<sup><a href="#ref-5">5</a></sup> (400 parcels) |
| **Morphometry** | The subject’s own cortical thickness and sulcal depth, per vertex, from its FreeSurfer reconstruction |
| **Internal anatomy** | NextBrain<sup><a href="#ref-6">6</a></sup> (histological atlas, segmented on a 0.4 mm grid) · FreeSurfer aseg<sup><a href="#ref-14">14</a></sup> · a teaching set · SegmentAAN brainstem arousal nuclei<sup><a href="#ref-15">15</a>,<a href="#ref-16">16</a></sup> (10 nuclei) |
| **Cerebellum and cord** | CerebNet lobules<sup><a href="#ref-17">17</a></sup> (25) · Nettekoven functional regions<sup><a href="#ref-18">18</a></sup> (32) · PAM50 cervical cord<sup><a href="#ref-19">19</a></sup>, C1–C5 |
| **White matter** | 35 bundles from the subject’s diffusion MRI, 17 recognised by DIPY<sup><a href="#ref-20">20</a></sup> RecoBundles<sup><a href="#ref-21">21</a></sup> and 18 segmented by TractSeg<sup><a href="#ref-22">22</a></sup> |
| **Histology** | BigBrain<sup><a href="#ref-23">23</a></sup> cell densities by cortical layer in Julich-Brain areas |
| **Evidence** | Neurosynth maps<sup><a href="#ref-7">7</a></sup> · deficit profiles · Aphasia Recovery Cohort stroke lesions<sup><a href="#ref-8">8</a></sup> · stereo-electroencephalography (SEEG) responses from 26 people<sup><a href="#ref-9">9</a></sup> and from 613 people<sup><a href="#ref-24">24</a>,<a href="#ref-25">25</a></sup> · resting-state correlations<sup><a href="#ref-26">26</a></sup> · ENIGMA case–control effects<sup><a href="#ref-10">10</a></sup> |
| **Your data** | MNI coordinates · NIfTI-1 maps and 4D series · your own T1-weighted scan as the subject, all read in the browser |

## Anatomy

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/cortex-dark.webp">
  <img src=".github/assets/readme/cortex-light.webp" alt="Six lateral views of the same left hemisphere, coloured by Destrieux, HCP-MMP, Julich-Brain, Schaefer, CAB-NP networks and arterial territories.">
</picture>

<sub><b>Fig. 2 | Six colourings of one cortical surface.</b> The left hemisphere of CDMD <code>sub_013</code>, seen from the left. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left">Destrieux</a>, 148 gyral and sulcal parcels. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left">HCP-MMP</a>, 360 multimodal areas. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=left">Julich-Brain</a>, 278 cytoarchitectonic areas; cortex the atlas has not mapped (its gap maps) keeps the tissue colour. <b>d</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left">Schaefer</a>, 400 parcels, each in the colour of its network among seven. <b>e</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&colors=cab-np">CAB-NP</a>, 12 networks on HCP-MMP areas. <b>f</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=territory">Arterial territories</a> (ref. <a href="#ref-27">27</a>). The cerebellum keeps its lobule colours in <b>a</b>–<b>d</b>. All panels share one camera and one scale. Scale bars are valid at the depth of the camera’s target.</sub>

Five cortical atlases share one surface (Fig. 2a–d). The cortex can also be coloured by lobe, by the Yeo<sup><a href="#ref-28">28</a></sup> or CAB-NP<sup><a href="#ref-29">29</a></sup> networks, by arterial territory<sup><a href="#ref-27">27</a></sup> (Fig. 2e,f), by the subject’s T1-weighted signal or by its own cortical thickness and sulcal depth, and it can be drawn on the pial, mid-thickness or white surface to open the sulci. Beneath the cortex, the internal anatomy is drawn at one of three levels: NextBrain’s histological labels on a 0.4 mm grid, FreeSurfer’s aseg structures or a teaching set. All three continue down through the brainstem and its arousal nuclei, the cerebellar lobules and the cervical cord. A selected region reports its volume or surface area, its centroid and its source labels. **Focus**, **Isolate** and **Hide** dissect a region in context, and the **Exploded view** pulls the structures apart one by one, each whole (Fig. 1a). **Names on the brain** labels the regions in view, and **Highlight** marks a region in a colour the reader chooses.

Methods: [cortical atlases](https://planumatlas.com/docs/features/cortical-atlases.html) · [internal anatomy](https://planumatlas.com/docs/features/internal-anatomy.html) · [arousal nuclei](https://planumatlas.com/docs/features/arousal-nuclei.html) · [cell density by layer](https://planumatlas.com/docs/features/cortical-layers.html) · [cortical thickness](https://planumatlas.com/docs/features/cortical-thickness.html) · [sulcal depth](https://planumatlas.com/docs/features/sulcal-depth.html) · [spinal cord](https://planumatlas.com/docs/features/spinal-cord.html) · [dissection and display](https://planumatlas.com/docs/features/dissection-and-display.html)

## Sections and linked MRI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/sections-dark.webp">
  <img src=".github/assets/readme/sections-light.webp" alt="Top row, sagittal, coronal and axial cuts through the brain, the deep structures capped in NextBrain's histological label colours inside the Destrieux cortical ribbon. Bottom row, the subject's T1-weighted MRI in the same three planes.">
</picture>

<sub><b>Fig. 3 | Cuts through the model and the subject’s own scan in the same planes.</b> <b>a–c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=sagittal&pos=-12&view=right">Sagittal</a> (<i>x</i> = −12 mm, seen from the right), <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=coronal&pos=-4&view=anterior">coronal</a> (<i>y</i> = −4 mm, from the front) and <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=axial&pos=22&view=superior">axial</a> (<i>z</i> = 22 mm, from above) cuts of CDMD <code>sub_013</code> with <b>Internal anatomy</b> set to <b>NextBrain</b>. Each structure is capped where the plane meets it, the deep structures in the colours of NextBrain’s labels and the cortical ribbon in those of the Destrieux label volume. NextBrain divides the cerebellar cortex into its granular (dark blue) and molecular (pale) layers. <b>d–f</b>, The T1-weighted scan in the same planes, as <b>Linked MRI</b> draws them from each cut, over its 256 mm field of view. The coronal plane is in the radiological convention (the subject’s right on the image’s left) and the axial plane in the neurological convention. Positions are FreeSurfer surface RAS coordinates (right, anterior, superior). Scale bars in <b>a–c</b> are valid at the depth of the camera’s target.</sub>

Cuts are sagittal, coronal, axial or oblique at any angle (Fig. 3a–c). Cap colours come from the label volumes and follow the display, so the **Atlas**, **Colour** and **Internal anatomy** choices put Destrieux, Desikan-Killiany, HCP-MMP, Julich-Brain, Schaefer, NextBrain, arterial, cerebellar or striatal<sup><a href="#ref-30">30</a></sup> labels on the same cut. **Linked MRI** opens the scan in three planes around a shared crosshair (Fig. 3d–f), or as a series of sections of one plane. It offers window and level, the colours of the segmentation or of the 3D view, an outline of the selected region, the label at the crosshair and PNG export. It also opens from the profile of a function or a deficit and draws that paint on the scan.

Methods: [sections and cuts](https://planumatlas.com/docs/features/sections-and-cuts.html) · [linked MRI](https://planumatlas.com/docs/features/linked-mri.html) · [boundary certainty](https://planumatlas.com/docs/features/boundary-certainty.html) · [segmentation agreement](https://planumatlas.com/docs/features/segmentation-agreement.html)

## White matter

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/tracts-dark.webp">
  <img src=".github/assets/readme/tracts-light.webp" alt="Three views of orientation-coloured streamlines inside a translucent grey brain: the left superior longitudinal fasciculus from the side, both corticospinal tracts from the front, and the corpus callosum segments from above.">
</picture>

<sub><b>Fig. 4 | Association, projection and commissural tracts from one person’s diffusion MRI.</b> Tracts of CDMD <code>sub_013</code>. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=slf1-left,slf2-left,slf3-left">Left superior longitudinal fasciculus I–III</a>, seen from the left. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=anterior&opacity=0.16&tracts=cst-left,cst-right">Left and right corticospinal tracts</a>, from the front. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=superior&opacity=0.16&tracts=callosum-1,callosum-2,callosum-3,callosum-4,callosum-5,callosum-6,callosum-7">Seven segments of the corpus callosum</a>, from above. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior) inside a cortex at 16% opacity. All panels share one scale, and scale bars are valid at the depth of the camera’s target.</sub>

The **Tracts** tab draws 35 bundles reconstructed from this subject’s diffusion MRI, in both hemispheres where they are paired (Fig. 4). RecoBundles recognised 17 of them in a whole-brain tractogram: the arcuate, uncinate, inferior fronto-occipital, inferior and middle longitudinal fasciculi, the cingulum, the corticospinal tract and the superior longitudinal fasciculus of each side, and the corpus callosum. TractSeg segmented the other 18: the superior longitudinal fasciculus as SLF I–III, the corpus callosum as seven segments, the anterior thalamic radiation, and the middle and inferior cerebellar peduncles. Streamlines can be filtered by length, their lengths exported as CSV, and the bundles inspected on linked T1-weighted and fractional anisotropy images. Streamline counts are not axon counts, and lengths do not measure connection strength. On the [MNI template](#the-mni-template) the tab draws bundles of the HCP1065 population-averaged atlas instead.

Methods: [tracts](https://planumatlas.com/docs/features/tracts.html)

## Functional and clinical evidence

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/evidence-dark.webp">
  <img src=".github/assets/readme/evidence-light.webp" alt="Three panels with colour keys. a, the right hemisphere with spatial attention areas in blue. b, the right hemisphere with gyri painted in four colours, above a key of five neglect findings. c, two stroke lesions in blue and pink with their overlap in green inside a dark see-through left hemisphere.">
</picture>

<sub><b>Fig. 5 | Group evidence drawn on one anatomy.</b> All panels show CDMD <code>sub_013</code>. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&tab=functions&function=spatial-attention&view=right">Neurosynth consistency map for spatial attention</a>, averaged within HCP-MMP areas and seen from the right. Areas with a mean <i>z</i> of at least 3 are painted in the bands of the key. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=deficits&deficit=neglect&view=right">Regions cited for hemispatial neglect</a>, one colour per published finding, from the right. The fourth finding of the key cites the left fusiform gyrus, which this view hides. A sixth finding, on basal ganglia and thalamic lesions, has no mapped region and so no colour. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&region=destrieux:left:4&cases=M2295,M2272">Two lesions of the Aphasia Recovery Cohort</a> and their overlap inside a see-through cortex, in the default oblique view from the left, with the left subcentral region outlined in white. WAB-AQ, Western Aphasia Battery aphasia quotient. The keys are the viewer’s own. Scale bars are valid at the depth of the camera’s target.</sub>

These layers show published evidence on the anatomy, with its sources and limits (Fig. 5). A paint can also be drawn over the subject’s T1-weighted signal, which shows wherever nothing is painted. The layers describe group findings, templates and spatial overlap. They are not measurements of this individual or predictions for a patient.

**Table 2 | Evidence layers.**

| Layer | What it shows |
| :--- | :--- |
| [Functions](https://planumatlas.com/docs/features/functions.html) | Curated Neurosynth<sup><a href="#ref-7">7</a></sup> consistency maps with ranked regional scores, and further terms by search. |
| [Deficits](https://planumatlas.com/docs/features/deficits.html) | Profiles of acquired adult deficits, each finding with its regions, population, references and limits. |
| [Circuits](https://planumatlas.com/docs/features/circuits.html) | Guided pathways, landmark by landmark, with notes on the relays they omit. |
| [Stroke cases](https://planumatlas.com/docs/features/stroke-cases.html) | Lesions of the Aphasia Recovery Cohort<sup><a href="#ref-8">8</a></sup>, with lesion volume and Western Aphasia Battery aphasia quotient. |
| [Stimulation responses](https://planumatlas.com/docs/features/stimulation-responses.html) | SEEG response rates with their sample counts, from Lyu et al.<sup><a href="#ref-9">9</a></sup> (26 people) and F-TRACT<sup><a href="#ref-24">24</a>,<a href="#ref-25">25</a></sup> (613 people), with F-TRACT’s peak delay by distance. |
| [Disorder effects](https://planumatlas.com/docs/features/disorder-effects.html) | ENIGMA’s case–control differences in cortical thickness and subcortical volume<sup><a href="#ref-10">10</a></sup>, per Desikan-Killiany region and structure, only those that survive a 5% false discovery rate. |
| [Visual field map](https://planumatlas.com/docs/features/visual-field-map.html) | The response of visual areas V1–V3 to a dot in the visual field, predicted from this brain’s folding by the Benson template<sup><a href="#ref-31">31</a>,<a href="#ref-32">32</a></sup>, fitted to the HCP 7 Tesla retinotopy data<sup><a href="#ref-33">33</a></sup>, and a population receptive field model<sup><a href="#ref-34">34</a></sup>, on both hemispheres side by side. No retinotopy was measured. **Name the visual areas** outlines the 25 topographic maps of Wang et al.<sup><a href="#ref-35">35</a></sup>. |
| [Functional networks](https://planumatlas.com/docs/features/functional-networks.html) | Yeo 7, Yeo 17<sup><a href="#ref-28">28</a></sup> and CAB-NP 12<sup><a href="#ref-29">29</a></sup> networks, with [cerebellar](https://planumatlas.com/docs/features/cerebellar-functions.html)<sup><a href="#ref-18">18</a></sup> and [striatal](https://planumatlas.com/docs/features/striatal-networks.html)<sup><a href="#ref-30">30</a></sup> counterparts, [functional divisions](https://planumatlas.com/docs/features/functional-divisions.html) and the Yeo networks’ resting [correlation matrix](https://planumatlas.com/docs/features/functional-connectivity.html#network-matrix)<sup><a href="#ref-26">26</a></sup>. |

A selected region also opens its [atlas comparison](https://planumatlas.com/docs/features/atlas-comparison.html), [receptor fingerprint](https://planumatlas.com/docs/features/receptor-fingerprints.html) (up to 17 receptors), [functional connectivity](https://planumatlas.com/docs/features/functional-connectivity.html), [arterial territory](https://planumatlas.com/docs/features/arterial-territories.html) and [boundary certainty](https://planumatlas.com/docs/features/boundary-certainty.html).

## Bring your own data

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/overlay-dark.webp">
  <img src=".github/assets/readme/overlay-light.webp" alt="Five panels of a motor task map in red and blue on a grey brain. a, the left hemisphere with a red hand area and a blue patch below it, and a key of the two colour ramps under it. b, a sagittal cut with two red cerebellar clusters. c, a coronal cut with red in the left motor cortex and blue in the right. d, the same coronal plane on the T1-weighted MRI. e, the first rows of the cluster table, with peak values, coordinates and volumes.">
</picture>

<sub><b>Fig. 6 | A published group map opened in the Overlay tool.</b> The map is the motor task of the Human Connectome Project (HCP; ref. <a href="#ref-36">36</a>), right hand minus the average of all movements, as the group <i>z</i> map of 486 people (<a href="https://neurovault.org/images/3161/">NeuroVault image 3161</a>), drawn on CDMD <code>sub_013</code>. NeuroVault records its space as MNI without naming a template, so it was opened as an MNI map of unstated template, thresholded at |<i>z</i>| > 10 with the colour scale ending at 25. <b>a</b>, Left hemisphere, seen from the left. The hand area of the left motor cortex is red, and the precentral cortex below it, where the other movements dominate, is blue. <b>b</b>, Sagittal cut at <i>x</i> = 18 mm, seen from the right, with two right cerebellar clusters, on the side of the moving hand. <b>c</b>, Coronal cut at <i>y</i> = −22 mm, seen from the front, with red in the left motor cortex and blue in the right. <b>d</b>, The same plane on the subject’s T1-weighted scan in <b>Linked MRI</b>, in the radiological convention. <b>e</b>, The first rows of the cluster table after <b>Show all</b>, computed as nilearn’s <code>get_clusters_table</code> computes it, in template millimetres. The panels were captured with the map opened from its file, so they have no live view. Opened by its NeuroVault number, the map is kept in the link. Scale bars in <b>a–c</b> are valid at the depth of the camera’s target. Data: Human Connectome Project, WU-Minn Consortium.</sub>

A [published coordinate](https://planumatlas.com/docs/features/published-coordinates.html) from MNI152NLin2009cAsym or SPM12 space is placed on this brain, or one from MNI152NLin2009cAsym on the MNI template with no registration, and the report lists the regions around it. An [overlay](https://planumatlas.com/docs/features/overlays.html) is an MNI-space NIfTI-1 map or 4D series drawn on the surfaces, cut faces and MRI, with thresholds, clusters and a region time course (Fig. 6). The file is read in the browser and never uploaded. A [lesion report](https://planumatlas.com/docs/features/lesion-report.html) places a sphere of 3–30 mm radius and measures the tissue, functions, deficits and tracts it reaches.

**Open your scan…** under **Subject** reads a T1-weighted volume, in NIfTI, as a FreeSurfer `.mgz` or as a DICOM series, and opens it as the subject. [dcm2niix](https://github.com/rordenlab/dcm2niix), compiled to WebAssembly, converts a DICOM series in the browser. [Brainchop](https://github.com/neuroneural/brainchop-core)’s MindSnap model<sup><a href="#ref-37">37</a></sup> labels 68 Desikan-Killiany regions and 32 subcortical structures in the browser, and, where the browser has WebGPU and a FreeSurfer licence is loaded, FreeSurfer’s TopoFit fits the white and pial surfaces. FreeSurfer’s registration tools, compiled to WebAssembly, then carry Destrieux, HCP-MMP, Julich-Brain and Schaefer onto them from `fsaverage`. A dialog shows the scan’s planes, the labels and the fitted surfaces as each step finishes, and **Statistics…** lists each structure’s volume, the surface areas and each cortical region’s mean thickness, and saves the labels, the fitted surfaces, the thickness and the atlases as NIfTI and FreeSurfer files. A T1’s figures are estimates; a subject folder’s are measured from its FreeSurfer files, and a CSV saves them. The scan’s atlas areas carry the group data they carry on a published anatomy, from networks and functional divisions to receptor fingerprints and connectivity. A finished FreeSurfer subject folder opens in seconds with its own surfaces, labels and thickness and all five atlases, with no licence in the browser. A registered scan and a subject folder also carry Yeo’s 17 networks, the language network and the body map, and are coloured by their own sulcal depth. On a scan with surfaces, **Overlay** and **Coordinate** read a map or a coordinate in the scan’s own space, with no registration. The file is not uploaded, and links do not carry it. The scan is gone when the page reloads unless **Keep in this browser** saves its built anatomy there. The method was compared with FreeSurfer 8.2 on 21 healthy adults’ scans, aged 20 to 32 and 60 to 86. A lesion is labelled as normal tissue or left out, and the result is not for diagnosis ([your scan](https://planumatlas.com/docs/features/your-scan.html)).

Every view is a [link](https://planumatlas.com/docs/features/sharing-and-snapshots.html) that restores the selection, camera, section, display, highlights and placed lesion, and **Copy embed code** puts the view in a course page. **Save image (PNG)** exports the stage at 2× or 3× with its orientation, scale and colour key. **References for this view** gives the sources behind what is shown as text, .bib or .ris, and the atlas’s region table downloads as CSV.

## The MNI template

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/template-dark.webp">
  <img src=".github/assets/readme/template-light.webp" alt="Three lateral views of a left hemisphere at the same scale. a, the individual brain in Destrieux colours, with deep, narrow folds and a cerebellum divided into coloured lobules. b, the MNI template in the same colours, with broader, smoother folds and a cerebellum divided into smoother lobules. c, the template see-through, with the arcuate fasciculus and corticospinal tract coloured by direction.">
</picture>

<sub><b>Fig. 7 | One atlas on a person and on the template.</b> <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left">CDMD <code>sub_013</code></a> with Destrieux parcels, seen from the left. <b>b</b>, <a href="https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&view=left">The MNI template</a> at 0.9 of its size, in the same view. Its folds are broader and smoother, and its cerebellum is divided into the same 25 lobules with fewer of their fissures showing. <b>c</b>, <a href="https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left">The left arcuate fasciculus and corticospinal tract of the HCP1065 population-averaged atlas</a>, drawn on the template inside a cortex at 16% opacity and coloured by local orientation as in Fig. 4. All panels share one camera and one scale, and scale bars are valid at the depth of the camera’s target.</sub>

**MNI template (ICBM 152 2009c)** under **Subject** puts the atlases on MNI152NLin2009cAsym, reconstructed and segmented as `sub_013` is and drawn at 0.9 of its size, the mean brain size of the 26 CDMD adults (Fig. 7a,b). A coordinate or map in its space then lands with no registration. The template carries the same five cortical atlases, aseg, NextBrain, the teaching set and the arousal nuclei, with the striatal networks, functional cerebellar regions and arterial territories registered onto it as onto `sub_013`. Its **Tracts** tab draws bundles of the HCP1065 population-averaged atlas<sup><a href="#ref-13">13</a></sup>, distributed with the HCP-1065 template, an average of 1,065 people of the Human Connectome Project (Fig. 7c). The template is an average, so its folds are nobody’s, and it has no spinal cord. The circuits that need one stay on `sub_013`, as do the stroke cases and the visual field map.

Methods: [MNI template](https://planumatlas.com/docs/features/mni-template.html) · [tracts](https://planumatlas.com/docs/features/tracts.html#tracts-template)

## Accuracy and limitations

Planum measures what it draws. The compiler writes each measurement to `validation.json`, and each [methods page](https://planumatlas.com/docs/) lists the tests behind its feature. Values in Table 3 are for CDMD `sub_013` unless the template is named.

**Table 3 | Measured accuracy and agreement.** Dice, Dice overlap coefficient (0, no overlap; 1, identical).

| What is read | What was measured | Methods |
| :--- | :--- | :--- |
| The surface of a deep structure | Smoothing moves no point of the surface by more than 0.6 mm and moves no voxel centre across it. A few thin structures are drawn from another surface, because their own voxels break into pieces | [Internal anatomy](https://planumatlas.com/docs/features/internal-anatomy.html) |
| The outline of a deep structure | NextBrain and FreeSurfer’s aseg agree at Dice 0.77–0.89 for the caudate, putamen, thalamus, hippocampus and amygdala of both sides | [Segmentation agreement](https://planumatlas.com/docs/features/segmentation-agreement.html) |
| A coordinate or map from an MNI template | After registration of two templates to this brain, deep grey matter and the lateral ventricles overlap its own at Dice 0.80–0.92 and cortex at 0.72–0.74; a point carried there and back returns within 0.06 mm (median) | [Published coordinates](https://planumatlas.com/docs/features/published-coordinates.html) |
| A structure carried from the template | Its centre lands a median of 1.2 mm from this brain’s own (90th percentile 2.9 mm; 508 NextBrain structures). Median Dice is 0.37 overall and 0.12 under 20 mm³, so a structure under 100 mm³ takes no value from a registered map | [Registration landing](https://planumatlas.com/docs/features/registration-landing.html) |
| A cortical parcel looked up from template space | A single parcel agrees with this brain’s own parcellation for 47% of points in template cortex (65% where the point lands in a parcel), so a coordinate is reported as each region’s share of a sphere of 5 mm radius | [Published coordinates](https://planumatlas.com/docs/features/published-coordinates.html) |
| Tracts on the template | 93.4% of the published streamline length lies in the template’s white matter | [Tracts](https://planumatlas.com/docs/features/tracts.html#tracts-template) |

Four limits bound every view. First, the anatomy is one person’s: its folding is not typical everywhere, and one brain cannot show how much people differ. Second, the evidence layers are group findings carried onto this brain by an area’s name, by surface registration or by volume registration, with the errors of Table 3; they are not measurements of this individual. Third, tractography reconstructs pathways, not axons, and its streamline counts and lengths are not measures of connection strength. Fourth, the visual field map is a prediction from cortical folding, not a measurement. Each methods page ends its account with the limitations of its feature.

## How it is built

```mermaid
flowchart LR
  src["Subject T1 and diffusion MRI<br/>published atlases and datasets"]
  prep["scripts/<br/>reconstruction · segmentation<br/>tractography · registration"]
  build["brain_model<br/>compiler and validator"]
  assets["public/<br/>glTF meshes · label volumes<br/>JSON layers · validation.json"]
  web["web/<br/>Svelte · Three.js · WebGL 2"]
  src --> prep --> build --> assets --> web
```

Preparation scripts reconstruct, segment, track and register the subject once, and reconstruct and segment the MNI template the same way. The `brain_model` compiler turns the results into meshes, gzipped label volumes and JSON layers, and records its measurements in `validation.json`; its validator checks the published anatomy against the source volumes, surfaces and labels. Deployment is gated on the Python tests, the anatomy validation and the web tests, each rerun when its inputs change. In the viewer, the **Provenance** panel names the subject, reconstruction, atlases and source files behind what is shown.

| Path | Contents |
| :--- | :--- |
| [`brain_model/`](brain_model) | Offline Python compiler and validator |
| [`config/`](config), [`data/`](data) | Build configuration, the committed reconstruction and curated evidence layers |
| [`scripts/`](scripts) | Reconstruction, segmentation, tractography, registration, data retrieval and the figure generator |
| [`public/`](public) | Published models and diffusion data served to the viewer |
| [`web/`](web) | The viewer and its rendering engine |
| [`docs/`](docs) | Sphinx methods pages |
| [`tests/`](tests) | Python tests |

## Getting started

Open **[planumatlas.com](https://planumatlas.com/)**. To run the viewer locally you need Node.js 24 (`.nvmrc`) and a WebGL 2 browser. The published assets are in the repository, 1 GB under `public/`, so no Python build is needed to explore them.

```bash
git clone --depth 1 https://github.com/JoshuaDuq/planumatlas.git
cd planumatlas/web
npm ci
npm run dev
```

Vite prints the local address, normally `http://127.0.0.1:5173/`.

<details>
<summary><strong>Rebuild, validate and test</strong></summary>

The pipeline uses [uv](https://docs.astral.sh/uv/) and Python 3.12 or 3.13. Some build layers read source downloads kept outside the repository under `data/cache/`; the [methods pages](https://planumatlas.com/docs/) name each source.

```bash
uv sync --locked
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest
npm test --prefix web
```

To run the format check, lint and unit tests before each push, enable the repository's hook once: `git config core.hooksPath .githooks`.

Build the methods documentation, which needs Python 3.13, with warnings treated as errors:

```bash
uv sync --locked --group docs
uv run sphinx-build -W -b html docs docs/_build/html
```

Each methods page lists the commands that rebuild and test its feature under **Code availability**.

</details>

<details>
<summary><strong>Use the rendering engine</strong></summary>

`createEngine`, exported from [`web/src/lib/engine/index.ts`](web/src/lib/engine/index.ts), loads an anatomy into a Three.js scene without the viewer’s interface. Its contract, the `Engine`, `EngineModel` and `EngineSections` types, is in [`web/src/lib/engine/api.ts`](web/src/lib/engine/api.ts).

</details>

<details>
<summary><strong>Regenerate the figures</strong></summary>

One script renders every figure of this README and of the [methods pages](https://planumatlas.com/docs/) from the viewer.

```bash
npx --prefix web playwright install chromium
npm run dev --prefix web          # in a second terminal: the viewer at http://127.0.0.1:5173/
node scripts/figures.mjs          # every figure; name figures to render only those
node scripts/figures.mjs --links  # each legend's live-view links against the captured states
```

The [figure script](scripts/figures.mjs) reads the [figure definitions](scripts/figure-definitions.mjs), captures each panel in headless Chromium from the local viewer, crops each capture to its content without recolouring it, and writes light and dark versions to [`.github/assets/readme/`](.github/assets/readme) and [`docs/features/figures/`](docs/features/figures). It draws the panel letters, the scale bars and the colour keys itself, from the viewer’s own. Plots come from [`scripts/figure_plots.py`](scripts/figure_plots.py), which the script runs through uv with pinned versions and which reads only the published files. For Fig. 6 the script downloads the HCP map from NeuroVault and opens it in the Overlay tool. For the methods page of Your scan it opens CDMD `sub_013`’s published T1 as a reader’s scan, which takes about a minute a panel and a computer with WebGPU. Pass another origin, such as `https://planumatlas.com/`, as the first argument to render from it.

</details>

## Citation

If you use Planum, cite it and the data behind the views you use; the [references](https://planumatlas.com/docs/reference/references.html) list each source and the acknowledgement it requires. GitHub’s **Cite this repository** menu reads [`CITATION.cff`](CITATION.cff).

Each release is archived on Zenodo. [10.5281/zenodo.24616739](https://doi.org/10.5281/zenodo.24616739) is version 0.1.3; [10.5281/zenodo.24428325](https://doi.org/10.5281/zenodo.24428325) always resolves to the latest release. Planum is registered in the SciCrunch Registry as [RRID:SCR_029332](https://scicrunch.org/resolver/RRID:SCR_029332).

```bibtex
@software{planum,
  author  = {Duquette, Joshua},
  title   = {Planum},
  version = {0.1.3},
  year    = {2026},
  doi     = {10.5281/zenodo.24616739},
  url     = {https://planumatlas.com},
  note    = {RRID:SCR_029332},
  license = {AGPL-3.0-or-later}
}
```

## Licence and data terms

**Code availability.** The viewer, the compiler and the methods pages are in this repository under the [GNU AGPL 3.0 or later](LICENSE): anyone who runs a modified version for others, including as a website, must offer them its source. [NOTICE](NOTICE) sets out its scope, and each release is archived on Zenodo ([Citation](#citation)).

**Data availability.** The published models and tracts are in this repository under `public/`. Neuroimaging data and derived assets under `data/`, `public/models/` and `public/diffusion/` keep the terms of their origin (Table 4); [`public/models/licenses/`](public/models/licenses) holds the licence texts shipped with them, and the [references](https://planumatlas.com/docs/reference/references.html) link the rest.

**Table 4 | Terms of the third-party data.**

| Terms | Data |
| :--- | :--- |
| CC0 1.0 | MGH CDMD subject data, Aphasia Recovery Cohort dataset, NextBrain donor sections |
| FreeSurfer Software License | FreeSurfer reconstruction and atlases, SegmentAAN arousal nuclei, TopoFit surface models |
| HCP Open Access Data Use Terms | HCP-MMP |
| CAB-NP License (non-commercial) | CAB-NP networks |
| CC BY-NC-SA 4.0 | Julich-Brain, receptor fingerprints, F-TRACT, BigBrain cell densities |
| CC BY-NC 3.0 | Nettekoven cerebellar atlas, SUIT |
| CC BY-SA 4.0 | Arterial territories, HCP1065 tract atlas (the MNI template’s tracts) |
| CC BY 4.0 | Lyu et al. stimulation responses, Domhof et al. functional connectivity, TractSeg weights, Wang et al. visual areas, LanA language atlas<sup><a href="#ref-38">38</a></sup> |
| ODbL 1.0 | Neurosynth |
| AGPL-3.0 | Benson visual-field template (neuropythy) |
| MNI template licence | MNI152NLin2009cAsym |
| GPL-2.0-or-later | SPM12 tissue probability maps (built from IXI, CC BY-SA 3.0) |
| MIT | Schaefer parcellation, PAM50, Brainchop MindSnap weights |
| BSD-2-Clause | Aphasia Recovery Cohort normalised lesions |
| BSD-3-Clause | ENIGMA disorder effects (ENIGMA Toolbox) |

Some terms are non-commercial or require attribution. Consult the [references, licences and acknowledgements](https://planumatlas.com/docs/reference/references.html) before reusing any data.

The map in Fig. 6 is not distributed with Planum; [the figure script](scripts/figures.mjs) downloads it from NeuroVault. Data were provided by the Human Connectome Project, WU-Minn Consortium (Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657) funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for Neuroscience Research; and by the McDonnell Center for Systems Neuroscience at Washington University.

## AI assistance

Much of the code was written with Claude (Anthropic) through Claude Code. Some of the commits up to 5 December 2026 carry a `Co-Authored-By: Claude` trailer; later ones do not. The subject, every atlas and dataset, the check each had to pass before it shipped, and what was published or rejected were chosen or approved by the author.

## References

1. <a id="ref-1"></a>Destrieux, C., Fischl, B., Dale, A. & Halgren, E. Automatic parcellation of human cortical gyri and sulci using standard anatomical nomenclature. *Neuroimage* **53**, 1–15 (2010). [doi:10.1016/j.neuroimage.2010.06.010](https://doi.org/10.1016/j.neuroimage.2010.06.010)
2. <a id="ref-2"></a>Desikan, R. S. et al. An automated labeling system for subdividing the human cerebral cortex on MRI scans into gyral based regions of interest. *Neuroimage* **31**, 968–980 (2006). [doi:10.1016/j.neuroimage.2006.01.021](https://doi.org/10.1016/j.neuroimage.2006.01.021)
3. <a id="ref-3"></a>Glasser, M. F. et al. A multi-modal parcellation of human cerebral cortex. *Nature* **536**, 171–178 (2016). [doi:10.1038/nature18933](https://doi.org/10.1038/nature18933)
4. <a id="ref-4"></a>Amunts, K., Mohlberg, H., Bludau, S. & Zilles, K. Julich-Brain: A 3D probabilistic atlas of the human brain's cytoarchitecture. *Science* **369**, 988–992 (2020). [doi:10.1126/science.abb4588](https://doi.org/10.1126/science.abb4588)
5. <a id="ref-5"></a>Schaefer, A. et al. Local-global parcellation of the human cerebral cortex from intrinsic functional connectivity MRI. *Cereb. Cortex* **28**, 3095–3114 (2018). [doi:10.1093/cercor/bhx179](https://doi.org/10.1093/cercor/bhx179)
6. <a id="ref-6"></a>Casamitjana, A. et al. A probabilistic histological atlas of the human brain for MRI segmentation. *Nature* **648**, 678–685 (2025). [doi:10.1038/s41586-025-09708-2](https://doi.org/10.1038/s41586-025-09708-2)
7. <a id="ref-7"></a>Yarkoni, T., Poldrack, R. A., Nichols, T. E., Van Essen, D. C. & Wager, T. D. Large-scale automated synthesis of human functional neuroimaging data. *Nat. Methods* **8**, 665–670 (2011). [doi:10.1038/nmeth.1635](https://doi.org/10.1038/nmeth.1635)
8. <a id="ref-8"></a>Gibson, M. et al. The Aphasia Recovery Cohort, an open-source chronic stroke repository. *Sci. Data* **11**, 981 (2024). [doi:10.1038/s41597-024-03819-7](https://doi.org/10.1038/s41597-024-03819-7)
9. <a id="ref-9"></a>Lyu, D., Stiger, J. R., Lusk, Z., Buch, V. & Parvizi, J. Mapping human thalamocortical connectivity with electrical stimulation and recording. *Nat. Neurosci.* **28**, 1797–1809 (2025). [doi:10.1038/s41593-025-02009-x](https://doi.org/10.1038/s41593-025-02009-x)
10. <a id="ref-10"></a>Larivière, S. et al. The ENIGMA Toolbox: multiscale neural contextualization of multisite neuroimaging datasets. *Nat. Methods* **18**, 698–700 (2021). [doi:10.1038/s41592-021-01186-4](https://doi.org/10.1038/s41592-021-01186-4)
11. <a id="ref-11"></a>Tian, Q. et al. Comprehensive diffusion MRI dataset for in vivo human brain microstructure mapping using 300 mT/m gradients. *Sci. Data* **9**, 7 (2022). [doi:10.1038/s41597-021-01092-6](https://doi.org/10.1038/s41597-021-01092-6)
12. <a id="ref-12"></a>Fonov, V. et al. Unbiased average age-appropriate atlases for pediatric studies. *Neuroimage* **54**, 313–327 (2011). [doi:10.1016/j.neuroimage.2010.07.033](https://doi.org/10.1016/j.neuroimage.2010.07.033)
13. <a id="ref-13"></a>Yeh, F.-C. Population-based tract-to-region connectome of the human brain and its hierarchical topology. *Nat. Commun.* **13**, 4933 (2022). [doi:10.1038/s41467-022-32595-4](https://doi.org/10.1038/s41467-022-32595-4)
14. <a id="ref-14"></a>Fischl, B. et al. Whole brain segmentation: automated labeling of neuroanatomical structures in the human brain. *Neuron* **33**, 341–355 (2002). [doi:10.1016/s0896-6273(02)00569-x](https://doi.org/10.1016/s0896-6273(02)00569-x)
15. <a id="ref-15"></a>Edlow, B. L. et al. Multimodal MRI reveals brainstem connections that sustain wakefulness in human consciousness. *Sci. Transl. Med.* **16**, eadj4303 (2024). [doi:10.1126/scitranslmed.adj4303](https://doi.org/10.1126/scitranslmed.adj4303)
16. <a id="ref-16"></a>Olchanyi, M. D. et al. Automated MRI segmentation of brainstem nuclei critical to consciousness. *Hum. Brain Mapp.* **46**, e70357 (2025). [doi:10.1002/hbm.70357](https://doi.org/10.1002/hbm.70357)
17. <a id="ref-17"></a>Faber, J. et al. CerebNet: A fast and reliable deep-learning pipeline for detailed cerebellum sub-segmentation. *Neuroimage* **264**, 119703 (2022). [doi:10.1016/j.neuroimage.2022.119703](https://doi.org/10.1016/j.neuroimage.2022.119703)
18. <a id="ref-18"></a>Nettekoven, C. et al. A hierarchical atlas of the human cerebellum for functional precision mapping. *Nat. Commun.* **15**, 8376 (2024). [doi:10.1038/s41467-024-52371-w](https://doi.org/10.1038/s41467-024-52371-w)
19. <a id="ref-19"></a>De Leener, B. et al. PAM50: Unbiased multimodal template of the brainstem and spinal cord aligned with the ICBM152 space. *Neuroimage* **165**, 170–179 (2018). [doi:10.1016/j.neuroimage.2017.10.041](https://doi.org/10.1016/j.neuroimage.2017.10.041)
20. <a id="ref-20"></a>Garyfallidis, E. et al. Dipy, a library for the analysis of diffusion MRI data. *Front. Neuroinform.* **8**, 8 (2014). [doi:10.3389/fninf.2014.00008](https://doi.org/10.3389/fninf.2014.00008)
21. <a id="ref-21"></a>Garyfallidis, E. et al. Recognition of white matter bundles using local and global streamline-based registration and clustering. *Neuroimage* **170**, 283–295 (2018). [doi:10.1016/j.neuroimage.2017.07.015](https://doi.org/10.1016/j.neuroimage.2017.07.015)
22. <a id="ref-22"></a>Wasserthal, J., Neher, P. & Maier-Hein, K. H. TractSeg - fast and accurate white matter tract segmentation. *Neuroimage* **183**, 239–253 (2018). [doi:10.1016/j.neuroimage.2018.07.070](https://doi.org/10.1016/j.neuroimage.2018.07.070)
23. <a id="ref-23"></a>Amunts, K. et al. BigBrain: an ultrahigh-resolution 3D human brain model. *Science* **340**, 1472–1475 (2013). [doi:10.1126/science.1235381](https://doi.org/10.1126/science.1235381)
24. <a id="ref-24"></a>Trebaul, L. et al. Probabilistic functional tractography of the human cortex revisited. *Neuroimage* **181**, 414–429 (2018). [doi:10.1016/j.neuroimage.2018.07.039](https://doi.org/10.1016/j.neuroimage.2018.07.039)
25. <a id="ref-25"></a>Jedynak, M. et al. F-TRACT: a probabilistic atlas of anatomo-functional connectivity of the human brain (F-TRACT_P_01_v2307). *EBRAINS* [doi:10.25493/JYVR-WJ7](https://doi.org/10.25493/JYVR-WJ7) (2023).
26. <a id="ref-26"></a>Domhof, J. W. M., Jung, K., Eickhoff, S. B. & Popovych, O. V. Parcellation-induced variation of empirical and simulated brain connectomes at group and subject levels. *Netw. Neurosci.* **5**, 798–830 (2021). [doi:10.1162/netn_a_00202](https://doi.org/10.1162/netn_a_00202)
27. <a id="ref-27"></a>Liu, C.-F. et al. Digital 3D brain MRI arterial territories atlas. *Sci. Data* **10**, 74 (2023). [doi:10.1038/s41597-022-01923-0](https://doi.org/10.1038/s41597-022-01923-0)
28. <a id="ref-28"></a>Yeo, B. T. T. et al. The organization of the human cerebral cortex estimated by intrinsic functional connectivity. *J. Neurophysiol.* **106**, 1125–1165 (2011). [doi:10.1152/jn.00338.2011](https://doi.org/10.1152/jn.00338.2011)
29. <a id="ref-29"></a>Ji, J. L. et al. Mapping the human brain's cortical-subcortical functional network organization. *Neuroimage* **185**, 35–57 (2019). [doi:10.1016/j.neuroimage.2018.10.006](https://doi.org/10.1016/j.neuroimage.2018.10.006)
30. <a id="ref-30"></a>Choi, E. Y., Yeo, B. T. T. & Buckner, R. L. The organization of the human striatum estimated by intrinsic functional connectivity. *J. Neurophysiol.* **108**, 2242–2263 (2012). [doi:10.1152/jn.00270.2012](https://doi.org/10.1152/jn.00270.2012)
31. <a id="ref-31"></a>Benson, N. C., Butt, O. H., Brainard, D. H. & Aguirre, G. K. Correction of distortion in flattened representations of the cortical surface allows prediction of V1–V3 functional organization from anatomy. *PLoS Comput. Biol.* **10**, e1003538 (2014). [doi:10.1371/journal.pcbi.1003538](https://doi.org/10.1371/journal.pcbi.1003538)
32. <a id="ref-32"></a>Benson, N. C. & Winawer, J. Bayesian analysis of retinotopic maps. *eLife* **7**, e40224 (2018). [doi:10.7554/eLife.40224](https://doi.org/10.7554/eLife.40224)
33. <a id="ref-33"></a>Benson, N. C. et al. The Human Connectome Project 7 Tesla retinotopy dataset: Description and population receptive field analysis. *J. Vis.* **18**, 23 (2018). [doi:10.1167/18.13.23](https://doi.org/10.1167/18.13.23)
34. <a id="ref-34"></a>Dumoulin, S. O. & Wandell, B. A. Population receptive field estimates in human visual cortex. *Neuroimage* **39**, 647–660 (2008). [doi:10.1016/j.neuroimage.2007.09.034](https://doi.org/10.1016/j.neuroimage.2007.09.034)
35. <a id="ref-35"></a>Wang, L., Mruczek, R. E., Arcaro, M. J. & Kastner, S. Probabilistic maps of visual topography in human cortex. *Cereb. Cortex* **25**, 3911–3931 (2015). [doi:10.1093/cercor/bhu277](https://doi.org/10.1093/cercor/bhu277)
36. <a id="ref-36"></a>Barch, D. M. et al. Function in the human connectome: task-fMRI and individual differences in behavior. *Neuroimage* **80**, 169–189 (2013). [doi:10.1016/j.neuroimage.2013.05.033](https://doi.org/10.1016/j.neuroimage.2013.05.033)
37. <a id="ref-37"></a>Plis, S. M. et al. Brainchop: Providing an edge ecosystem for deployment of neuroimaging artificial intelligence models. *Aperture Neuro* **4** (2024). [doi:10.52294/001c.123059](https://doi.org/10.52294/001c.123059)
38. <a id="ref-38"></a>Lipkin, B. et al. Probabilistic atlas for the language network based on precision fMRI data from >800 individuals. *Sci. Data* **9**, 529 (2022). [doi:10.1038/s41597-022-01645-3](https://doi.org/10.1038/s41597-022-01645-3)

The [references page](https://planumatlas.com/docs/reference/references.html) of the methods site gives the complete bibliography, with the version, licence and acknowledgement of each source.
