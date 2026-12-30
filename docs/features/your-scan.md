---
tocdepth: 3
---

# Your scan

Planum opens a user's own T1-weighted (T1) magnetic resonance imaging (MRI) scan, or a finished FreeSurfer or FastSurfer subject folder, in the browser as the subject of the atlas (Fig. 1). No file is uploaded. A T1 scan is segmented by MindSnap, fitted with surfaces by TopoFit and registered to `fsaverage` with FreeSurfer's tools, whereas a subject folder is read as reconstructed. Against FreeSurfer 8.2 in 21 healthy adults (20–32 and 60–86 years, 3 T), this T1 method reached a median Dice overlap coefficient (Dice) of 0.858 across 32 structures (0.779–0.872 per scan). Agreement fell with age, and the accumbens and hippocampus were smaller than FreeSurfer's in every scan. On request, SynthStroke suggests the outline of a chronic stroke, which the user must check. A lesion without an outline is labelled as normal tissue or left unlabelled, without a warning. The results are research estimates and must not be used for diagnosis.

```{figure} figures/your-scan-1-light.webp
:alt: Four panels. a, three planes of a head MRI, sagittal, coronal and axial, with the structures of the brain tinted in colour and the cortex outlined by two thin lines. b, the brain from the left, its cortex in the large coloured regions of the Desikan-Killiany atlas. c, a coronal cut seen from the front, the cortex coloured by region around the white matter, with the ventricles, thalamus, hippocampus, brainstem and cerebellum on the cut face. d, the Statistics sheet with the file's name and grid, the time of each stage, the white and pial surface area of each hemisphere and the first volumes of the subcortical structures.
:name: fig-your-scan-1

**A T1 scan segmented, fitted with surfaces and opened as the subject.** The scan is the published T1 of `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD). **a**, Three planes through the middle of the labelled brain, with MindSnap's labels in FreeSurfer's colours and TopoFit's white and pial surfaces as lines. The coronal and axial planes are radiological, and the sagittal plane is seen from the left. **b**, Desikan-Killiany regions of the left hemisphere on the pial surface. **c**, Coronal cut at y = −10 mm surface RAS (right, anterior, superior), seen from the front, with MindSnap's 1 mm labels on the cut face. **d**, **Subject** › **Statistics…** for the same scan. The processing times are those of the laptop used, and the surface areas are compared with FreeSurfer's in the [validation tables](#agreement-with-freesurfer-on-cdmd-sub_013). Scale bars apply at the depth of the camera's target.
```

## Data

### Supported inputs

**Subject** › **Open your scan…** accepts three kinds of input (Table 1). The models, tools and reference data are listed in Table 2.

**Table 1 | Supported inputs.**

| Input | Accepted files | Requirements | Values reported |
| :--- | :--- | :--- | :--- |
| T1 scan | One 3D volume of the whole head in NIfTI-1 (`.nii`, `.nii.gz`) or FreeSurfer MGH (`.mgz`, `.mgh`) format, or a DICOM series | WebGL 2 or WebGPU for the labels; WebGPU for cerebellar lobules and for the suggested outline of a stroke; WebGPU and a FreeSurfer licence for surfaces, thickness and registered atlases | Estimates, displayed in **Statistics…** and excluded from CSV export |
| Subject folder | Output of FreeSurfer `recon-all` or FastSurfer ([Henschel et al., 2020](../reference/references.md#reference-datasets-and-tools)), alone or in a `SUBJECTS_DIR` | None | Measurements of the reconstruction, with CSV export for one subject or a batch |
| Planum archive | A ZIP file saved from **Statistics…**, or its unpacked folder | None | Those of the scan it was saved from |

TopoFit and the registration tools are FreeSurfer software, so each user needs a free [FreeSurfer licence](https://surfer.nmr.mgh.harvard.edu/registration.html) (`license.txt`). Without the licence or WebGPU, the cortex is drawn from the segmentation labels with Desikan-Killiany regions only, and no surface area or thickness is measured.

**Volumes.** Planum cannot verify that a file is a T1 scan of the whole head, so contrast, coverage and orientation, including left and right, should be checked before opening it. Any voxel size is accepted, as is any orientation given in the header. The NIfTI sform is used when set and the qform otherwise, as in NiBabel. DICOM series are converted with dcm2niix. We reject:

- 4D series, and volumes of more than $2^{25}$ voxels (such as whole-head scans at 0.5 mm);
- NIfTI-2 files, `.hdr`/`.img` pairs and deflated DICOM files;
- files whose header marks a statistical or label map;
- headers without an orientation, with stated units other than millimetres (unstated units are read as millimetres), or whose qform and sform differ by more than 0.1 mm at any corner.

**Lesion masks.** A mask of a lesion can be added to a T1 scan as a NIfTI-1 or MGH file in the space of the scan. Subject folders and archives do not take one. No WebGPU is needed to read it.

**Subject folders.** A folder must contain `mri/aparc+aseg.mgz` and `mri/orig.mgz`, and for each hemisphere `surf/?h.{white,pial,sphere.reg,thickness,sulc}` and `label/?h.aparc.annot`. The volumes must lie on FreeSurfer's conformed grid (256³ voxels of 1 mm), which excludes `-hires` reconstructions. FastSurfer output made with `--seg_only` has no surfaces and is rejected. Other files are used when present: the Destrieux annotations, `mri/aseg.mgz` and `mri/norm.mgz` (volumes corrected for partial volume), `mri/transforms/talairach.xfm` (intracranial volume), the files of the quality measures, CerebNet lobules and the SynthMorph warp. A [TractSeg or NextBrain folder](#tractseg-and-nextbrain-folders) of the same subject can be added to an open scan.

**Table 2 | Models, tools and reference data.** References are in the [bibliography](../reference/references.md#reference-datasets-and-tools).

| Component | Version | Used for | Licence |
| :--- | :--- | :--- | :--- |
| MindSnap (Plis et al., 2024; Masoud et al., 2023) | Brainchop 1.1.7 | Cortical and subcortical labels | MIT |
| SynthStroke (Chalcroft et al., 2025) | SPM toolbox, commit `a25beb4`, converted to ONNX | Suggested outline of a chronic stroke | MIT |
| TopoFit (Hoopes et al., 2022) | FreeSurfer 8.2, converted to ONNX | White and pial surfaces | FreeSurfer Software License |
| `mris_remesh`, `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere`, `mris_register` | FreeSurfer 8.2.0, compiled to WebAssembly | Registration to `fsaverage`, sulcal depth | FreeSurfer Software License |
| CerebNet (Faber et al., 2022) | FastSurfer 2.6.0, checkpoints 1.0.0 ([doi:10.5281/zenodo.10390742](https://doi.org/10.5281/zenodo.10390742)) | Cerebellar lobules | CC BY 4.0 |
| dcm2niix (Li et al., 2016) | 1.4.20261029 (WebAssembly package) | DICOM conversion | BSD-2-Clause |
| `fsaverage` | FreeSurfer | Destrieux, HCP-MMP1.0 (Human Connectome Project multimodal parcellation), Julich-Brain, Schaefer and Desikan-Killiany labels | [By atlas](../reference/references.md#licences) |

### Privacy and storage

All processing takes place in the browser. Planum downloads models and tools to the browser but uploads no scan, folder or licence, and shared links do not contain the scan. Reloading the page discards the scan unless **Keep in this browser** is chosen. That option stores the processed anatomy on the device, including the MRI resampled to 1 mm and the name of the scan. Anyone using the same browser can open it. One scan can be kept at a time, and the browser may delete it. The FreeSurfer licence is also stored in the browser until it is removed.

**Download labels and surfaces (ZIP)** saves the processed scan. The archive contains the MRI, the name of the input file, and the names of the browser and graphics adapter. For a subject folder we remove the command lines, user names, host names and file paths that FreeSurfer writes into its files. Two items remain: the subject's name, in the text and label files and in each CSV row, and the path of the colour table that FreeSurfer read, in each annotation. Files should be checked for identifying information before they are shared.

## Method

### Segmentation

Brainchop resamples the scan to FreeSurfer's conformed grid, on which MindSnap labels 68 Desikan-Killiany cortical regions and 35 other classes. We draw 32 of these as structures and omit cerebral white matter and cerebrospinal fluid (CSF). A field of view larger than 256 mm is cropped around its centre. A result is rejected unless it contains cerebral white matter and cortex in both hemispheres and at least half of the 103 classes.

For display and surface fitting, we resample the original volume to the same grid by trilinear interpolation and scale it linearly so that the median of cerebral white matter is 144 on a 0–255 scale. If the intensities are offset from zero, the 1st percentile of the volume is subtracted first. No bias-field correction is applied.

Structures are meshed as in the published anatomies ([internal anatomy](internal-anatomy.md#method)). Structure volumes of a T1 scan are counts of 1 mm³ voxels, without partial-volume correction.

### Stroke lesions

**Outline.** If the user selects the option for an old stroke, SynthStroke ([Chalcroft et al., 2025](../reference/references.md#reference-datasets-and-tools)) runs in the browser after MindSnap. Otherwise, no lesion is searched for. We use the histogram equalisation and the probability threshold (0.167) of the authors' SPM toolbox, on a box of 192³ voxels centred on the labelled brain. Of the connected pieces above the threshold, we keep those that lie at least half inside the labelled brain, closed by 6 mm to include unlabelled cavities. Nothing is suggested if they total less than 0.5 cm³.

**Review.** The suggested outline is displayed on three movable planes. The user accepts it, replaces it with a mask file or ignores it. A suggestion must be checked against the scan, and no suggestion does not mean that there is no lesion. A mask file can also be used when WebGPU is unavailable or the model fails.

**Filling.** Before the surfaces are fitted, each voxel of the lesion takes the intensity of its mirror position in the other hemisphere. The mirror plane is fitted to the centroids of MindSnap's paired left and right structures, and the scan outside the lesion is not changed. We do not fill a lesion if more than 10% of its mirror image lies in the lesion itself. MindSnap then labels the filled scan again, and TopoFit fits its surfaces to it. The MRI displayed remains the original.

**Measurements.** The lesion is a structure with its own volume (`Left-Lesion` or `Right-Lesion`, FreeSurfer codes 25 and 57). Cortex inside it belongs to no region, nor do pieces of cortex that it cuts off, if they are smaller than 1% of the hemisphere. No thickness is given within 10 mm of the lesion, and `CortexVol` and `TotalGrayVol` are not reported. The areas of the [language network](language-network.md) and the [body map](body-map.md) exclude the cortex of the lesion, and the left hemisphere's share of the language network is not given. A NextBrain level has no structure inside the lesion, and its folder is compared with the scan outside the lesion.

### Cortical surfaces and thickness

TopoFit aligns a template to the conformed scan and deforms it to the white and pial surfaces of each hemisphere (245,762 vertices each). The converted models reproduced the native implementation to within 0.0003 mm on CDMD `sub_013`. Each vertex takes the first cortical label found between the two surfaces, at depths of 0.5, 0.25, 0.75, 0 and 1. Vertices without a label form the medial wall.

Thickness follows FreeSurfer's rule (Fischl & Dale, 2000; [doi:10.1073/pnas.200033797](https://doi.org/10.1073/pnas.200033797)). It is the mean of the distance from the white vertex to the nearest pial vertex and the distance back, each capped at 5 mm. Vertices without a label have no thickness, and a region receives a mean only if at least half of its vertices are measured.

### Registration to fsaverage

We register each hemisphere to FreeSurfer's folding atlas with the commands of `recon-all`, with two changes. The white surface is first remeshed to a target edge length of 0.9 mm (about 95,000 vertices), and `mris_register` runs with `-nsurfaces 2 -tol 2`. These options halve the running time and lower atlas agreement by 0.2–1.0 percentage points. Each vertex then takes the labels of the nearest `fsaverage` vertex in all five cortical atlases. For Desikan-Killiany, these labels replace the regions of MindSnap on the surface.

**Statistics…** flags a registration if the registered sphere contains a fold, or if the distance error left by `mris_sphere` is more than 0.5 percentage points above the highest value of two test scans (20.07% on the left, 19.99% on the right).

(sulcal-depth)=
Sulcal depth is measured on a second mesh with a target edge length of 0.75 mm, because depth on the registration mesh was 7–9% too large against FreeSurfer. The pial surface is shaded by [cortical openness](dissection-and-display.md#cortical-openness), as in the published anatomies.

(cerebnet-lobules-from-the-subject-folder)=
(cerebnet-lobules-run-in-the-browser)=
### Cerebellar lobules

CerebNet labels 25 lobules and the cerebellar white matter of each side. Its axial, coronal and sagittal networks run on a 128³ block centred on the cerebellum found by MindSnap, and we combine their outputs with weights of 0.4, 0.4 and 0.2. No lobules are given if the cerebellum lies within 5 mm of the edge of the scan. For a FastSurfer folder that contains `mri/cerebellum.CerebNet.nii.gz`, we display that segmentation instead.

### Subject folders

Labels, surfaces, thickness, sulcal depth and the Desikan-Killiany and Destrieux annotations are read from the folder, and no model is run. HCP-MMP, Julich-Brain and Schaefer are taken from the nearest `fsaverage` vertex on `?h.sphere.reg`. The surface area given for a hemisphere includes the medial wall, whereas that of `aparc.stats` does not.

FastSurfer output made without `--fsaparc` differs in two ways. It lacks a Destrieux annotation, so Destrieux is also taken from `fsaverage`. Its Desikan-Killiany annotation is mapped from Desikan-Killiany-Tourville (DKT) labels and lacks the banks of the superior temporal sulcus, the frontal pole and the temporal pole. **Statistics…** flags this mapping, which should be checked before folders are pooled.

A `SUBJECTS_DIR` is measured into one CSV file. Subjects that fail or are cancelled are listed without values. T1 scans cannot be measured in a batch.

### Volumes

Global volumes follow the definitions of FreeSurfer 8.2 (`mri_brainvol_stats`). In this version `BrainSegVol` includes CSF outside the ventricles, which accounts for 281 of 1,187 cm³ in CDMD `sub_013`. `BrainSegVolNotVent` excludes the ventricles and CSF.

A folder made with FreeSurfer 8 or later receives every global volume, the regional `GrayVol`, and structure volumes corrected for partial volume as in `mri_segstats --pv`. For FastSurfer folders these differ from the values of FastSurfer's own `segstats.py` by a median of 0.6–0.9% (at most 9.0%, in an inferior lateral ventricle). Folders made with [earlier versions](#earlier-freesurfer-versions) receive fewer measures.

For a T1 scan we report only the global volumes that lay within 5% of FreeSurfer's on each of three test scans (Table 7): `BrainSegVolNotVent`, `CerebralWhiteMatterVol` and, with fitted surfaces, `CortexVol` and `TotalGrayVol`. No intracranial volume is estimated.

### Curvature

For a folder made with FreeSurfer 8 or later, we compute the six surface columns of `aparc.stats` (`NumVert`, `SurfArea`, `MeanCurv`, `GausCurv`, `FoldInd` and `CurvInd`) as FreeSurfer 8.2 does. A T1 scan receives `SurfArea` only. On TopoFit's mesh, which is about twice as dense as FreeSurfer's, each of the other columns exceeded our limit of 10% in at least one of three test scans (Table 7).

### Quality measures

A subject folder receives five measures, defined as in FreeSurfer 8.2 and given without a grade: grey–white contrast (`pctsurfcon`), the grey/white and grey/CSF contrast-to-noise ratios (CNR; `mri_cnr`), the signal-to-noise ratio (SNR) of white matter (`wm-anat-snr`), the Euler number and the number of topological defects. A T1 scan receives grey–white contrast only, $100(W - G)/((W + G)/2)$, where $W$ is sampled 1 mm inside the white surface and $G$ at 30% of the thickness outside it. The grey/CSF CNR and the SNR failed our criterion of 20%, and the grey/white CNR is omitted with them. TopoFit's surfaces have a fixed topology without defects.

### Group data

A registered scan or a subject folder receives the group data that the published anatomies define by atlas region: [functions](functions.md), [disorder effects](disorder-effects.md), [functional networks](functional-networks.md) and [divisions](functional-divisions.md), [receptor fingerprints](receptor-fingerprints.md), [stimulation responses](stimulation-responses.md), [functional connectivity](functional-connectivity.md) and [cell density by layer](cortical-layers.md). Before registration, only the rows of subcortical structures and Desikan-Killiany regions are available. Three `fsaverage` maps are also projected to the nearest vertex: the Yeo 17 networks, the [language network](language-network.md) (LanA; [Lipkin et al., 2022](../reference/references.md#group-data-and-templates)) and the [body map](body-map.md).

(maps-and-coordinates-on-a-scan)=
### Coordinates and overlays

On a scan with surfaces, **Overlay** and **Coordinate** use the scan's own scanner coordinates ([overlays](overlays.md)). We run no registration, so a map must already be aligned to the scan.

(mni152nlin2009casym-on-a-subject-folder)=
A FreeSurfer 8.2 folder can also contain a warp to MNI152NLin2009cAsym computed with SynthMorph ([Hoffmann et al., 2024](../reference/references.md#reference-datasets-and-tools); `mri/transforms/synthmorph.1.0mm.1.0mm/warp.to.mni152.1.0mm.1.0mm.nii.gz`). We resample it to a 1.5 mm displacement field in the format of the [published coordinates](published-coordinates.md), through which coordinates and maps in that template can be placed. The field is rejected if any cell folds or if fewer than 98% of its lateralised nodes map to the correct hemisphere. T1 scans and other folders have no template space.

### TractSeg and NextBrain folders

**TractSeg.** The output of TractSeg ([Wasserthal et al., 2018](../reference/references.md#reference-datasets-and-tools)) on the same subject's diffusion scan adds up to 31 bundles. TractSeg writes them in the frame of its template, so we place them with a rigid fit that minimises the mean distance from the bundle masks to the scan's white matter, capped at 10 mm. A fit is rejected if moving any one parameter by 2° or 2 mm raises this cost by less than 0.02 mm, because the masks then do not determine a position. No fractional anisotropy (FA) or [tract profile](tracts.md) is computed.

**NextBrain.** The output of FreeSurfer 8.2's `mri_histo_atlas_segment_fireants` ([Casamitjana et al., 2025; Puonti et al., 2026](../reference/references.md#cortical-and-subcortical-atlases)) on both hemispheres of the same T1 adds a NextBrain level of [internal anatomy](internal-anatomy.md). It is built by the published rules, with two main differences. The fornix takes its shape from the folder's SuperSynth labels where they agree with NextBrain's. Other thin structures that the segmentation left in pieces are drawn in pieces, because the folder does not contain the registration needed to replace them. A folder is accepted if the median Dice of 12 deep structures between it and the open scan reaches 0.75. NextBrain positions are estimates from an atlas of five donors, and no NextBrain volume is reported.

### Exported files

The archive is arranged as a FreeSurfer subject folder and contains the conformed MRI, the labels, the surfaces, thickness, sulcal depth and annotations. `provenance.json` records the software versions, the SHA-256 checksums of the model weights, the processing times and the cautions. If a lesion was outlined, the labels include it, and the MRI is the original, unfilled scan. The archive of a T1 scan contains no table of measurements. Tracts placed from a TractSeg folder are included, but a NextBrain level is not.

## Display

An open scan replaces the published anatomy as the subject, with the same atlases, [cuts](sections-and-cuts.md), [linked MRI](linked-mri.md), **Cortical thickness** and **Sulcal depth**. The spinal cord, arousal nuclei, teaching set of internal anatomy and visual field map are not available on a scan. **Tracts** displays the bundles of CDMD `sub_013` as a reference until a TractSeg folder is added. Findings listed under deficits and circuits come from other people and do not describe the person scanned.

**Statistics…** lists the measurements, their source and the processing steps. It begins with any cautions that apply. The main ones are that:

- the median intensity of white matter is less than 1.15 times that of the cortex;
- a voxel side exceeds 1.5 mm;
- the labels reach the edge of the scan;
- a lesion was outlined;
- more than 15% of a hemisphere's pial surface has no cortical label;
- the folder was made with a FreeSurfer version before 8, or does not state its version;
- the Desikan-Killiany annotation was mapped from DKT labels.

## Validation

The reference is FreeSurfer 8.2 `recon-all` on the same scan, and FastSurfer 2.6 provides a comparison. FreeSurfer is itself an automated method, so these figures measure agreement between methods. Against manual labels, Brainchop's authors [report](https://github.com/neuroneural/brainchop-core) a mean Dice for MindSnap of 0.826 on 11 structures of Mindboggle-101 and 0.790 across six cohorts. We have not reproduced these results.

**Table 3 | Test scans.** References are in the [bibliography](../reference/references.md#reference-datasets-and-tools).

| Scans | Source | Role |
| :--- | :--- | :--- |
| 21 healthy adults, 20–32 and 60–86 years (12 women, 8 men, 1 not recorded) | OpenNeuro `ds003592` (7 GE, 7 Siemens; defaced; Spreng et al., 2022) and `ds004856` (7 Philips; Park et al., 2025); 3 T, 1 mm, CC0 | Main evaluation of the T1 method |
| CDMD `sub_013` | Tian et al., 2022 | Informed the surface model and registration settings |
| AOMIC-PIOP1 `sub-0022` and FreeSurfer's `bert` | Snoek et al., 2021; FreeSurfer | Held out at first, then used to choose the 0.9 mm edge length |
| `ds000117` `sub-01` | Wakeman & Henson, 2015; 3 T, CC0 | Chosen before download; informed no setting |
| Two patients with a tumour | `ds001226` (Aerts et al., 2018); 3 T, CC0 | Behaviour on a lesion without an outline |
| 12 patients with a chronic stroke | `ds004884` ([Gibson et al., 2024](../reference/references.md#group-data-and-templates)); CC0 | Outline and filling |
| One patient with an acute stroke | `ds004889` (Absher et al., 2024); CC0 | Outline |
| Six other patients with a tumour | `ds001226`; CC0 | Outline |
| Six patients with focal cortical dysplasia | `ds004199` (Schuch et al., 2023); CC0 | Outline |

(agreement-with-freesurfer-on-21-public-scans)=
### Healthy adults aged 20–32 and 60–86

For each of the three scanners, we took the lowest participant numbers in four age bands: two scans at 18–39 years, two at 60–69, two at 70–79 and one at 80 or over. No image was opened beforehand. MindSnap, TopoFit in its native form and the registration tools ran once on each scan from the command line, and nothing was retuned. In two other scans, the browser and the command line gave the same MindSnap label at 98.9% of labelled voxels.

We set four criteria before any scan was downloaded:

1. Each surface lies within a mean symmetric distance of 0.5 mm of FreeSurfer's.
2. For each cortical atlas, vertex agreement and median Dice reach 0.9 of FastSurfer's, and the median Dice of HCP-MMP reaches 0.70.
3. The median Dice of the 32 structures reaches 0.9 of FastSurfer's.
4. The absolute median volume difference of the structures exceeds FastSurfer's by at most 10 percentage points.

All 21 scans met the four criteria. Median Dice across the 32 structures was 0.858 (0.779–0.872 per scan), against 0.874 (0.818–0.893) for FastSurfer. FastSurfer agrees poorly with FreeSurfer 8.2 in the five segments of the corpus callosum, and without them the medians are 0.860 and 0.888. The median volume difference was −6.7% (−9.0% to −2.5%), against −6.8% (−11.0% to +0.1%). The median distance to FreeSurfer's surface was 0.17–0.19 mm on the four surfaces (FastSurfer, 0.12 mm), and the largest was 0.33 mm. Agreement on the structures fell with age (Spearman ρ = −0.87; Table 4).

**Table 4 | Agreement by age.** Medians over scans, T1 method / FastSurfer.

| Age (scans) | Dice, 32 structures | Dice, HCP-MMP areas |
| :--- | ---: | ---: |
| 20–32 (6) | 0.864 / 0.882 | 0.89 / 0.94 |
| 60–68 (6) | 0.858 / 0.880 | 0.88 / 0.93 |
| 70–77 (6) | 0.837 / 0.871 | 0.88 / 0.93 |
| 80–86 (3) | 0.801 / 0.849 | 0.87 / 0.93 |

The median Dice of the cortical atlases was 0.921 for Desikan-Killiany (FastSurfer, 0.931), 0.821 for Destrieux (0.829), 0.882 for HCP-MMP (0.931), 0.860 for Julich-Brain (0.921) and 0.894 for Schaefer (0.939).

These medians conceal larger errors in single structures (Table 5). The accumbens was a median 26% smaller than FreeSurfer's on the left and 29% on the right, and the hippocampus 11% and 10%. In four of the nine adults aged 70 or over, the left caudate was 29–51% smaller (Dice, 0.52–0.74), and in two of these four the right caudate was 26% and 37% smaller.

Left–right differences are shifted against FreeSurfer's. In 20 of 21 scans, the thalamus, the putamen and the caudate were each smaller on the left, relative to the right, than FreeSurfer's. The shifts exceed the median size of the asymmetry that FreeSurfer measures in these structures, so asymmetry should not be read from the volumes of a T1 scan.

**Table 5 | Subcortical structures in 21 scans.** Dice is given as T1 method / FastSurfer. Volume differences are relative to FreeSurfer, with the range over scans. The shift is the median change in asymmetry (left minus right, as a percentage of their mean) against FreeSurfer, in percentage points, with the number of scans shifted in that direction.

| Structure | Dice, left | Dice, right | Volume, left (%) | Volume, right (%) | Asymmetry shift |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Lateral ventricle | 0.91 / 0.92 | 0.90 / 0.91 | −10.8 (−32 to −3) | −13.7 (−27 to −5) | +2.5 (15) |
| Inferior lateral ventricle | 0.67 / 0.68 | 0.65 / 0.73 | −2.1 (−46 to +37) | +8.1 (−29 to +63) | +3.8 (13) |
| Cerebellar white matter | 0.81 / 0.88 | 0.81 / 0.88 | +5.3 (−8 to +32) | +9.2 (−11 to +35) | −1.7 (13) |
| Cerebellar cortex | 0.89 / 0.91 | 0.88 / 0.91 | −7.2 (−14 to −1) | −7.6 (−14 to −1) | +0.8 (13) |
| Thalamus | 0.90 / 0.92 | 0.91 / 0.92 | −7.0 (−14 to +8) | +3.8 (−10 to +30) | −11.5 (20) |
| Caudate | 0.87 / 0.91 | 0.87 / 0.91 | −11.1 (−51 to +1) | −4.5 (−37 to +9) | −7.4 (20) |
| Putamen | 0.88 / 0.88 | 0.89 / 0.90 | −14.3 (−21 to −5) | −6.9 (−16 to +10) | −10.7 (20) |
| Pallidum | 0.81 / 0.77 | 0.83 / 0.78 | −0.2 (−15 to +43) | −5.5 (−20 to +11) | +6.7 (18) |
| Hippocampus | 0.88 / 0.90 | 0.86 / 0.90 | −10.6 (−16 to −2) | −10.1 (−16 to −2) | −0.6 (13) |
| Amygdala | 0.86 / 0.84 | 0.85 / 0.83 | −2.7 (−11 to +24) | −6.8 (−23 to +23) | +5.0 (18) |
| Accumbens area | 0.62 / 0.73 | 0.64 / 0.78 | −26.5 (−49 to −5) | −29.3 (−60 to −16) | +7.7 (13) |
| Ventral diencephalon | 0.84 / 0.88 | 0.84 / 0.89 | +2.6 (−4 to +25) | +7.2 (0 to +24) | −5.3 (19) |

Among midline structures, median Dice was 0.94 for the brainstem, 0.86 for the third ventricle, 0.83 for the fourth ventricle and 0.68–0.81 for the five segments of the corpus callosum.

(agreement-with-freesurfer-on-cdmd-sub_013)=
### Scans opened in the browser

Results on three scans processed entirely in the browser were similar (Table 6). TopoFit's pial area was 3–5% smaller than FreeSurfer's in each hemisphere. Single regions differed more, from −41% (right temporal pole) to +73% (right rostral anterior cingulate) on CDMD `sub_013`.

**Table 6 | Three scans processed in the browser.** Dice and volumes compare MindSnap with FreeSurfer 8.2, and areas compare TopoFit with FreeSurfer 8.2. Regions are those of MindSnap, before registration.

| Measure | CDMD `sub_013` | AOMIC `sub-0022` | `bert` |
| :--- | ---: | ---: | ---: |
| Dice, 32 structures, median (range) | 0.861 (0.635–0.943) | 0.843 (0.549–0.936) | 0.867 (0.574–0.948) |
| Dice, 68 Desikan-Killiany regions, median (range) | 0.802 (0.648–0.906) | 0.794 (0.618–0.855) | 0.796 (0.643–0.903) |
| Median volume difference, 32 structures | −8.8% | −9.4% | −6.3% |
| Pial area, left / right | −3.0% / −3.1% | −4.7% / −5.0% | −3.0% / −2.8% |
| Pial area, 68 regions, median absolute difference | 8.5% | 8.4% | 9.7% |

(a-scan-that-chose-no-part-of-the-route)=
On `ds000117` `sub-01`, which informed no setting, all five atlases exceeded 90% of FastSurfer's agreement with FreeSurfer. Their median Dice was 0.823–0.924 (FastSurfer, 0.821–0.949), and the mean distance between surfaces was 0.16–0.18 mm (FastSurfer, 0.11–0.13 mm). On the [MNI template](mni-template.md) opened as a scan, the median Dice of the structures was 0.873, and the pial areas were 1.3% and 2.0% smaller than FreeSurfer's.

Reading, segmentation, surface fitting and display took 11.0–11.7 s on an Apple M5 and 53–64 s on a laptop with an integrated AMD graphics processor. Registration added 4–5 min on the M5.

### Thickness, volumes and curvature of T1 scans

We compared fitted scans of AOMIC `sub-0022`, `bert` and `ds000117` `sub-01` with FreeSurfer 8.2. Regional mean thickness correlated with FreeSurfer's at r = 0.880–0.974 across the five atlases (FastSurfer, 0.877–0.986), with a median absolute difference of 0.052–0.088 mm (FastSurfer, 0.030–0.073 mm). The largest difference in one region was 1.62 mm, in the subcallosal gyrus. Sulcal depth correlated at r = 0.988–0.991 across six hemispheres, with a median difference of 0.39–0.47 mm.

**Table 7 | Morphometry of T1 scans against FreeSurfer 8.2 (%).** Global rows give the signed difference, with a limit of 5%. Regional rows give the median absolute difference over MindSnap's 68 Desikan-Killiany regions, with a limit of 10%. Measures over the limit in any scan are not reported.

| Measure | AOMIC | `bert` | `ds000117` | Reported |
| :--- | ---: | ---: | ---: | :--- |
| Global `BrainSegVolNotVent` | −1.5 | +0.9 | −1.6 | Yes |
| Global `CortexVol` | −3.1 | −2.9 | −1.3 | Yes |
| Global `CerebralWhiteMatterVol` | +0.3 | +1.7 | −0.9 | Yes |
| Global `TotalGrayVol` | −4.4 | −4.0 | −4.8 | Yes |
| Global `SubCortGrayVol` | −4.4 | −6.6 | −11.2 | No |
| Global `BrainSegVol` | −23.0 | −19.8 | −22.6 | No |
| Global `SupraTentorialVol` | −25.1 | −21.5 | −24.2 | No |
| Regional `SurfArea` | 8.3 | 9.6 | 8.4 | Yes |
| Regional `GrayVol` | 7.1 | 10.2 | 6.8 | No |
| Regional `NumVert` | 83.0 | 80.8 | 77.5 | No |
| Regional `MeanCurv` | 45.7 | 45.4 | 45.2 | No |
| Regional `GausCurv` | 48.5 | 50.4 | 53.7 | No |
| Regional `FoldInd` | 16.7 | 14.8 | 14.3 | No |
| Regional `CurvInd` | 9.0 | 12.8 | 15.4 | No |

Hemispheric grey–white contrast was 0.7–1.5 points above FreeSurfer's, and regional contrast correlated at r = 0.939–0.963. The grey/white CNR differed by +11% to +18%, the grey/CSF CNR by +13% to +31% and the SNR by +17%, +28% and −30% in the three scans.

In the same three scans, the lobules of the browser's CerebNet agreed with FastSurfer 2.6's at a median Dice of 0.970–0.975 (lowest lobule, 0.935–0.948).

### Resolution and position

On copies of CDMD `sub_013`, the position of the voxel grid mattered almost as much as the resolution. Shifting the grid by half a voxel lowered the median Dice of the structures from 0.861 to 0.823. Resampling to 2 mm voxels gave 0.815, 5 mm slices gave 0.812 and a skull-stripped copy gave 0.856. The deficit in pial area (left / right) grew from 3.1% / 3.2% to 6.5% / 6.7% with the shifted grid, 11.1% / 11.1% at 2 mm and 9.5% / 10.7% with 5 mm slices. Tilting the header by 20° changed structure volumes by a median of 2.26–3.75%, and one pallidum by 24.4%.

### Contrast

The ratio of white-matter to cortical intensity is used to flag files without T1 contrast. We set the limit of 1.15 before measuring any file. In 28 test files, the 16 with T1 contrast had ratios of 1.26–1.76, and the 12 others had ratios of 0.95–1.11. Fifteen of the files were synthetic, five each with T1, T2-weighted and fluid-attenuated inversion recovery (FLAIR) contrast. A map of FA had a ratio of 2.44 and opened without a caution.

### Outline and filling of strokes

We set the criteria of each test before it was run.

**Outline.** We compared SynthStroke's outline with the lesion masks of the datasets, and ran it on the 21 healthy adults (Table 8). It met the criteria for strokes and healthy scans but not for tumours. The one stroke that it missed was the acute lesion (0.3 cm³). In that scan it outlined another area, which looks like an older lesion but is not in the dataset's mask.

**Table 8 | SynthStroke's outline.** Dice is measured against the masks of the datasets.

| Scans | Criterion | Result | Met |
| :--- | :--- | :--- | :--- |
| 13 strokes (12 chronic, 1 acute) | Median Dice of at least 0.65, and Dice of at least 0.5 in 80% of scans | Median Dice, 0.733; at least 0.5 in 12 of 13 | Yes |
| 21 healthy adults | A suggestion in at most one scan | No suggestion (largest total, 0.39 cm³) | Yes |
| 6 tumours | Dice of at least 0.5 in 5 scans | 2 of 6 | No |
| 6 focal cortical dysplasias | None; found if at least 10% of the lesion is covered | 0 of 6 (at most 6% covered) | – |

In these tests, the outline was cut at the edge of the closed brain, which removed parts of cavities that open to the CSF. After seeing the results, we chose to keep whole pieces instead. On the same scans, the median Dice of the strokes rose to 0.778, and there was still no suggestion on a healthy scan. In the browser, the outlines of the 12 chronic strokes agreed with those of these tests at a Dice of at least 0.96. SynthStroke took about 3.5 s on an Apple M5, and outlining, filling and the second segmentation together took about 10 s.

**Surfaces.** We filled the 12 chronic strokes from the masks of the dataset and compared the white surface with FreeSurfer 8.2's, reconstructed from a scan filled by a separate method. More than 10 mm from the lesion, the mean distance in the lesioned hemisphere was 0.17–0.39 mm per scan (0.17–0.43 mm without filling). All 12 scans met the criterion of 0.5 mm.

Near the lesion, we used simulated lesions. The masks of the 12 strokes were transferred to 12 of the healthy scans and set to the intensity of CSF, and the reference was TopoFit's surface on the same scan without the lesion. We first tested a fill that also replaced the tissue around the lesion, fading over 4 mm. Within 4 mm of the lesion, it reduced the median error of the white surface in 3 of 12 scans only, and our criterion of 10 was not met. After seeing this result, we restricted the fill to the lesion and tested it again on lesions simulated in the nine other healthy scans. The median error fell in all nine, from 0.70 to 0.26 mm, and the mean error from 2.00 to 0.73 mm (medians over scans; criterion, eight of nine). The 95th percentile was still 3.23 mm. For this reason, no thickness is given within 10 mm of a lesion.

One criterion for this change was not met. On the strokes, the median error within 4 mm of the lesion was 1.25 mm with the restricted fill and 0.91 mm with the first one, more than the 0.15 mm that we had allowed. The FreeSurfer reference was itself reconstructed from a scan filled beyond the lesion, which favours the first fill. We therefore relied on the simulated lesions.

**Labels.** We simulated a lesion in the nine other healthy scans and compared MindSnap's labels with those of the same scan without the lesion. Within 10 mm of the lesion, the median share of voxels with the same label was 0.86 before filling and 0.94 after it. The share was higher after filling in all nine scans (criterion, eight).

**Registration.** We registered the 12 filled strokes to `fsaverage` and compared the atlas labels with FreeSurfer's (Table 9). More than 10 mm from the lesion, the agreement of the lesioned hemisphere was at least 0.9 of that of the intact hemisphere in 12 of 12 scans for Destrieux and Julich-Brain, in 11 for HCP-MMP1.0 and in 10 for Schaefer (criterion, 10 of 12 for each atlas). Within 10 mm, fewer vertices agreed: 0.69–0.75 of them, and 0.74–0.80 with the first fill, which the reference favours. The borders of regions beside a lesion should therefore not be relied on.

**Table 9 | Atlas labels beside a filled stroke.** Share of vertices with FreeSurfer's label (median of 12 scans).

| Atlas | Intact hemisphere | Lesioned hemisphere, more than 10 mm from the lesion | Lesioned hemisphere, within 10 mm |
| :--- | ---: | ---: | ---: |
| Destrieux | 0.82 | 0.82 | 0.75 |
| HCP-MMP1.0 | 0.88 | 0.87 | 0.69 |
| Julich-Brain | 0.89 | 0.89 | 0.73 |
| Schaefer (400 parcels) | 0.89 | 0.88 | 0.70 |

(two-scans-with-a-tumour)=
### Tumours

We opened the preoperative T1 scans of two patients without an outline and counted the labels inside the tumour masks of the dataset. In an anaplastic astrocytoma (45.4 cm³), 42% of the mask was unlabelled and 20% was labelled as right insula. In a meningioma (85.2 cm³), 46% was labelled as right cerebral white matter and 18% was unlabelled. The remainder was assigned to normal cortex, white matter and deep structures. Neither scan raised a caution, and the fitted surfaces passed through both tumours.

SynthStroke does not solve this problem. In six other patients, it outlined two tumours with a Dice above 0.5 (0.55 and 0.60), covered 13% and 18% of two and suggested nothing for two (Table 8). It is therefore offered for old strokes only.

### Reproduction of FreeSurfer's measures

For the FreeSurfer 8.2 folders of AOMIC `sub-0022`, `bert` and `ds000117` `sub-01`, our values matched `aseg.stats`, `aparc.stats` and `aparc.a2009s.stats` at printed precision in every structure and region. Global volumes differed by at most 0.089 mm³. The quality measures also matched, with grey–white contrast within 0.0041 points at every vertex. In FastSurfer folders without a Destrieux annotation, the labels taken from `fsaverage` agreed with the subject's own at 82.8–84.5% of vertices.

### Earlier FreeSurfer versions

Planum measures every folder by the definitions of FreeSurfer 8.2, some of which have changed since earlier versions. We tested one earlier version, FreeSurfer 5.2, on `bert`. Thickness, `NumVert`, `SurfArea` and `GrayVol` equalled the folder's own stats files. The curvature columns differed by medians of 10–44% and up to 100%, `CortexVol` by 1.48–1.57% and `TotalGrayVol` by 1.14%. We omit these measures for any folder made before FreeSurfer 8 or without `scripts/build-stamp.txt`. The remaining global volumes were within 1% and are given with a note on the version.

(mni152nlin2009casym-from-the-folders-warp)=
(parcel-solids-on-a-scan)=
### Coordinates, tracts and NextBrain labels

**MNI152NLin2009cAsym.** In the three FreeSurfer 8.2 folders, the SynthMorph warp gave a median Dice of 0.898–0.904 for 14 subcortical structures and 0.700–0.715 for the cortex, above the criteria used for the [published coordinates](published-coordinates.md). Our 1.5 mm field departed from the full warp by 0.137–0.146 mm at the 95th percentile (maximum, 0.77 mm). This exceeds the 0.1 mm we had set, and **Coordinate** makes no claim of 0.1 mm accuracy on a folder.

**Overlays.** Values of synthetic maps sampled on the surface matched nilearn's `vol_to_surf` to within $10^{-7}$ of the range of the map. Mean T1 intensities of 296 Destrieux parcels correlated with those of `mri_segstats` at r = 0.9994.

**TractSeg.** Against the released diffusion-to-T1 registration of two subjects, and the published tracts of CDMD `sub_013`, the median placement error was 0.28–0.60 mm (95th percentile, 0.34–0.72 mm).

**NextBrain.** Rebuilt from its folder, the NextBrain level of CDMD `sub_013` had the same 520 regions and centroids as the published one. On the MNI template, centroids differed by up to 1.76 mm, because the published level takes the subthalamic nucleus and its neighbours from a second segmentation run. On these two brains, 16 and 20 structures were drawn in pieces, of which 7 and 6 are whole at the published level. On five brains, the folder check accepted every correct folder (median Dice, 0.845–0.933). It rejected all folders of another brain (at most 0.748), except where both scans were already aligned to MNI space, when it accepted 14 of 20.

(segment-subregions-files-not-carried)=
### Options tested and rejected

Each of these options failed criteria set before the test, on the same three subjects:

- **Partial-volume correction of MindSnap's labels.** It increased the median absolute difference from FreeSurfer on `ds000117` (10.32% against 9.88%) and moved 5–12 structures per scan more than 2 percentage points further from FreeSurfer.
- **Template space without a warp.** Affine and spline transforms estimated from `talairach.xfm` or from the centroids of MindSnap's labels gave a cortical Dice of 0.457–0.564, below the minimum of 0.65.
- **Subregions of `segment_subregions`.** Volumes of the hippocampal body and amygdala, counted on the exported 1 mm labels, were 6.3–10.3% below FreeSurfer's own totals (limit, 5%).
- **Visual field map.** Only one of three subjects met the criteria of the published [map](visual-field-map.md).

## Limitations

**Scope.** The T1 method was tested on 24 scans of healthy adults at 3 T, on `bert`, whose field strength is not documented, and on the MNI template. Nobody was aged 33 to 59 in the main evaluation, and three were 80 or over. We have not tested children, contrast agents, implants or, knowingly, other field strengths. Two scans with a tumour show that lesions without an outline are mislabelled without a warning, but not how often. TopoFit was trained to reproduce FreeSurfer, and it is unknown whether TopoFit or MindSnap was trained on either dataset of the main evaluation.

**Lesions.** SynthStroke's outline is a suggestion and not a diagnosis. It was tested on chronic strokes of 8–158 cm³ in the left hemisphere, chosen because the lesion was visible. Smaller chronic strokes were not tested, and most tumours and all focal cortical dysplasias were missed. Filling was tested with the masks of the datasets and not with SynthStroke's outlines. The filled tissue comes from the other hemisphere, so the surfaces inside a lesion do not describe the anatomy of the person scanned.

**T1 estimates.** Structure volumes are voxel counts and differed from the partial-volume-corrected values of `aseg.stats` by a median of 7.2–11.8% in three scans. Surface error is largest in the insula, where the 95th percentile of the distance to FreeSurfer's surface reached 3.85 mm in one scan (0.28–0.81 mm in the other lobes). No intracranial volume is available to normalise them, and no value is compared with a normative range. A head placed off centre in a field of view larger than 256 mm can lose cortex without triggering the edge caution. In one such copy, 15–17% less cortex was labelled.

**Registered data.** The registration checks compare a scan with two test scans and do not establish that individual folds correspond. Atlas borders, group maps and region tables are group data aligned by folding. They do not show an individual's areas, networks, language dominance or motor map.

**Subject folders.** Planum checks that the files are intact and on the expected grid, but does not check the quality of the reconstruction. FreeSurfer 5.3 to 7.4 were not tested.

**DICOM.** Conversion was tested on three synthetic series and one Siemens session of classic single-frame files. Enhanced multi-frame files and other manufacturers were not tested.

**Added maps and folders.** Maps in the scan's own space and tracts are placed without correction for echo-planar distortion or motion between scans. A TractSeg folder from another person cannot be detected, and a NextBrain folder from another person can pass if both scans are in template space. The check may also reject a correct folder when deep structures are deformed or atrophied, which we did not test. The quality of a NextBrain segmentation is not checked. Within NextBrain structures, nuclei can be misplaced by millimetres, so their coordinates are not suitable for targeting.

## Code availability

Code
: [`web/src/lib/core/user-scan/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-scan) (processing and measurement), [`scripts/prepare_scan_topofit.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_topofit.py), [`scripts/prepare_scan_cerebnet.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_cerebnet.py) and [`scripts/prepare_scan_synthstroke.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_synthstroke.py) (model conversion), [`scripts/prepare_scan_fsaverage.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_fsaverage.py) (atlases), [`scripts/scan-tools/`](https://github.com/JoshuaDuq/planumatlas/tree/main/scripts/scan-tools) (FreeSurfer tools; licence notices in [`NOTICE.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/scan-tools/NOTICE.txt))

Data
: [`data/your-scan-evaluation.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/your-scan-evaluation.json) contains the participant number, age, scanner and all values of each of the 21 scans. The values of the lesion tests are stated only on this page

Tests
: `*.test.ts` in the same folder as the code, [`scripts/prepare_scan_statistics.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_statistics.py) (registration of AOMIC `sub-0022` and `bert`), [`scripts/scan-agreement.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/scan-agreement.mjs) (a scan opened in the browser against FreeSurfer)

```bash
npm run dev --prefix web
node scripts/scan-agreement.mjs data/cdmd/input/sub_013_t1w.nii.gz --licence ~/.freesurfer/license.txt
```
