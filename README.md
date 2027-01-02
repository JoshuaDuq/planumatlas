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

<sub><b>Fig. 1 | Anatomy, tracts and group evidence on one brain.</b> All panels show subject <code>sub_013</code> of the MGH Connectome Diffusion Microstructure Dataset (CDMD). <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&view=anterior&explode=1">Exploded view</a> from the front, with the hemispheres in the colours of the Destrieux parcels and the deep structures in those of NextBrain. The cerebellar lobules, corpus callosum and ventricles are those of the teaching set. Structures are displaced without deformation. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left">Left arcuate fasciculus and corticospinal tract</a>, reconstructed from the subject’s diffusion MRI and seen from the left inside a cortex at 16% opacity. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior). <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&tab=functions&function=language">Neurosynth consistency map for language</a>, averaged within HCP-MMP areas and seen from the left. Areas with a mean <i>z</i> of at least 3 are coloured in the three bands of the key. Scale bars are valid at the depth of the camera’s target.</sub>

## Overview

**Atlases of the human brain divide the same tissue by different criteria, including the folding of the cortex<sup><a href="#ref-1">1</a>,<a href="#ref-2">2</a></sup>, multimodal magnetic resonance imaging<sup><a href="#ref-3">3</a></sup>, cytoarchitecture<sup><a href="#ref-4">4</a></sup>, functional connectivity<sup><a href="#ref-5">5</a></sup> and histology<sup><a href="#ref-6">6</a></sup>. The evidence on what each region does is as varied, from automated meta-analyses of functional imaging<sup><a href="#ref-7">7</a></sup> to stroke lesions<sup><a href="#ref-8">8</a></sup>, intracranial stimulation<sup><a href="#ref-9">9</a></sup> and case–control comparisons<sup><a href="#ref-10">10</a></sup>. Planum presents these layers on one anatomy in the browser, where they can be read against one another. The anatomy is that of a single healthy adult from a public-domain dataset<sup><a href="#ref-11">11</a></sup>, and we derived the cortical surfaces, the sections and the white-matter tracts from that person’s own scans. A standard template<sup><a href="#ref-12">12</a></sup> can be used instead. Each layer is shown with its sources and limits, and we report how well registered layers agree with the subject’s own labels where this can be measured.**

Planum is free and runs in any browser with WebGL 2, in English and French, without an account or installation. Guided tours follow the main pathways. A coordinate or a statistical map from a study can be placed on the brain, and files opened in Planum stay on the user’s computer.

> [!IMPORTANT]
> Planum is for research and education. It is not a medical device and must not inform diagnosis, treatment or any other clinical decision.

**Table 1 | Layers available in Planum.** Counts are of regions over both hemispheres.

| Layer | Source and contents |
| :--- | :--- |
| **Subject** | MGH CDMD `sub_013` (CC0)<sup><a href="#ref-11">11</a></sup>, reconstructed with FreeSurfer 8.2 |
| **Template** | MNI152NLin2009cAsym (ICBM 152 2009c)<sup><a href="#ref-12">12</a></sup> as an alternative anatomy, with bundles of the HCP1065 population-averaged tract atlas<sup><a href="#ref-13">13</a></sup> |
| **Cortex** | Destrieux<sup><a href="#ref-1">1</a></sup> (148 parcels) · Desikan-Killiany<sup><a href="#ref-2">2</a></sup> (68 regions) · HCP-MMP<sup><a href="#ref-3">3</a></sup> (360 areas) · Julich-Brain<sup><a href="#ref-4">4</a></sup> (278 areas) · Schaefer<sup><a href="#ref-5">5</a></sup> (400 parcels) |
| **Morphometry** | Cortical thickness and sulcal depth of the subject at each vertex, from the FreeSurfer reconstruction |
| **Internal anatomy** | NextBrain<sup><a href="#ref-6">6</a></sup> (histological atlas, segmented on a 0.4 mm grid) · FreeSurfer aseg<sup><a href="#ref-14">14</a></sup> · a teaching set · SegmentAAN brainstem arousal nuclei<sup><a href="#ref-15">15</a>,<a href="#ref-16">16</a></sup> (10 nuclei) |
| **Cerebellum and cord** | CerebNet lobules<sup><a href="#ref-17">17</a></sup> (25) · Nettekoven functional regions<sup><a href="#ref-18">18</a></sup> (32) · PAM50 cervical cord<sup><a href="#ref-19">19</a></sup>, C1–C5 |
| **White matter** | 35 bundles from the subject’s diffusion MRI, 17 recognised by DIPY<sup><a href="#ref-20">20</a></sup> RecoBundles<sup><a href="#ref-21">21</a></sup> and 18 segmented by TractSeg<sup><a href="#ref-22">22</a></sup> |
| **Histology** | BigBrain<sup><a href="#ref-23">23</a></sup> cell densities by cortical layer in Julich-Brain areas |
| **Evidence** | Neurosynth maps<sup><a href="#ref-7">7</a></sup> · deficit profiles · Aphasia Recovery Cohort stroke lesions<sup><a href="#ref-8">8</a></sup> · stereo-electroencephalography (SEEG) responses from 26 people<sup><a href="#ref-9">9</a></sup> and from 613 people<sup><a href="#ref-24">24</a>,<a href="#ref-25">25</a></sup> · resting-state correlations<sup><a href="#ref-26">26</a></sup> · ENIGMA case–control effects<sup><a href="#ref-10">10</a></sup> |
| **Your data** | MNI coordinates · NIfTI-1 maps and 4D series · a T1-weighted scan or FreeSurfer subject folder, opened as the subject |

## Anatomy

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/cortex-dark.webp">
  <img src=".github/assets/readme/cortex-light.webp" alt="Six lateral views of the same left hemisphere, coloured by Destrieux, HCP-MMP, Julich-Brain, Schaefer, CAB-NP networks and arterial territories.">
</picture>

<sub><b>Fig. 2 | Six colourings of one cortical surface.</b> The left hemisphere of CDMD <code>sub_013</code>, seen from the left. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left">Destrieux</a>, 148 gyral and sulcal parcels. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left">HCP-MMP</a>, 360 multimodal areas. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=julich&detail=learning&view=left">Julich-Brain</a>, 278 cytoarchitectonic areas. Unmapped cortex keeps the tissue colour. <b>d</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=schaefer&detail=learning&view=left">Schaefer</a>, 400 parcels, each in the colour of its network among seven. <b>e</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&view=left&colors=cab-np">CAB-NP</a>, 12 networks on HCP-MMP areas. <b>f</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left&colors=territory">Arterial territories</a> (ref. <a href="#ref-27">27</a>). Scale bars are valid at the depth of the camera’s target.</sub>

Five cortical atlases share one surface (Fig. 2a–d). The cortex can also be coloured by lobe, by the Yeo<sup><a href="#ref-28">28</a></sup> or CAB-NP<sup><a href="#ref-29">29</a></sup> networks, by arterial territory<sup><a href="#ref-27">27</a></sup> (Fig. 2e,f), by T1-weighted signal, by cortical thickness or by sulcal depth. It can be drawn on the pial, mid-thickness or white surface.

The internal anatomy has three levels of detail, which are NextBrain’s histological labels, FreeSurfer’s aseg structures and a teaching set. All three include the brainstem and its arousal nuclei, the cerebellar lobules and the cervical cord.

Methods: [cortical atlases](https://planumatlas.com/docs/features/cortical-atlases.html) · [internal anatomy](https://planumatlas.com/docs/features/internal-anatomy.html) · [arousal nuclei](https://planumatlas.com/docs/features/arousal-nuclei.html) · [cell density by layer](https://planumatlas.com/docs/features/cortical-layers.html) · [cortical thickness](https://planumatlas.com/docs/features/cortical-thickness.html) · [sulcal depth](https://planumatlas.com/docs/features/sulcal-depth.html) · [spinal cord](https://planumatlas.com/docs/features/spinal-cord.html) · [dissection and display](https://planumatlas.com/docs/features/dissection-and-display.html)

## Sections and linked MRI

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/sections-dark.webp">
  <img src=".github/assets/readme/sections-light.webp" alt="Top row, sagittal, coronal and axial cuts through the brain, the deep structures capped in NextBrain's histological label colours inside the Destrieux cortical ribbon. Bottom row, the subject's T1-weighted MRI in the same three planes.">
</picture>

<sub><b>Fig. 3 | Cuts through the model and the subject’s scan in the same planes.</b> <b>a–c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=sagittal&pos=-12&view=right">Sagittal</a> (<i>x</i> = −12 mm, seen from the right), <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=coronal&pos=-4&view=anterior">coronal</a> (<i>y</i> = −4 mm, from the front) and <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=nextbrain&cut=axial&pos=22&view=superior">axial</a> (<i>z</i> = 22 mm, from above) cuts of CDMD <code>sub_013</code> with <b>Internal anatomy</b> set to <b>NextBrain</b>. The cut faces show the deep structures in the colours of NextBrain’s labels and the cortical ribbon in those of the Destrieux label volume. <b>d–f</b>, The T1-weighted scan in the same planes in <b>Linked MRI</b>. The coronal plane is in the radiological convention and the axial plane in the neurological convention. Positions are FreeSurfer surface RAS coordinates (right, anterior, superior). Scale bars in <b>a–c</b> are valid at the depth of the camera’s target.</sub>

The model can be cut in sagittal, coronal, axial or oblique planes (Fig. 3a–c). Cut faces are coloured from the label volumes of the chosen atlas and internal anatomy, or by arterial territory, cerebellar region or striatal network<sup><a href="#ref-30">30</a></sup>. **Linked MRI** shows the scan in three planes around a shared crosshair (Fig. 3d–f) or as a series of parallel sections.

Methods: [sections and cuts](https://planumatlas.com/docs/features/sections-and-cuts.html) · [linked MRI](https://planumatlas.com/docs/features/linked-mri.html) · [boundary certainty](https://planumatlas.com/docs/features/boundary-certainty.html) · [segmentation agreement](https://planumatlas.com/docs/features/segmentation-agreement.html)

## White matter

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/tracts-dark.webp">
  <img src=".github/assets/readme/tracts-light.webp" alt="Three views of orientation-coloured streamlines inside a translucent grey brain: the left superior longitudinal fasciculus from the side, both corticospinal tracts from the front, and the corpus callosum segments from above.">
</picture>

<sub><b>Fig. 4 | Association, projection and commissural tracts from one person’s diffusion MRI.</b> Tracts of CDMD <code>sub_013</code>. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=slf1-left,slf2-left,slf3-left">Left superior longitudinal fasciculus I–III</a>, seen from the left. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=anterior&opacity=0.16&tracts=cst-left,cst-right">Left and right corticospinal tracts</a>, from the front. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=superior&opacity=0.16&tracts=callosum-1,callosum-2,callosum-3,callosum-4,callosum-5,callosum-6,callosum-7">Seven segments of the corpus callosum</a>, from above. Streamlines are coloured by local orientation (red, left–right; green, anterior–posterior; blue, superior–inferior) inside a cortex at 16% opacity. Scale bars are valid at the depth of the camera’s target.</sub>

We reconstructed 35 bundles from the subject’s diffusion MRI, in both hemispheres where they are paired (Fig. 4). RecoBundles recognised 17 of them in a whole-brain tractogram. These are the corpus callosum and, on each side, the arcuate, uncinate, inferior fronto-occipital, inferior, middle and superior longitudinal fasciculi, the cingulum and the corticospinal tract. TractSeg segmented the other 18, which are the superior longitudinal fasciculus as SLF I–III, the corpus callosum as seven segments, the anterior thalamic radiation, and the middle and inferior cerebellar peduncles.

Methods: [tracts](https://planumatlas.com/docs/features/tracts.html)

## Functional and clinical evidence

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/evidence-dark.webp">
  <img src=".github/assets/readme/evidence-light.webp" alt="Three panels with colour keys. a, the right hemisphere with spatial attention areas in blue. b, the right hemisphere with gyri painted in four colours, above a key of five neglect findings. c, two stroke lesions in blue and pink with their overlap in green inside a dark see-through left hemisphere.">
</picture>

<sub><b>Fig. 5 | Group evidence displayed on one anatomy.</b> All panels show CDMD <code>sub_013</code>. <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=hcp-mmp&detail=learning&tab=functions&function=spatial-attention&view=right">Neurosynth consistency map for spatial attention</a>, averaged within HCP-MMP areas and seen from the right. Areas with a mean <i>z</i> of at least 3 are coloured in the bands of the key. <b>b</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&tab=deficits&deficit=neglect&view=right">Regions cited for hemispatial neglect</a>, from the right, with one colour per published finding. The fourth, in the left fusiform gyrus, is hidden in this view. A sixth finding, on basal ganglia and thalamic lesions, has no mapped region and is not shown. <b>c</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&region=destrieux:left:4&cases=M2295,M2272">Two lesions of the Aphasia Recovery Cohort</a> and their overlap inside a translucent cortex, with the left subcentral region outlined in white. WAB-AQ, Western Aphasia Battery aphasia quotient. Scale bars are valid at the depth of the camera’s target.</sub>

The evidence layers (Fig. 5 and Table 2) describe group findings, templates and spatial overlap. They are not measurements of the subject or predictions for a patient.

**Table 2 | Evidence layers and learning tools.**

| Layer | Content |
| :--- | :--- |
| [Functions](https://planumatlas.com/docs/features/functions.html) | Neurosynth<sup><a href="#ref-7">7</a></sup> consistency maps for curated functions and searchable terms |
| [Deficits](https://planumatlas.com/docs/features/deficits.html) | Published lesion findings for acquired deficits in adults |
| [Circuits](https://planumatlas.com/docs/features/circuits.html) | Guided tours of the main pathways |
| [Practice](https://planumatlas.com/docs/features/practice.html) | Rounds of questions on where structures lie and what they are called |
| [Stroke cases](https://planumatlas.com/docs/features/stroke-cases.html) | Lesions of the Aphasia Recovery Cohort<sup><a href="#ref-8">8</a></sup>, with lesion volume and Western Aphasia Battery aphasia quotient |
| [Stimulation responses](https://planumatlas.com/docs/features/stimulation-responses.html) | Response rates to intracranial stimulation, from Lyu et al.<sup><a href="#ref-9">9</a></sup> (26 people) and F-TRACT<sup><a href="#ref-24">24</a>,<a href="#ref-25">25</a></sup> (613 people) |
| [Disorder effects](https://planumatlas.com/docs/features/disorder-effects.html) | ENIGMA case–control differences in cortical thickness and subcortical volume<sup><a href="#ref-10">10</a></sup> that survive a 5% false discovery rate |
| [Visual field map](https://planumatlas.com/docs/features/visual-field-map.html) | Response of areas V1–V3 to a dot in the visual field, predicted from cortical folding by the Benson template<sup><a href="#ref-31">31</a>,<a href="#ref-32">32</a></sup>, which was fitted to the HCP 7 Tesla retinotopy data<sup><a href="#ref-33">33</a></sup>, and a population receptive field model<sup><a href="#ref-34">34</a></sup>. The 25 topographic maps of Wang et al.<sup><a href="#ref-35">35</a></sup> can also be outlined |
| [Functional networks](https://planumatlas.com/docs/features/functional-networks.html) | Yeo 7, Yeo 17<sup><a href="#ref-28">28</a></sup> and CAB-NP 12<sup><a href="#ref-29">29</a></sup> networks, with [cerebellar](https://planumatlas.com/docs/features/cerebellar-functions.html)<sup><a href="#ref-18">18</a></sup> and [striatal](https://planumatlas.com/docs/features/striatal-networks.html)<sup><a href="#ref-30">30</a></sup> counterparts, [functional divisions](https://planumatlas.com/docs/features/functional-divisions.html) and the resting-state [correlation matrix](https://planumatlas.com/docs/features/functional-connectivity.html#network-matrix) of the Yeo networks<sup><a href="#ref-26">26</a></sup> |

Where its source covers a region, Planum also gives an [atlas comparison](https://planumatlas.com/docs/features/atlas-comparison.html), [receptor densities](https://planumatlas.com/docs/features/receptor-fingerprints.html), [functional connectivity](https://planumatlas.com/docs/features/functional-connectivity.html) and [arterial territories](https://planumatlas.com/docs/features/arterial-territories.html).

## Your own data

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/overlay-dark.webp">
  <img src=".github/assets/readme/overlay-light.webp" alt="Five panels of a motor task map in red and blue on a grey brain. a, the left hemisphere with a red hand area and a blue patch below it, and a key of the two colour ramps under it. b, a sagittal cut with two red cerebellar clusters. c, a coronal cut with red in the left motor cortex and blue in the right. d, the same coronal plane on the T1-weighted MRI. e, the first rows of the cluster table, with peak values, coordinates and volumes.">
</picture>

<sub><b>Fig. 6 | A published group map opened with the Overlay tool.</b> The map is the motor task of the Human Connectome Project (HCP; ref. <a href="#ref-36">36</a>), right hand minus the average of all movements, as the group <i>z</i> map of 486 people (<a href="https://neurovault.org/images/3161/">NeuroVault image 3161</a>), displayed on CDMD <code>sub_013</code>. NeuroVault does not name its MNI template, so it was opened as <b>MNI, template not stated</b>. The threshold is |<i>z</i>| > 10 and the colour scale ends at 25. <b>a</b>, Left hemisphere, seen from the left. Red, right hand; blue, other movements. <b>b</b>, Sagittal cut at <i>x</i> = 18 mm, seen from the right, with two clusters in the right cerebellum. <b>c</b>, Coronal cut at <i>y</i> = −22 mm, seen from the front. <b>d</b>, The same plane on the T1-weighted scan in <b>Linked MRI</b>, in the radiological convention. <b>e</b>, The first rows of the cluster table, computed as in nilearn’s <code>get_clusters_table</code>, in template millimetres. Scale bars in <b>a–c</b> are valid at the depth of the camera’s target. Data: Human Connectome Project, WU-Minn Consortium.</sub>

**Coordinates and maps.** A [published coordinate](https://planumatlas.com/docs/features/published-coordinates.html) in MNI152NLin2009cAsym or SPM12 space is transformed to the subject, and the regions around it are reported. An [overlay](https://planumatlas.com/docs/features/overlays.html) displays an MNI-space NIfTI-1 map or 4D series on the surfaces, cut faces and MRI (Fig. 6). A [lesion report](https://planumatlas.com/docs/features/lesion-report.html) places a sphere of 3–30 mm radius and measures the tissue, functions, deficits and tracts within it.

**Your scan.** A T1-weighted scan (NIfTI, FreeSurfer `.mgz` or DICOM) can be opened as the subject. MindSnap, a model of [Brainchop](https://github.com/neuroneural/brainchop-core)<sup><a href="#ref-37">37</a></sup>, labels 68 Desikan-Killiany regions and 32 subcortical structures. In a browser with WebGPU, and with the user’s FreeSurfer licence, TopoFit then fits the white and pial surfaces, and the other four cortical atlases are registered to them. A finished FreeSurfer subject folder can also be opened directly. All processing takes place in the browser and nothing is uploaded. We compared the segmentation with FreeSurfer 8.2 on scans of 21 healthy adults aged 20 to 32 and 60 to 86. On request, SynthStroke<sup><a href="#ref-38">38</a></sup> suggests the outline of an old stroke, which the user must check. Lesions without an outline are labelled as normal tissue or omitted, and the results are not for diagnosis ([your scan](https://planumatlas.com/docs/features/your-scan.html)).

**Sharing.** Any view can be shared as a [link](https://planumatlas.com/docs/features/sharing-and-snapshots.html), embedded in a course page or saved as an image, and its sources can be exported as references.

## The MNI template

<picture>
  <source media="(prefers-color-scheme: dark)" srcset=".github/assets/readme/template-dark.webp">
  <img src=".github/assets/readme/template-light.webp" alt="Three lateral views of a left hemisphere at the same scale. a, the individual brain in Destrieux colours, with deep, narrow folds and a cerebellum divided into coloured lobules. b, the MNI template in the same colours, with broader, smoother folds and a cerebellum divided into smoother lobules. c, the template see-through, with the arcuate fasciculus and corticospinal tract coloured by direction.">
</picture>

<sub><b>Fig. 7 | One atlas on an individual and on the template.</b> <b>a</b>, <a href="https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left">CDMD <code>sub_013</code></a> with Destrieux parcels, seen from the left. <b>b</b>, <a href="https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&view=left">The MNI template</a> at 0.9 of its size, in the same view. <b>c</b>, <a href="https://planumatlas.com/#anatomy=mni152&lang=en&atlas=destrieux&detail=learning&tab=diffusion&view=left&opacity=0.16&tracts=af-left,cst-left">The left arcuate fasciculus and corticospinal tract of the HCP1065 population-averaged atlas</a>, displayed on the template inside a cortex at 16% opacity and coloured as in Fig. 4. All panels share one scale. Scale bars are valid at the depth of the camera’s target.</sub>

The MNI152NLin2009cAsym template can replace the subject. We reconstructed and segmented it with the procedure used for `sub_013` and scaled it to 0.9 of its size, the mean brain size of the 26 CDMD adults (Fig. 7a,b). Coordinates and maps in this space are then placed without registration. Its tracts are bundles of the HCP1065 population-averaged atlas<sup><a href="#ref-13">13</a></sup> (Fig. 7c). The template has no spinal cord. The circuits that include the cord, cortical thickness, the stroke cases and the visual field map are available on `sub_013` only.

Methods: [MNI template](https://planumatlas.com/docs/features/mni-template.html) · [tracts](https://planumatlas.com/docs/features/tracts.html#tracts-template)

## Accuracy and limitations

Table 3 gives the main measurements. The [methods page](https://planumatlas.com/docs/) of each feature gives the others and its limitations.

**Table 3 | Measured accuracy and agreement.** Values are for CDMD `sub_013` unless the template is named. Dice, Dice overlap coefficient (0, no overlap; 1, identical).

| Quantity | Measurement | Methods |
| :--- | :--- | :--- |
| Outline of a deep structure | NextBrain and FreeSurfer’s aseg agree at Dice 0.77–0.89 for the caudate, putamen, thalamus, hippocampus and amygdala | [Segmentation agreement](https://planumatlas.com/docs/features/segmentation-agreement.html) |
| Coordinate or map from an MNI template | After registration of two templates to the subject, Dice is 0.80–0.92 for deep grey matter and the lateral ventricles and 0.72–0.74 for the cortex | [Published coordinates](https://planumatlas.com/docs/features/published-coordinates.html) |
| Fine structure registered from the template | The median distance between centroids is 1.2 mm (90th percentile, 2.9 mm; 508 NextBrain structures). Structures under 100 mm³ take no value from a registered map | [Registration accuracy](https://planumatlas.com/docs/features/registration-landing.html) |
| Cortical parcel at a template coordinate | The parcel agrees with the subject’s own parcellation at 47% of points in template cortex | [Published coordinates](https://planumatlas.com/docs/features/published-coordinates.html) |
| Tracts on the template | 93.4% of the published streamline length lies in the template’s white matter | [Tracts](https://planumatlas.com/docs/features/tracts.html#tracts-template) |

The anatomy is that of one person, and it cannot show how much people differ. The evidence layers are group findings, which we assigned to the subject by area name, surface registration or volume registration, with the errors of Table 3. Streamline counts and lengths do not measure the strength of a connection. The visual field map is predicted from cortical folding, and no retinotopy was measured in the subject.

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

The validator (`brain_model.validate`) checks the published anatomy against the source volumes, surfaces and labels and writes its measurements to `validation.json`. The [Claude connector](https://planumatlas.com/docs/features/claude-connector.html), which shows brain regions in a chat, is in [`mcp-app/`](mcp-app).

## Getting started

Open **[planumatlas.com](https://planumatlas.com/)**. To run the viewer locally you need Node.js 24 (`.nvmrc`) and a browser with WebGL 2. The published assets (1 GB under `public/`) are in the repository, so no Python build is needed.

```bash
git clone --depth 1 https://github.com/JoshuaDuq/planumatlas.git
cd planumatlas/web
npm ci
npm run dev
```

Vite prints the local address, normally `http://127.0.0.1:5173/`.

<details>
<summary><strong>Rebuild, validate and test</strong></summary>

The pipeline uses [uv](https://docs.astral.sh/uv/) and Python 3.12 or 3.13. The build and the validator read only files in this repository. The scripts that prepare those files download their sources to `data/cache/`, as the [methods pages](https://planumatlas.com/docs/) describe.

```bash
uv sync --locked
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest
npm test --prefix web
```

The methods pages are built with Python 3.13, and warnings are treated as errors.

```bash
uv sync --locked --group docs
uv run sphinx-build -W -b html docs docs/_build/html
```

</details>

<details>
<summary><strong>Use the rendering engine</strong></summary>

`createEngine`, exported from [`web/src/lib/engine/index.ts`](web/src/lib/engine/index.ts), loads an anatomy into a Three.js scene without the viewer’s interface. The types `Engine`, `EngineModel` and `EngineSections` in [`web/src/lib/engine/api.ts`](web/src/lib/engine/api.ts) define its interface.

</details>

## Citation

If you use Planum, please cite it together with the sources of the views you use. The [references](https://planumatlas.com/docs/reference/references.html) list each source and the acknowledgement it requires.

Each release is archived on Zenodo. [10.5281/zenodo.25666790](https://doi.org/10.5281/zenodo.25666790) is version 0.2.0, and [10.5281/zenodo.24428325](https://doi.org/10.5281/zenodo.24428325) always resolves to the latest release. Planum is registered in the SciCrunch Registry as [RRID:SCR_029332](https://scicrunch.org/resolver/RRID:SCR_029332).

```bibtex
@software{planum,
  author  = {Duquette, Joshua},
  title   = {Planum},
  version = {0.2.0},
  year    = {2026},
  doi     = {10.5281/zenodo.25666790},
  url     = {https://planumatlas.com},
  note    = {RRID:SCR_029332},
  license = {AGPL-3.0-or-later}
}
```

## Licence and data terms

**Code availability.** The viewer, the compiler and the methods pages are in this repository under the [GNU AGPL 3.0 or later](LICENSE). Anyone who runs a modified version for others, including as a website, must offer them its source. The scope of the licence is set out in [NOTICE](NOTICE).

**Data availability.** The published models and tracts are in this repository under `public/`. Neuroimaging data and derived assets under `data/`, `public/models/` and `public/diffusion/` keep the terms of their origin (Table 4). Licence texts are in [`public/models/licenses/`](public/models/licenses) or linked from the [references](https://planumatlas.com/docs/reference/references.html).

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
| CC BY 4.0 | Lyu et al. stimulation responses, Domhof et al. functional connectivity, TractSeg weights, Wang et al. visual areas, LanA language atlas<sup><a href="#ref-39">39</a></sup> |
| ODbL 1.0 | Neurosynth |
| AGPL-3.0 | Benson visual-field template (neuropythy) |
| MNI template licence | MNI152NLin2009cAsym |
| GPL-2.0-or-later | SPM12 tissue probability maps (built from IXI, CC BY-SA 3.0) |
| MIT | Schaefer parcellation, PAM50, Brainchop MindSnap weights, SynthStroke weights |
| BSD-2-Clause | Aphasia Recovery Cohort normalised lesions |
| BSD-3-Clause | ENIGMA disorder effects (ENIGMA Toolbox) |

Some terms are non-commercial or require attribution. Consult the [references, licences and acknowledgements](https://planumatlas.com/docs/reference/references.html) before reusing any data.

The map in Fig. 6 is not distributed with Planum. Data were provided by the Human Connectome Project, WU-Minn Consortium (Principal Investigators: David Van Essen and Kamil Ugurbil; 1U54MH091657) funded by the 16 NIH Institutes and Centers that support the NIH Blueprint for Neuroscience Research; and by the McDonnell Center for Systems Neuroscience at Washington University.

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
38. <a id="ref-38"></a>Chalcroft, L., Pappas, I., Price, C. J. & Ashburner, J. Synthetic data for robust stroke segmentation. *Mach. Learn. Biomed. Imaging* **2025**, 317–346 (2025). [doi:10.59275/j.melba.2025-f3g6](https://doi.org/10.59275/j.melba.2025-f3g6)
39. <a id="ref-39"></a>Lipkin, B. et al. Probabilistic atlas for the language network based on precision fMRI data from >800 individuals. *Sci. Data* **9**, 529 (2022). [doi:10.1038/s41597-022-01645-3](https://doi.org/10.1038/s41597-022-01645-3)

The [references page](https://planumatlas.com/docs/reference/references.html) of the methods site gives the complete bibliography, with the version, licence and acknowledgement of each source.
