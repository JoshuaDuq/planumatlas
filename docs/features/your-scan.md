# Your scan

**Open your scan…**, under **Subject**, reads one T1-weighted (T1) magnetic resonance imaging (MRI) volume and opens it as the subject, in the place of CDMD `sub_013` or the MNI template. Brainchop's MindSnap model labels 68 Desikan-Killiany cortical regions and 32 subcortical structures on FreeSurfer's conformed 1 mm grid. Where the browser has WebGPU, FreeSurfer's TopoFit then fits the white and pial surface of each hemisphere, and the structures are meshed as the published anatomies' are. Every step runs in the reader's browser: the file is not uploaded, stored or carried by a link. On three healthy adults, CDMD `sub_013` and two scans held out from the method's development, MindSnap's labels and FreeSurfer 8.2's aseg overlap at a median Dice of 0.843 to 0.867 over the 32 structures, and each hemisphere's fitted pial surface has 3 to 5% less area than FreeSurfer's. Two methods agreeing on three healthy adults is not accuracy, and nothing here is for diagnosis.

```{figure} figures/your-scan-1-light.webp
:alt: Four panels. a, three planes of a head MRI, sagittal, coronal and axial, with the structures of the brain tinted in colour and the cortex outlined by two thin lines. b, the brain from the left, its cortex in the large coloured regions of the Desikan-Killiany atlas. c, a coronal cut seen from the front, the cortex coloured by region around the white matter, with the ventricles, thalamus, hippocampus, brainstem and cerebellum on the cut face. d, the Statistics sheet with the file's name and grid, the time of each stage, the white and pial surface area of each hemisphere and the first volumes of the subcortical structures.
:name: fig-your-scan-1

**A T1-weighted scan is segmented, fitted with surfaces and opened as the subject, in the browser.** **a**, The dialog's three planes as the fit ends: MindSnap's labels in FreeSurfer's colours over the conformed scan, through the middle of the labelled brain, with TopoFit's white and pial surface of each hemisphere where it crosses the plane. The coronal and axial planes are radiological, and the sagittal plane is seen from the left. **b**, The opened scan from the left: the Desikan-Killiany regions of the left hemisphere on TopoFit's pial surface. **c**, Coronal cut at y = −10 mm surface RAS, seen from the front (the subject's right on the image's left). The cut face shows MindSnap's labels on the 1 mm grid, with the cortex in its Desikan-Killiany colours. **d**, **Subject** › **Statistics…** for the same scan. The white and pial areas, 70,202 and 83,024 mm² on the left and 69,946 and 82,791 mm² on the right, and the volumes are those of the [validation tables](#agreement-with-freesurfer-on-cdmd-sub_013); the times are those of the laptop that rendered the figure. The scan is the published T1 of CDMD `sub_013`, written as NIfTI-1 and opened under **Subject** › **Open your scan…** for each panel. No link carries a reader's scan, so the panels have none. Scale bars apply at the depth of the camera's target.
```

## Data

| Input | Content |
| :--- | :--- |
| The reader's file | One 3-D T1-weighted volume of a head, of any voxel size and orientation, in NIfTI-1 (`.nii`, `.nii.gz`) or as a FreeSurfer MGH volume (`.mgz`, `.mgh`). NIfTI is read by the reader that opens [overlays](overlays.md) (`readMapFile`, `readNifti`), which places the grid as nibabel does: by the sform where the header sets one, by the qform otherwise. An MGH volume is first rewritten in the page as the NIfTI of the same voxels (`mghToNifti`), on the grid nibabel reads from its header |
| MindSnap | Model `mindsnap` of `@brainchop/core` 1.1.7 (MIT; [Plis et al., 2024; Masoud et al., 2023](../reference/references.md#reference-datasets-and-tools)): 104 classes, which are the background, 34 Desikan-Killiany regions per hemisphere and 35 aseg classes. Weights `models/mindsnap.bin`, 790,688 bytes, SHA-256 `995cdb522ba941b41ba7ab61d0484e8700f6c3d6084398ce28c6ce75d1ca2a1a` |
| TopoFit | The alignment and surface models of TopoFit ([Hoopes et al., 2022](../reference/references.md#reference-datasets-and-tools)) from FreeSurfer 8.2's `deepsurfer`, as ONNX graphs written by `scripts/prepare_scan_topofit.py`: `align.onnx` (1,471,743 bytes, SHA-256 `13c7cd0842f111972c452a3e461daeac6691ab6ffa071a1bf7a454db02b50002`) and `topofit.onnx` (6,251,856 bytes, SHA-256 `e583f49f62760d302fd8a345ca1e3a9fbf90be26f1c827c33b55ecb83102ab24`). `template.json` (236,409 bytes) holds the template's 120 base triangles, its hull, its alignment points and its left-to-right transform. The graphs run on `onnxruntime-web` 1.31.1 (MIT) |
| Companions | The default anatomy's appearance, `neuropsych-domains.json` and `disorder-effects.json`, each cut down to the regions the scan draws (`scanDomains`, `scanDisorders`) |

Nothing is published. The anatomy is built in memory as the files a published anatomy is served as, and `serveLocalAnatomy` serves them under `models/your-scan/` for the life of the page:

| Built in memory | Content |
| :--- | :--- |
| `cortex-desikan.glb` | Each hemisphere's cortex, split into its Desikan-Killiany parcels and its medial wall ("Unknown") |
| `structures.glb` | The 32 aseg structures MindSnap labels, cerebral white matter and CSF left out |
| `tissue-envelopes.glb` | Each hemisphere's pial and white surface, which close the cut faces |
| `mri.volume` | The T1 on the conformed grid, one byte per voxel, 256³ |
| `aseg.volume`, `tissues-desikan.volume` | MindSnap's labels as FreeSurfer codes (uint16), and the cut faces' labels, both cropped to the labelled box |
| `volumes.json`, `tissue-labels.json`, `manifest.json` | The records a published anatomy carries; `manifest.json` › `anatomy.reconstruction` names Brainchop's version and the backend that ran |
| `statistics.json` | The file's name and grid, how the cortex was made, the seconds each stage took and each hemisphere's surface areas |
| `neuropsych-domains.json`, `disorder-effects.json` | The companions above |

## Method

### Reading the file

The scan worker (`scan-worker.ts`) reads the file before any model is fetched, so a file that cannot be read fails at once. A file holding more than one volume is refused (`series`). The worker then asks WebGPU for an adapter (`hasWebGpu`); the answer decides whether surfaces are fitted. Three planes through the centre of the volume as read are sent to the dialog.

A FreeSurfer volume, told by its name (`.mgz`, `.mgh` or `.mgh.gz`), is rewritten before it is read (`mghToNifti`, `mgh.ts`) as an uncompressed NIfTI-1 file of the same values, in the same order and of the same type, so that Brainchop and the worker read one format. Its grid is the one nibabel's `MGHHeader.get_affine` gives. With $M$ the header's direction cosines, one column per voxel axis, $\Delta$ the voxel sizes, $n$ the dimensions and $c$ the header's `c_ras`, the voxel-to-world matrix has the linear part $A = M\,\mathrm{diag}(\Delta)$ and the translation $c - A\,n/2$, which places voxel $n/2$ at $c$. It is written as the sform, with `qform_code` 0, so both readers place the scan by it.

Five voxel types are read: unsigned 8-bit, signed and unsigned 16-bit, signed 32-bit and 32-bit float (`MRI_UCHAR`, `MRI_SHORT`, `MRI_USHRT`, `MRI_INT`, `MRI_FLOAT`). A file that is not version 1 of the format, that holds another voxel type, more than one frame or more than 2²⁵ voxels, or that ends before its values is refused. So is a header whose `goodRASFlag` is 0: it states no grid, the program reading it would have to assume one, and a NIfTI file with neither qform nor sform is refused for the same reason. A `.mgz` is inflated into a buffer of the length its header states, after the header is checked. What follows the values, FreeSurfer's scan parameters and tags, is inflated to the end of the stream, so that a damaged file is found, and kept nowhere; a footer of more than 16 MiB is refused.

### Segmentation

`buildScan` (`open.ts`) calls `brainchop.segment` with `model: 'mindsnap'`, `saveConform: true` and `worker: true`. Brainchop conforms the scan to FreeSurfer's grid, 256³ voxels of 1 mm in LIA orientation (left, inferior, anterior), runs MindSnap on it in its own worker and returns the labels on that grid, after its class-aware connected-component cleanup. It runs on WebGPU where it can and on WebGL 2 otherwise. Its multi-threaded CPU backend needs a cross-origin isolated page, which Planum is not, so a device with neither graphics backend is refused (`device`). Brainchop's worker and graphics device are released as soon as it returns.

`readLabels` maps the 104 classes to FreeSurfer codes (`MINDSNAP_CODES`): 1001–1035 and 2001–2035 for the Desikan-Killiany regions, without 1004 and 2004, and the aseg codes for the rest. Three checks follow, and each stops the scan:

- The labels' grid must be 256³ with FreeSurfer's conformed axes, to 10⁻⁴.
- The centre of that grid and the centre of the scan as Planum reads it must lie within 0.1 mm (`checkPlacement`). Brainchop places its grid by the qform where `qform_code` exceeds `sform_code`, and Planum by the sform, as nibabel does. A header whose two transforms place the scan apart is refused (`placement`), because the labels would not lie on the scan.
- A voxel must be labelled cerebral white matter (codes 2 or 41). A file without one is not a T1-weighted scan of a head (`input`).

### The T1 on the labels' grid

`resample` (`conform.ts`) samples the reader's volume at each conformed voxel centre by trilinear interpolation, a corner outside the volume counting as 0, as `scipy.ndimage.map_coordinates(order=1, mode='constant')` does. `toBytes` scales the result linearly so that the median of the voxels labelled cerebral white matter reads 144, clips at 255 and sets negative and non-finite values to 0. The value 144 is the median of CDMD `sub_013`'s `orig.mgz` under aseg's cerebral white matter, the scan the [linked MRI](linked-mri.md)'s window and the cortex's shading were set on. No bias field is corrected.

### Cortical surfaces

Where WebGPU has an adapter, `fitSurfaces` (`topofit/surfaces.ts`) fits both hemispheres with TopoFit. `topofit/preprocess.ts` ports the preprocessing of `deepsurfer`'s `align.estimate` and `topofit.estimate`:

1. The conformed bytes are reoriented to RAS (right, anterior, superior) and every second voxel is kept, a 128³ grid of 2 mm. Intensities are shifted to a minimum of 0, divided by their 0.99 quantile and clipped to 0–1 (`alignInput`).
2. `align.onnx` returns 24 points on that image, 12 per hemisphere, each with a weight. A weighted least-squares fit of each hemisphere's 12 points to the template's (`fitAffine`) gives the affine from the template to the scan.
3. The template's hull, carried through the affine and widened by 14, 14 and 12 voxels, gives the hemisphere's crop of the 1 mm grid, grown to a multiple of 16 voxels on each axis (96 × 128 × 176 voxels on CDMD). The right hemisphere is mirrored first, so that one model fits both. The crop is scaled to 0–1 by its minimum and maximum (`topofitInput`).
4. `topofit.onnx` deforms the template from its 120 base triangles through six subdivisions (`templateTopology`) to 245,762 vertices and 491,520 triangles, and returns that mesh twice, as the white surface (`interior`) and as the pial surface (`exterior`). The two share their vertices' order and their triangles. They are carried to FreeSurfer's surface RAS (tkregister) in millimetres.

`deepsurfer`'s two models use operations that `onnxruntime-web`'s WebGPU provider lacks or runs slowly. `scripts/prepare_scan_topofit.py` runs them on CDMD `sub_013`'s `orig.mgz` as `dsurffe fit-cortex` does and rewrites those operations: each edge convolution as two linear maps over a padded neighbour table, mesh pooling as a padded gather and a maximum, grid sampling as trilinear interpolation from gathers, and each 3 × 3 × 3 convolution as three 2-D convolutions over depth slices. It exports the graphs only if the rewritten models' surfaces and alignment points lie within 0.001 mm of `deepsurfer`'s. On CDMD they lie within 0.0003 mm, and the script writes `align.onnx` and `topofit.onnx` byte for byte as committed, and `template.json` as committed once Prettier formats it.

One `onnxruntime-web` session exists at a time and is released once it has run, with one GPU dispatch per submission (`maxNumPendingDispatches`), so that no single submission holds an integrated GPU long enough for the system to reset it. The option changes when work is submitted, not what is computed: on CDMD the surface areas are the same to the square millimetre with and without it.

`fittedCortex` (`anatomy.ts`) labels the surface from MindSnap's volume. A vertex takes the first cortical code of its own hemisphere found along its white-to-pial segment at depths 0.5, 0.25, 0.75, 0 and 1 (`PARCEL_DEPTHS`, nearest voxel), and a vertex that finds none is the medial wall. A triangle belongs to the label most of its corners carry. `limitJunctions` relabels triangles until at most three parcels meet at a vertex, the most the border blend draws: where more meet, the triangles of the vertex's least common parcels take its most common one. Two neighbouring vertices can each give the triangle they share to a parcel the other then gives back, so after eight passes the lowest code at a vertex takes the triangles instead; a triangle's code then only falls, and the relabelling ends on any labels. The cortex's T1 shading reads the scan at mid-thickness.

Where WebGPU has no adapter, or where the fit fails on the device, the cortex is meshed from the labels (`marchedCortex`). The pial surface is the marching-cubes surface around a hemisphere's cortical labels and the structures they enclose, the white surface the one around those structures alone, both smoothed as the structures are. A pial vertex takes the code of the voxel inside it and reads the scan 1.25 mm inward along its normal. This cortex follows the 1 mm voxels, and no surface area is measured on it. The dialog, the **Subject** list, the **Statistics** sheet and `statistics.json` › `cortex` (`fitted`, `no-webgpu` or `fit-failed`) each say which cortex the scan has.

### Structures and volumes

`mesh.ts` ports `extract_structure` and `smooth_display` of `brain_model/surfaces/geometry.py`, the meshing of the published anatomies ([internal anatomy](internal-anatomy.md#method)): marching cubes at 0.5 on each label's padded mask, 16 Taubin iterations with the displacement held to 0.6 voxel, and a pull-back wherever the surface crossed a voxel centre. A structure's volume is its voxel count, in mm³, since the grid's voxels are 1 mm³. Its centroid is the mean of its voxel centres and its anchor its own voxel nearest that, as `brain_model/build.py` places regions.

### Opening the anatomy

`scanFiles` (`files.ts`) writes the files of the [Data](#data) table, gzipping each volume and recording its SHA-256 as the published records do. The store (`user-scan.svelte.ts`) serves them from memory and re-mounts the page on `anatomy=your-scan`. A link keeps the view but not the scan: opened elsewhere, or after a reload, it shows the default anatomy.

### Registration to fsaverage, in development only

The repository also carries a route that reads Destrieux, HCP-MMP, Julich-Brain and Schaefer onto the fitted surfaces: FreeSurfer 8.2's `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register`, compiled to WebAssembly, register each hemisphere's white surface at 61,442 vertices to FreeSurfer's folding atlas (`register/chain.ts`), and the atlases are read from `fsaverage` through the registered sphere (`fsaverage/read.ts`). The tools are not in the repository. The route runs only on a development server started with `SCAN_REGISTRATION_TOOLS` naming their folder; a build carries neither the tools nor the step, and the published site offers Desikan-Killiany alone. On the two test scans of [Validation](#validation) only Desikan-Killiany and Destrieux came within 90% of FastSurfer's agreement with FreeSurfer.

## Display

**Subject** › **Open your scan…** opens a dialog that states what the file must be, that it stays on the device, what opens, whether this browser has WebGPU, the time to expect and the method's limits, with a link to this page. A file is chosen, or dropped anywhere on the page while the dialog is open. A folder or several files dropped together, as a DICOM series is, are told that a scan is one file and that `dcm2niix` converts a series.

While the scan is processed the dialog shows three planes of it, sagittal, coronal and axial, each 256 pixels a side with its orientation letters in the margin. The coronal and axial planes are radiological, the reader's right on the screen's left, and the sagittal plane is seen from the left. The planes show the scan as read, then MindSnap's labels in FreeSurfer's colours over the conformed scan, through the middle of the labelled brain, then each hemisphere's white and pial surface where it crosses them, as soon as it is fitted (`view.ts`). The key under the planes names each layer once it is drawn.

Beside the planes the steps are listed in order with the seconds each took: **Read the file**, **Segment the structures**, **Fit the cortical surfaces** with the hemisphere being fitted, and **Build the 3D view**. A single figure counts the whole scan from 0 to 99% and never falls (`progress.ts`). A step that reports nothing until it ends counts up against the time expected of it, evenly to 80% of the step and then ever more slowly: a rough time for most steps, 0.8 times the reading and segmentation for the fit's alignment, 2.5 times the alignment's own time for the left hemisphere, and the left hemisphere's time for the right. The alignment and the two hemispheres share the fit's part of the figure in the same proportions, 1 to 2.5 to 2.5. The dialog can be closed while the scan runs; the masthead and the **Subject** list carry the figure, **Show processing…** opens the dialog again, and **Cancel processing** stops every worker. While a scan runs, the browser asks before the page is reloaded or closed, since either would end it, and a file dropped on the open dialog is not read. A fit that fails is said on its step and under the steps, and the fitted outlines leave the planes. A file that cannot be opened is named with its reason: the device, a model that could not be downloaded, the file, a series, a header placing the scan twice, or a segmentation that stopped. A FreeSurfer volume that cannot be read is told why in its own terms: not an MGH volume, a damaged `.mgz`, a voxel type that is not read, or no orientation. A file that is neither NIfTI nor a FreeSurfer volume is told that `dcm2niix` converts a DICOM series.

Once open, the scan is drawn as any anatomy: Desikan-Killiany on the cortex, the aseg structures beneath it, [cuts](sections-and-cuts.md) capped with the labels, and the [linked MRI](linked-mri.md) on the reader's own T1. The **Subject** list names the file under **Your scan**. **Subject** › **Statistics…** lists each structure's volume by side, and, where surfaces were fitted, each hemisphere's white and pial area and each Desikan-Killiany region's pial area, with the file's name and grid, how the cortex was made and each stage's time. **Download CSV** saves every measurement, one per row with the scan's file name in its first column so that several scans' sheets can be put together, in a file named after the scan's (`sub-01_T1w-planum-statistics.csv` for `sub-01_T1w.nii.gz`, `orig-planum-statistics.csv` for `orig.mgz`). **Provenance** says how the scan was segmented and that it is not for diagnosis.

The scan has no tracts, no NextBrain or teaching level, no arousal nuclei, no cerebellar lobules and no spinal cord. Deficit profiles and circuits that need a structure MindSnap does not label stay on CDMD `sub_013`, and their lists say how many.

## Validation

### Agreement with FreeSurfer on CDMD `sub_013`

The published T1 of CDMD `sub_013` (`public/models/cdmd/mri.volume`, FreeSurfer's conformed 8-bit volume) was written as NIfTI and opened as a reader's scan in Chromium 156 on WebGPU. MindSnap's labels (`aseg.volume` of the scan) were then compared, voxel for voxel on the conformed grid, with the FreeSurfer 8.2 aseg of the same T1 (`public/models/cdmd/aseg.volume`), cortical codes counted as each hemisphere's cortex. Dice is $2\,\lvert M \cap F \rvert / (\lvert M \rvert + \lvert F \rvert)$ for MindSnap's voxels $M$ and FreeSurfer's $F$ of a structure.

| Structure | FreeSurfer, left (mm³) | MindSnap, left (mm³) | Dice, left | FreeSurfer, right (mm³) | MindSnap, right (mm³) | Dice, right |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lateral ventricle | 6,432 | 5,624 | 0.912 | 7,232 | 5,969 | 0.891 |
| Inferior lateral ventricle | 695 | 694 | 0.744 | 528 | 571 | 0.635 |
| Cerebellar white matter | 12,999 | 14,095 | 0.840 | 13,000 | 15,904 | 0.826 |
| Cerebellar cortex | 49,786 | 44,915 | 0.904 | 49,860 | 42,891 | 0.889 |
| Thalamus | 6,347 | 5,854 | 0.913 | 6,226 | 5,895 | 0.913 |
| Caudate | 3,185 | 2,798 | 0.893 | 3,348 | 3,015 | 0.894 |
| Putamen | 4,612 | 4,005 | 0.899 | 4,581 | 4,333 | 0.901 |
| Pallidum | 1,466 | 1,163 | 0.832 | 1,378 | 1,164 | 0.876 |
| Hippocampus | 4,086 | 3,504 | 0.872 | 4,045 | 3,452 | 0.858 |
| Amygdala | 1,568 | 1,479 | 0.866 | 1,516 | 1,418 | 0.853 |
| Accumbens area | 644 | 503 | 0.689 | 570 | 427 | 0.668 |
| Ventral diencephalon | 3,696 | 3,899 | 0.860 | 3,879 | 4,203 | 0.862 |

| Midline structure | FreeSurfer (mm³) | MindSnap (mm³) | Dice |
| :--- | ---: | ---: | ---: |
| Third ventricle | 643 | 682 | 0.839 |
| Fourth ventricle | 1,955 | 1,827 | 0.840 |
| Brainstem | 19,730 | 20,557 | 0.943 |
| Corpus callosum, posterior | 906 | 1,025 | 0.903 |
| Corpus callosum, mid-posterior | 486 | 414 | 0.789 |
| Corpus callosum, central | 493 | 420 | 0.701 |
| Corpus callosum, mid-anterior | 443 | 419 | 0.787 |
| Corpus callosum, anterior | 894 | 784 | 0.846 |

Two tissues that Planum does not draw as structures give the same comparison its scale:

| Tissue | FreeSurfer, left (mm³) | MindSnap, left (mm³) | Dice, left | FreeSurfer, right (mm³) | MindSnap, right (mm³) | Dice, right |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Cerebral white matter | 174,107 | 174,755 | 0.953 | 172,509 | 175,049 | 0.955 |
| Cerebral cortex, all parcels | 181,597 | 180,382 | 0.923 | 179,766 | 180,215 | 0.927 |

The 32 structures Planum draws overlap at a median Dice of 0.861 (0.635–0.943). The lowest are the smallest: the inferior lateral ventricles and the accumbens, each under 700 mm³. MindSnap's volume is below FreeSurfer's for 24 of the 32 structures, and the median difference over the 32 is −8.8%. FreeSurfer's volumes here are voxel counts of its aseg, not the partial-volume-corrected values of `aseg.stats`. CSF and white-matter hypointensities are not compared: MindSnap has no class for the hypointensities, and its CSF class covers a different space from the published volume's (1,304 against 281,297 voxels).

The 68 Desikan-Killiany labels of MindSnap's volume were compared in the same way with CDMD's `tissues-desikan.volume`, in which FreeSurfer's surface parcellation is carried into the cortical ribbon by the nearest surface vertex. Their median Dice is 0.802 (0.648–0.906), lowest for the left banks of the superior temporal sulcus (0.648) and the two entorhinal regions (0.669 and 0.671), and highest for the left superior frontal gyrus.

Where TopoFit fitted the surfaces, the areas the **Statistics** sheet gives are compared with the areas of the published FreeSurfer 8.2 pial meshes of the same subject (`manifest.json`, the Desikan-Killiany regions and medial wall of `cortex-desikan.glb`):

| Surface | Left (mm²) | Right (mm²) |
| :--- | ---: | ---: |
| White, TopoFit | 70,202 | 69,946 |
| Pial, TopoFit | 83,024 | 82,791 |
| Pial, FreeSurfer 8.2 | 85,619 | 85,459 |
| Pial, TopoFit relative to FreeSurfer | −3.0% | −3.1% |

Per Desikan-Killiany region, the pial area on TopoFit's surface under MindSnap's labels differs from the area of FreeSurfer's own parcel by a median of −3.5%, and by a median of 8.5% in absolute value. The largest differences are in small regions: the right rostral anterior cingulate (+73%), the right temporal pole (−41%), the left frontal pole (−33%) and the left pars orbitalis (−30%).

This scan is not held out for the surfaces: the route's mesh and surface model were chosen on it (`scripts/prepare_scan_statistics.py`). The input was FreeSurfer's conformed volume, so the comparison does not test resampling from another grid. The next section measures two scans that were not used, from their own files.

### Agreement with FreeSurfer on two held-out scans

The registration route's [two test scans](#the-registration-routes-test-scans), which were not used to develop the method, were opened as readers' scans in Chromium 156 on WebGPU, on an Apple M5: AOMIC-PIOP1 `sub-0022`'s T1 as published (`sub-0022_T1w.nii.gz`) and FreeSurfer's `bert` as `rawavg.mgz`, which `recon-all` writes with the voxels and grid of its input. The reference is FreeSurfer 8.2 `recon-all` on the same T1, kept outside the repository under `data/cache/second-subject-gate`. The 32 structures and the two tissues were compared with its `aseg.mgz`, and the 68 Desikan-Killiany labels with its `aparc+aseg.mgz`, voxel for voxel on the conformed grid. On both scans the page's labels and those of Brainchop 1.1.7's command-line tool on the same file agree on 98.9% of the voxels either labels.

| Measure | CDMD `sub_013` | AOMIC `sub-0022` | `bert` |
| :--- | :--- | :--- | :--- |
| 32 structures, median Dice (range) | 0.861 (0.635–0.943) | 0.843 (0.549–0.936) | 0.867 (0.574–0.948) |
| Structures smaller in MindSnap than in FreeSurfer | 24 of 32 | 21 of 32 | 22 of 32 |
| Median volume difference | −8.8% | −9.4% | −6.3% |
| 68 Desikan-Killiany labels, median Dice (range) | 0.802 (0.648–0.906) | 0.794 (0.618–0.855) | 0.796 (0.643–0.903) |
| Cerebral white matter, Dice, left and right | 0.953, 0.955 | 0.948, 0.949 | 0.949, 0.951 |
| Cerebral cortex, Dice, left and right | 0.923, 0.927 | 0.901, 0.898 | 0.912, 0.912 |
| White surface area relative to FreeSurfer, left and right | not compared | −3.3%, −4.0% | −2.0%, −2.2% |
| Pial surface area relative to FreeSurfer, left and right | −3.0%, −3.1% | −4.7%, −5.0% | −3.0%, −2.8% |
| Pial area per Desikan-Killiany region, median and median absolute difference | −3.5%, 8.5% | −3.8%, 8.4% | −4.1%, 9.7% |

CDMD's Desikan-Killiany labels are compared with FreeSurfer's parcellation carried into the ribbon by the nearest vertex, the held-out scans' with `aparc+aseg.mgz`. As on CDMD, the lowest structures are the smallest: on both scans the two inferior lateral ventricles (438 to 661 mm³ in FreeSurfer) and the central segment of the corpus callosum. The lowest Desikan-Killiany labels are the right pericalcarine, left frontal pole and right temporal pole on AOMIC, and the left banks of the superior temporal sulcus, right cuneus and left temporal pole on `bert`. The largest regional area differences are +28% (left caudal middle frontal) and −27% (right pars orbitalis) on AOMIC, and +44% (right banks of the superior temporal sulcus) and +38% (right caudal middle frontal) on `bert`.

The fitted surfaces were also compared with `recon-all`'s by distance. TopoFit was run natively (`dsurffe fit-cortex`) on the conformed T1 that the page builds from each file, and its four areas equal the page's to the square millimetre. Each vertex of FreeSurfer's white and pial surfaces was measured to the nearest point of TopoFit's surface of the same kind, among the triangles of its 12 nearest TopoFit vertices; a search of every triangle gave the same distances for 150 vertices of each surface.

| FreeSurfer's vertices to TopoFit's surface | AOMIC, left | AOMIC, right | `bert`, left | `bert`, right |
| :--- | ---: | ---: | ---: | ---: |
| White, median (mm) | 0.10 | 0.10 | 0.13 | 0.13 |
| White, 95th percentile (mm) | 0.48 | 0.54 | 0.53 | 0.51 |
| Pial, median (mm) | 0.14 | 0.15 | 0.11 | 0.11 |
| Pial, 95th percentile (mm) | 0.62 | 0.66 | 0.47 | 0.47 |

From TopoFit's vertices to FreeSurfer's surfaces, the medians are 0.08 to 0.13 mm. By lobe, with the Desikan-Killiany regions grouped as FreeSurfer's `lobesStrict`, the 95th percentile is 0.28 to 0.81 mm outside the insula and 0.49 to 3.85 mm in it, highest on AOMIC's right white surface.

These are two more healthy adults. MindSnap's training scans are not published, so either may have been among them, and `bert` is FreeSurfer's tutorial subject. TopoFit was trained to reproduce FreeSurfer's surfaces, so its distances measure that reproduction, not where the cortex lies.

### The same scan on another grid

To exercise the resampling, the same T1 was resampled by trilinear interpolation onto a tilted grid in RAS order: 160 × 224 × 224 voxels of 1.2 × 1.1 × 1.1 mm, turned 6° about the left–right axis and 4° about the inferior–superior axis, its centre moved by (3, −4, 5) mm, stored as 32-bit floats with an sform and no qform. Opened as a scan in the same browser, it passed the three checks, and the labels and both hemispheres' surfaces lay on the anatomy in the dialog's three planes.

| Measure | Copy on the tilted grid, relative to the conformed volume |
| :--- | :--- |
| Volume of the 32 structures | median difference +0.3%, median absolute difference 2.1%, largest +8.0% (right cerebellar white matter) |
| White surface area | −3.3% left, −3.1% right |
| Pial surface area | −4.4% left, −4.7% right |

The copy is interpolated twice, onto the tilted grid and back to 1 mm, so it is smoother than a scan acquired on that grid would be. The comparison shows that a scan on another grid, in another axis order and data type, is placed and labelled; it does not say what a scan acquired at 1.2 mm would measure.

### FreeSurfer volumes

The conformed T1 of the first comparison was written by nibabel 5.5.0 as `orig.mgz` (unsigned 8-bit, gzipped, LIA orientation) and as an uncompressed `.mgh` of 32-bit floats. For both, `mghToNifti` followed by `readNifti` gave the 256³ values and the voxel-to-world matrix of the NIfTI file, each compared exactly in the page; the conversion took 54 ms and 112 ms. Opened as a scan in the same browser, `orig.mgz` gave the 32 volumes and the four surface areas of the tables above, to the last digit shown.

Four volumes written by FreeSurfer 8.2 `recon-all` were then converted by `mghToNifti` in Node: the `orig.mgz` of AOMIC `sub-0022` and of `bert` (unsigned 8-bit, conformed) and their `rawavg.mgz` (unsigned 8-bit for AOMIC, 32-bit float for `bert`). Each took 32 to 155 ms and gave exactly the values and voxel-to-world matrix that nibabel reads and that `mri_convert` writes to NIfTI. Their footers, 582 to 5,454 bytes, hold `recon-all`'s tags and command lines. `bert`'s `rawavg.mgz` is the file opened in the [held-out comparison](#agreement-with-freesurfer-on-two-held-out-scans).

### Time and the surface fit on two laptops

On a laptop with an integrated AMD GPU (RDNA 2 architecture), in Chromium 156 on Windows 11, 16 consecutive runs of the same scan took 53 to 64 s each from the file to the open anatomy: 8 to 10 s to read and segment, 36 to 46 s to fit the surfaces and about 6 s to build the files. All 16 fitted both hemispheres, and each gave the areas of the table above. Before each GPU submission was held to one dispatch, about one run in four on this laptop lost its graphics device during the right hemisphere's fit (`DXGI_ERROR_DEVICE_HUNG`) and opened with the cortex meshed from the labels. Within one fit of 50 s, the alignment model ran for 5 s and the surface model for 22 s on the left hemisphere and 17 s on the right; creating each of the three sessions took 1 to 1.5 s, and the preprocessing under 1 s.

On an Apple M5 laptop (Metal 3), in Chromium 156 on macOS, 10 runs of CDMD `sub_013`'s published T1 (`sub_013_t1w.nii.gz`, not the conformed volume) took 11.0 to 11.7 s each: about 1.6 s to read and segment, 7.3 to 8.1 s to fit the surfaces and 1.9 to 2.0 s to build the files. Every run fitted both hemispheres with the same areas. Five runs with one dispatch per submission and five without took a median of 7.80 and 7.74 s to fit, so the limit costs no measurable time on this device. The alignment ran for 1.2 to 1.3 s and the left hemisphere for 3.1 to 3.4 s, 2.4 to 2.7 times the alignment, where the progress figure assumes 2.5. The alignment took about 0.8 times the reading and segmentation, as the figure assumes.

### Brainchop's own evaluation

Brainchop's authors report, in the [`brainchop-core` README](https://github.com/neuroneural/brainchop-core), a mean Dice of 0.826 against manual labels on the 11 structures MindSnap shares with Mindboggle-101, 0.790 across six cohorts with manual labels, and a scan–rescan absolute volume difference of 2.26% on OASIS-TRT-20. They report lower agreement on thick slices (0.729 at 5 mm). Planum has not reproduced these figures, and MindSnap had no published paper when this page was written.

### The registration route's test scans

`scripts/prepare_scan_statistics.py` writes `statistics-reference.json` from two scans that were not used to develop the route, AOMIC-PIOP1 `sub-0022` and FreeSurfer's `bert`: per atlas, the median Dice of its regions against FreeSurfer 8.2 `recon-all` on the same T1, for the route and for FastSurfer 2.6. Their source data are kept outside the repository, under `data/cache/second-subject-gate`. The **Statistics** sheet shows these values only where the registration ran, which is in development.

| Atlas | Route, median Dice | FastSurfer, median Dice | Within 90% of FastSurfer |
| :--- | ---: | ---: | :--- |
| Desikan-Killiany | 0.907, 0.902 | 0.933, 0.925 | yes |
| Destrieux | 0.808, 0.796 | 0.834, 0.827 | yes |
| HCP-MMP | 0.830, 0.812 | 0.935, 0.944 | no |
| Julich-Brain | 0.789, 0.767 | 0.927, 0.930 | no |
| Schaefer | 0.849, 0.846 | 0.943, 0.949 | no |

### Tests

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `mesh.test.ts` | Taubin smoothing and the pull-back equal `filter_taubin` and `smooth_display` on a fixture written by the Python build (`web/test/fixtures/user-scan/make-mesh.py`); every voxel centre stays on its own side of the surface; the smoothing settings are `config/model.yaml`'s | pass |
| `mindsnap.test.ts` | Every MindSnap class is described, named and coloured as CDMD describes the region of the same FreeSurfer name, and covers every aseg structure and Desikan-Killiany parcel CDMD draws | pass |
| `mgh.test.ts` | Five MGH volumes written by nibabel 5.5.0 (`web/test/fixtures/user-scan/make-mgh.py`), one of each type, on a tilted grid, gzipped or not, read through `mghToNifti` and `readNifti` with the shape, the affine and the values nibabel reads; the NIfTI holds each type as itself, with an sform alone; a sixth volume, whose header states no grid, is refused, as are a file that is not MGH, a series, another type, a volume over the limit, a truncated file and a damaged gzip, also where the damage follows the values; a footer is not kept | pass |
| `conform.test.ts` | The resampling reads the source at each target voxel centre in world millimetres, whatever the two grids' orientations; the white-matter median becomes 144 | pass |
| `scan.test.ts` | Labels centred off the scan are refused; areas of millimetre surfaces are in mm² | pass |
| `topofit/preprocess.test.ts`, `topofit/topology.test.ts` | The 0.99-quantile rule, the 2 mm RAS sampling, each hemisphere's affine from its own 12 points and the crop equal the reference port's; the template grows to 245,762 vertices, closed at every level, with `deepsurfer`'s graph tables | pass |
| `anatomy.test.ts` | A vertex takes the first parcel of its side from white to pial and reads the scan at mid-depth; no more than three parcels meet at a vertex, also where two vertices would hand a triangle back and forth | pass |
| `files.test.ts` | The built anatomy loads through the viewer's model as a published one does, every region drawn where it lies; each volume is the one its record names | pass |
| `view.test.ts`, `progress.test.ts` | Each plane shows the voxels its edge letters name; a surface draws one segment where a triangle crosses a plane; the progress figure runs once from 0 to 1 and never back; a step that says nothing counts evenly to 80% over its expected time, then ever more slowly, and never reads whole | pass |
| `user-scan.svelte.test.ts`, `ScanDialog.svelte.test.ts`, `statistics.svelte.test.ts` | Each stage runs once with its time; cancelling leaves nothing running; a failed fit and a missing WebGPU are said; leaving the page asks first while a scan runs; a file dropped anywhere on the page is read while the dialog is open, and not while a scan runs; a folder or several files are told that a scan is one file; a file in another format is told what converts it, and a FreeSurfer volume why it cannot be read; the sheet shows only what was measured and names the file; the CSV holds every measurement and is named after the file | pass |
| `DataBar.svelte.test.ts` | The **Subject** list names the open file and says a cortex meshed from the labels; a dialog opened from the lists closes them | pass |
| `web/build/brainchop-glue.test.ts` | The page's bundle carries Brainchop's glue without its Node-only top-level `await`, so the first visit keeps its size (BUILD-15) | pass |

## Limitations

The result is a research method's, on a device nobody has checked. It is not for diagnosis, treatment or any other clinical decision.

MindSnap is one model, trained with FreeSurfer-convention labels, and Planum has measured it on three healthy adults' scans. Its agreement with FreeSurfer on them says nothing about a child's, an older adult's or a patient's brain, a lesion, an implant, contrast agent, a field strength other than 3 T or a sequence other than a T1-weighted one. Brainchop reports lower agreement on thick slices and on strongly tilted heads. A scan is resampled to 1 mm, so detail finer than that is lost and coarser slices are interpolated.

Volumes are voxel counts at 1 mm³, without partial-volume correction, so they differ from FreeSurfer's `aseg.stats`. No intracranial volume is estimated, and no volume is compared with a norm.

TopoFit's surfaces are not `recon-all`'s. They have no topology correction step of their own because the template's topology is kept, and no thickness, curvature or sulcal depth is measured on them. On the three scans their pial area is 3 to 5% below FreeSurfer's, and FreeSurfer's vertices lie a median of 0.10 to 0.15 mm from them, with a 95th percentile of up to 3.85 mm in the insula. The Desikan-Killiany parcels on them are MindSnap's volume labels read along each vertex's white-to-pial segment, not FreeSurfer's surface parcellation, and a small region's area differed from FreeSurfer's by up to 73%.

The cortex meshed from the labels, used where the fit cannot run, follows the 1 mm voxels and carries no measurement. The fit needs WebGPU and can fail on integrated graphics; the scan then opens with the label mesh and says so.

The scan exists for the life of the page. It cannot be saved, shared by a link or reopened without the file.

## Code availability

Code
: [`web/src/lib/core/user-scan/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-scan) (`open.ts`, `mgh.ts`, `scan-worker.ts`, `scan.ts`, `conform.ts`, `mindsnap.ts`, `mesh.ts`, `anatomy.ts`, `files.ts`, `statistics.ts`, `view.ts`, `progress.ts`; `topofit/`, `fsaverage/`, `register/`), [`web/src/lib/state/user-scan.svelte.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/user-scan.svelte.ts), [`web/src/features/scan/ScanDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/scan/ScanDialog.svelte), [`web/src/features/statistics/StatisticsDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/statistics/StatisticsDialog.svelte), [`web/src/lib/core/assets/local-anatomy.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/assets/local-anatomy.ts), [`web/build/brainchop-glue.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/build/brainchop-glue.ts), [`scripts/prepare_scan_topofit.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_topofit.py), [`scripts/prepare_scan_statistics.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_statistics.py), [`scripts/prepare_scan_fsaverage.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_fsaverage.py)

Configuration
: [`web/package.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/package.json) pins `@brainchop/core` 1.1.7 and `onnxruntime-web` 1.31.1. `SCAN_REGISTRATION_TOOLS` names the folder of the registration tools for a development server ([`web/build/scan-tools.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/build/scan-tools.ts)). The smoothing settings are `structures.smoothing` of [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml).

Tests
: `web/src/lib/core/user-scan/*.test.ts` and its `topofit/`, `fsaverage/` and `register/` folders, `web/src/lib/state/user-scan.svelte.test.ts`, `web/src/features/scan/ScanDialog.svelte.test.ts`, `web/src/features/statistics/statistics.svelte.test.ts`, `web/src/features/masthead/DataBar.svelte.test.ts`, `web/src/lib/core/panels/statistics.test.ts`, `web/build/brainchop-glue.test.ts`

```bash
npm test --prefix web -- src/lib/core/user-scan build/brainchop-glue.test.ts
npm run test:browser --prefix web -- src/features/scan src/features/statistics src/features/masthead/DataBar.svelte.test.ts src/lib/state/user-scan.svelte.test.ts
```
