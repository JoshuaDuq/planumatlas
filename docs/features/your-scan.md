---
tocdepth: 3
---

# Your scan

**Subject** › **Open your scan…** opens a reader's own 3D T1-weighted magnetic resonance imaging (MRI) scan, a FreeSurfer or FastSurfer [subject folder](#freesurfer-subject-folder), or a saved Planum archive directly in the browser (Fig. 1). Files stay on the device, shared links omit the scan, and reloading clears the anatomy unless the reader chooses to [keep it in the browser](#keeping-the-scan-in-the-browser). For a T1-weighted scan, Brainchop's MindSnap labels 68 Desikan-Killiany cortical regions and 32 subcortical structures on FreeSurfer's conformed 1 mm grid; with WebGPU and the reader's FreeSurfer licence, TopoFit fits white and pial surfaces, FreeSurfer's WebAssembly tools register them to `fsaverage` for Destrieux, HCP-MMP, Julich-Brain, Schaefer and three [group maps](#group-maps), and CerebNet labels the cerebellar lobules. A T1's measurements are estimates and are omitted from CSV, batch and archive tables. For a subject folder, Planum reads the reconstruction's labels, surfaces and thickness directly and offers CSV export for one subject or a [batch](#several-scans). On any scan with surfaces, **Add** › **Overlay** and **Coordinate** read the [scan's own space](#maps-and-coordinates-on-a-scan), a FreeSurfer 8.2 folder with its SynthMorph warp adds [MNI152NLin2009cAsym](#mni152nlin2009casym-on-a-subject-folder), a [TractSeg folder](#tracts-from-a-tractseg-folder) adds tracts, and a [NextBrain folder](#nextbrain-from-a-freesurfer-folder) adds NextBrain's labels. On 21 healthy adults aged 20 to 32 and 60 to 86 at 3 T, the T1 method reached a median Dice of 0.858 against FreeSurfer 8.2 across 32 structures (0.779–0.872 per scan, lower with age), with the accumbens, the hippocampus and, in some adults aged 70 or over, the caudate too small ([Validation](#agreement-with-freesurfer-on-21-public-scans)). On three adults opened in the browser, fitted pial areas were 3–5% smaller per hemisphere, with larger regional differences. A lesion is labelled as normal tissue or left out ([two scans with a tumour](#two-scans-with-a-tumour)). These are comparisons between methods on specific scans; they do not establish anatomical accuracy or support diagnosis.

```{figure} figures/your-scan-1-light.webp
:alt: Four panels. a, three planes of a head MRI, sagittal, coronal and axial, with the structures of the brain tinted in colour and the cortex outlined by two thin lines. b, the brain from the left, its cortex in the large coloured regions of the Desikan-Killiany atlas. c, a coronal cut seen from the front, the cortex coloured by region around the white matter, with the ventricles, thalamus, hippocampus, brainstem and cerebellum on the cut face. d, the Statistics sheet with the file's name and grid, the time of each stage, the white and pial surface area of each hemisphere and the first volumes of the subcortical structures.
:name: fig-your-scan-1

**A T1-weighted scan is segmented, fitted with surfaces and opened as the subject, in the browser.** **a**, The dialog's three planes as the fit ends: MindSnap's labels in FreeSurfer's colours over the conformed scan, through the middle of the labelled brain, with TopoFit's white and pial surface of each hemisphere where it crosses the plane. The coronal and axial planes are radiological, and the sagittal plane is seen from the left. **b**, The opened scan from the left: the Desikan-Killiany regions of the left hemisphere on TopoFit's pial surface. **c**, Coronal cut at y = −10 mm surface RAS, seen from the front (the subject's right on the image's left). The cut face shows MindSnap's labels on the 1 mm grid, with the cortex in its Desikan-Killiany colours. **d**, **Subject** › **Statistics…** for the same scan. The white and pial areas, 70,202 and 83,024 mm² on the left and 69,946 and 82,791 mm² on the right, and the volumes are those of the [validation tables](#agreement-with-freesurfer-on-cdmd-sub_013); the times are those of the laptop that rendered the figure. The sheet's opening note now also gives the ages tested and the limit on lesions, and a note under the volumes gives their differences from FreeSurfer. The scan is the published T1 of CDMD `sub_013`, written as NIfTI-1 and opened under **Subject** › **Open your scan…** for each panel. No link carries a reader's scan, so the panels have none. Scale bars apply at the depth of the camera's target.
```

## Data

Three input routes are supported:

| Route | Accepted input | Browser requirements | Measurements and exports |
| :--- | :--- | :--- | :--- |
| T1-weighted MRI | One 3D T1-weighted volume in NIfTI-1 (`.nii`, `.nii.gz`) or FreeSurfer MGH (`.mgz`, `.mgh`), or a [DICOM series](#dicom-series). Check contrast, orientation and whole-head coverage before interpreting | WebGL 2 or WebGPU for MindSnap; WebGPU for [CerebNet lobules](#cerebnet-lobules-run-in-the-browser); WebGPU and a [FreeSurfer licence](#freesurfer-licence) for TopoFit surfaces and `fsaverage` registration | Estimates shown in **Statistics…** and omitted from CSV, batch and archive tables. Exports a NIfTI/FreeSurfer ZIP archive |
| Subject folder | A FreeSurfer `recon-all` or FastSurfer [subject folder](#freesurfer-subject-folder), singly or as a `SUBJECTS_DIR`. Check FreeSurfer version and FastSurfer conventions before pooling | None | Direct measurements from the folder's files, with CSV export (single or [batch](#several-scans)) and ZIP export; **Statistics** and `README.txt` identify the source |
| Planum archive | A ZIP archive from [Exported files](#exported-files) or its unpacked folder | None | [Reopened](#reading-an-archive-back) as the scan it was saved from, without rerunning segmentation, surface fitting or registration |

The inputs, bundled models and companion assets are:

| Input | Content |
| :--- | :--- |
| Reader's volume | One 3D T1-weighted head volume of any voxel size and orientation in NIfTI-1 (`.nii`, `.nii.gz`) or FreeSurfer MGH (`.mgz`, `.mgh`), or a [DICOM series](#dicom-series) converted in-browser by `dcm2niix` |
| FreeSurfer / FastSurfer folder | Subject folder written by `recon-all` or FastSurfer ([Henschel et al., 2020](../reference/references.md#reference-datasets-and-tools)): `mri/aparc+aseg.mgz`, `mri/orig.mgz`, per-hemisphere `surf/?h.{white,pial,sphere.reg,thickness,sulc}` (falling back to `?h.pial.{T2,FLAIR,T1}`), `label/?h.aparc.annot`, optional `label/?h.aparc.a2009s.annot`, `label/?h.cortex.label`, `mri/aseg.mgz`, `mri/norm.mgz`, `mri/cerebellum.CerebNet.nii.gz`, `mri/transforms/talairach.xfm`, SynthMorph warp, `scripts/build-stamp.txt` and quality files. Uses `fsaverage` and companions alone |
| Planum archive | Saved ZIP archive or unpacked folder from [Exported files](#exported-files), using `fsaverage` and companions alone |
| dcm2niix | `@niivue/dcm2niix` 1.4.20261029 (BSD-2-Clause; [Li et al., 2016](../reference/references.md#reference-datasets-and-tools)): WebAssembly build with JPEG-LS and JPEG 2000 decoders (932,305 bytes; notices in `models/licenses/dcm2niix-BSD-2-Clause.txt`) |
| MindSnap | `@brainchop/core` 1.1.7 `mindsnap` (MIT; [Plis et al., 2024; Masoud et al., 2023](../reference/references.md#reference-datasets-and-tools)): 104 classes (background, 68 Desikan-Killiany cortical regions, 35 aseg classes). `models/mindsnap.bin` (790,688 bytes, SHA-256 `995cdb522ba941b41ba7ab61d0484e8700f6c3d6084398ce28c6ce75d1ca2a1a`; notices in `models/licenses/Brainchop-MIT.txt`) |
| TopoFit | Alignment and surface models of TopoFit ([Hoopes et al., 2022](../reference/references.md#reference-datasets-and-tools)) from FreeSurfer 8.2's `deepsurfer`, exported to ONNX by `scripts/prepare_scan_topofit.py` for `onnxruntime-web` 1.31.1 (MIT): `align.onnx` (1,471,743 bytes, SHA-256 `13c7cd0842f111972c452a3e461daeac6691ab6ffa071a1bf7a454db02b50002`), `topofit.onnx` (6,251,856 bytes, SHA-256 `e583f49f62760d302fd8a345ca1e3a9fbf90be26f1c827c33b55ecb83102ab24`) and `template.json` (236,409 bytes) |
| CerebNet | Three networks of FastSurfer v2.6.0's CerebNet ([Faber et al., 2022](../reference/references.md#reference-datasets-and-tools)), checkpoints v1.0.0 (Zenodo `10.5281/zenodo.10390742`; CC BY 4.0), exported to float16 ONNX by `scripts/prepare_scan_cerebnet.py` for `onnxruntime-web` 1.31.1: `cerebnet-axial.onnx` (3,622,477 bytes, SHA-256 `84e2461c8217b72a68748164e6cd09237d7af7953f7d2131df2d0bda577f3b3e`), `cerebnet-coronal.onnx` (3,622,477 bytes, SHA-256 `5499491078073db9cde7d661b8782a1e1e74dc80e7dc4ab167a4b7efe9396665`) and `cerebnet-sagittal.onnx` (3,621,024 bytes, SHA-256 `dd7e01262549c3a09476ec74bfcdebc7859c58372a4fd5881338bc47604cfcd1`) |
| Registration tools | FreeSurfer 8.2.0 `mris_remesh`, `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register`, compiled to WebAssembly by `scripts/scan-tools/` under the FreeSurfer Software License (`scan-tools/NOTICE.txt`), with unmodified folding atlases `?h.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif`. Each tool checks the reader's `license.txt` |
| `fsaverage` | Packed by `scripts/prepare_scan_fsaverage.py`: `sphere.bin` (163,842 vertices/hemisphere, float32), `labels.bin` (five atlases, int16), `language.bin` (LanA; [Lipkin et al., 2022](../reference/references.md#group-data-and-templates); CC BY 4.0; `round(255 p)`, 327,684 bytes) and `body.bin` ([body map](body-map.md) HCP group maps, 327,684 bytes) |
| Companions | Default anatomy's appearance, `neuropsych-domains.json`, `disorder-effects.json` and the nine [group tables](#group-tables), filtered to regions drawn on the scan |

Nothing is uploaded or published. `serveLocalAnatomy` serves the built files from memory under `models/your-scan/` for the life of the page:

| Built in memory | Content |
| :--- | :--- |
| `cortex-<atlas>.glb`, `cortex-<atlas>.vertices`, `ribbon-<atlas>.labels` | Cortical parcel meshes, per-parcel-vertex native surface indices, and pial/white vertex region indices for [parcel solids](#maps-and-coordinates-on-a-scan) |
| `structures.glb`, `tissue-envelopes.glb` | 32 subcortical aseg meshes (excluding cerebral white matter and CSF) and pial/white surface envelopes that cap cuts |
| `subregions.glb`, `tissues-subregions.volume` | [CerebNet lobules](#cerebnet-lobules-from-the-subject-folder) level (when loaded from a FastSurfer folder or run in the browser) and its cut-face labels |
| `nextbrain.glb`, `tissues-nextbrain.volume` | [NextBrain](#nextbrain-from-a-freesurfer-folder) level (when its folder is added) and its cut-face labels |
| `mri.volume`, `aseg.volume`, `tissues-<atlas>.volume` | Conformed 256³ `uint8` T1, cropped `uint16` FreeSurfer code volume, and cut-face label volumes |
| `manifest.json`, `volumes.json`, `tissue-labels.json`, `provenance.json`, `statistics.json` | Standard anatomy records, scanner-RAS transforms, tool/version/SHA-256 provenance, and **Statistics** measurements |
| `cortical-thickness.json`, `thickness-<atlas>.field` | Regional thickness summaries and per-vertex thickness bytes where surfaces exist |
| `networks-17.json`, `networks-17-<atlas>.field`, `language-<atlas>.field`, `language-network.volume`, `body-map-<atlas>.field` | The three `fsaverage` [group maps](#group-maps) where all five atlases are present |
| `coordinates-mni152nlin2009casym.field` | 1.5 mm displacement field built from a FreeSurfer 8.2 folder's SynthMorph warp |
| `vertex-{white,pial,sphere,thickness}.bin`, `vertex-labels-<atlas>.bin` | Native vertex arrays kept in memory for [ZIP export](#exported-files) |
| Companion JSON tables | Filtered `neuropsych-domains.json`, `disorder-effects.json`, and applicable [group tables](#group-tables) |

## Method

### Inputs and reading

#### Reading the file

The scan worker (`scan-worker.ts`) validates the input before downloading any model. A volume must be 3D with at least two voxels per axis and at most $2^{25}$ voxels. NIfTI-1 files are placed as nibabel places them (sform when set, otherwise qform); statistical intents (2–24), label/NeuroNames intents (1002–1003), non-millimetre spatial units, and headers with neither qform nor sform are refused. Unspecified spatial units are assumed to be millimetres.

FreeSurfer volumes (`.mgz`, `.mgh`, `.mgh.gz`) are converted in memory to uncompressed NIfTI-1 (`mghToNifti`, `mgh.ts`) using nibabel's `MGHHeader.get_affine` written as the sform (`qform_code` = 0). With direction cosines $M$, voxel sizes $\Delta$, dimensions $n$ and centre $c$ (`c_ras`), the linear part is $A = M\,\mathrm{diag}(\Delta)$ and the translation is $c - A\,n/2$. Five voxel types are accepted (`MRI_UCHAR`, `MRI_SHORT`, `MRI_USHRT`, `MRI_INT`, `MRI_FLOAT`). Files not in version 1, multi-frame files, headers with `goodRASFlag` = 0, truncated streams, and footers over 16 MiB are refused; FreeSurfer tags after the voxel payload are validated during decompression and discarded.

#### DICOM series

Single `.nii`, `.gz`, `.mgz`, `.mgh` and `.hdr` files are read directly (`.hdr` is refused as a `.hdr`/`.img` pair rather than handed to DICOM). Any other file, multi-file selection or non-subject folder is passed to WebAssembly `dcm2niix` (`dicom.ts`) in a dedicated worker, preserving subfolder paths.

`listDicom` runs `dcm2niix -n -2` per folder (or over the whole tree when there are more than 64 folders), keeping series with an image matrix and merging series split across folders. Only a lone series guessed as `T1w` opens automatically; otherwise the dialog lists candidate series and preselects a unique `T1w` match. `convertDicom` runs `dcm2niix -n <series> -b n -z n -f %s_%d` to produce one uncompressed NIfTI volume. Series converting to multiple volumes (e.g. multi-echo field maps), folders without DICOM images, and unsupported transfer syntaxes are refused.

#### FreeSurfer subject folder

Planum recognises a subject folder by `surf/lh.white` or `mri/orig.mgz` (`subject.ts`). Subfolders such as `xhemi` stay part of their parent subject, and template directories (`fsaverage`, `fsaverage3`–`fsaverage6`, `fsaverage_sym`) are skipped when selecting a `SUBJECTS_DIR`. Folders with `mri/orig.mgz` but no surfaces (e.g. FastSurfer `--seg_only`) are refused for missing `surf/lh.white`. A folder without subjects containing one volume alongside sidecars or BIDS tables opens that volume; two or more raw volumes are refused because batch measurement accepts subject folders only.

`aparc+aseg.mgz` is checked first against FreeSurfer's conformed grid (256³ voxels of 1 mm in LIA orientation); `-hires` reconstructions are refused before reading the remaining files. No browser models, WebGPU or FreeSurfer licence are required. Only codes drawn by Planum (aseg structures, Desikan-Killiany cortex, and cerebral white matter) are kept from `aparc+aseg.mgz`; other codes (such as hypointensities 77, choroid plexus 31/63, and unparcelled cortex 1000/2000) read as 0 on the label grid. `orig.mgz` is scaled so median cerebral white matter reads 144.

White/pial surfaces, `?h.thickness`, `?h.sulc`, and `aparc`/`aparc.a2009s` annotations are read directly; vertex counts, face topology, finiteness, and non-negative thickness are verified. HCP-MMP, Julich-Brain and Schaefer are transferred from `fsaverage` via nearest vertex on `?h.sphere.reg`. Regional thickness on the folder's own annotations includes zero-thickness vertices, matching `mris_anatomical_stats` (`ThickAvg`, `ThickStd`), while carried `fsaverage` atlases exclude medial-wall zeros. Hemisphere mean thickness matches `aparc.stats`' `MeanThickness` (single-precision sum over `label/?h.cortex.label` vertices carrying a Desikan-Killiany entry, zeros included); if either cortex label is absent, both hemispheres fall back to positive-thickness vertices and **Statistics** flags the difference (`positive thickness vertices`).

FastSurfer folders without `--fsaparc` lack `?h.aparc.a2009s.annot` (Destrieux is then carried from `fsaverage`; a one-sided pair is refused) and map `?h.aparc.annot` to `?h.aparc.DKTatlas.mapped.annot`, which omits banks of the superior temporal sulcus, frontal pole and temporal pole. When both hemispheres match their DKT mapping byte for byte, Planum flags the source in **Statistics** and `provenance.json` while keeping the `desikan` atlas identifier (a mismatched single hemisphere is refused).

The FreeSurfer version is read from `scripts/build-stamp.txt`. Folders stamped earlier than FreeSurfer 8 (or without a build stamp) omit `CortexVol`, its hemisphere sides, `TotalGrayVol`, and the four regional curvature columns, because their definitions changed between FreeSurfer 5.2 and 8.2 ([Earlier FreeSurfer versions](#earlier-freesurfer-versions)); the sheet warns that Planum uses FreeSurfer 8.2 formulas. Surface areas reported in **Statistics** cover the entire surface including the medial wall, whereas `aparc.stats` covers the cortex label only.

### Browser T1 pipeline

#### Segmentation

`buildScan` (`open.ts`) runs `brainchop.segment` (`model: 'mindsnap'`, `saveConform: true`, `worker: true`) on WebGPU (or WebGL 2 fallback; devices with neither are refused). Brainchop conforms the scan to FreeSurfer's 256³ 1 mm LIA grid, runs MindSnap with class-aware connected-component cleanup, and releases its worker and graphics device immediately.

Classes are mapped to FreeSurfer codes (1001–1035 and 2001–2035 without 1004/2004, plus aseg codes), followed by five checks. Three stop the scan:
- The output grid must be 256³ with FreeSurfer's conformed axes within $10^{-4}$.
- Brainchop's conformed centre must lie within 0.1 mm of Planum's sform placement. Because Brainchop prefers qform when `qform_code > sform_code` while Planum follows nibabel's sform preference, any header whose qform and sform disagree by more than 0.1 mm at any corner is refused before segmentation.
- Labels must contain cerebral white matter (2, 41), cortex in both hemispheres, and at least half of MindSnap's 103 foreground classes.

Two checks open the scan with a caution on **Statistics**:
- Any labelled voxel touching the edge of the acquired field of view or conformed grid flags a cropped head.
- The median conformed intensity in cerebral white matter divided by cortical grey matter (`whiteToCortex`) flags weak T1 contrast [below 1.15](#contrast).

#### The T1 on the labels' grid

`resample` (`conform.ts`) samples the acquired volume at each conformed voxel centre by trilinear interpolation (`cval = 0`, non-finite voxels treated as 0). `toBytes` linearly scales signal above the scan's background floor so median cerebral white matter reads 144 (matching CDMD `sub_013`'s `orig.mgz`), clamping to 0–255. The floor is the 1st percentile of finite voxels (`scanFloor`). When the floor sits within 1% of white-matter signal below 0 and below half of white matter, the scan is treated as a magnitude image with zero (or its minimum if positive) as no signal; otherwise the floor is subtracted so constant intensity offsets have no effect. A scan whose white matter is not brighter than its floor is refused. If an offset scan contains NaN voxels, **Statistics** cautions that the background may be hidden. No bias-field correction is performed.

#### FreeSurfer licence

TopoFit and the WebAssembly registration tools are FreeSurfer software requiring each user's free [FreeSurfer licence](https://surfer.nmr.mgh.harvard.edu/registration.html). The reader loads `license.txt` once; `mris_curvature` verifies it via FreeSurfer's own `chklc` check (files with fewer than four values are refused beforehand). Accepted licences stay in browser `localStorage` (`planum.freesurfer-licence`) until removed and are never uploaded. Without a licence, no FreeSurfer code runs and the cortex is meshed from MindSnap's labels.

#### Cortical surfaces

With WebGPU and a licence, `fitSurfaces` (`topofit/surfaces.ts`) ports `deepsurfer`'s TopoFit pipeline:
1. Reorient conformed bytes to 2 mm RAS (128³), shift minimum to 0, divide by the 0.99 quantile and clip to 0–1.
2. Run `align.onnx` to predict 12 weighted landmarks per hemisphere and fit a weighted least-squares affine from the template to the scan.
3. Crop each hemisphere on the 1 mm grid from the transformed template hull padded by (14, 14, 12) voxels (rounded to multiples of 16; right hemisphere mirrored) and scale to 0–1.
4. Run `topofit.onnx` to deform the 120-triangle icosahedral template through six subdivisions to 245,762 vertices and 491,520 triangles for both the white and pial surfaces in surface RAS millimetres.

`scripts/prepare_scan_topofit.py` rewrites unsupported WebGPU operators (edge convolutions, mesh pooling, grid sampling, 3D convolutions) and exports ONNX graphs only when outputs match native `deepsurfer` within 0.001 mm (actual error on CDMD `sub_013` < 0.0003 mm). Sessions run sequentially with `maxNumPendingDispatches = 1` to avoid GPU timeout resets on integrated graphics without altering numerical output.

Each fitted vertex takes the first same-hemisphere cortical code sampled along its white-to-pial segment at depths 0.5, 0.25, 0.75, 0 and 1 (unlabelled vertices form the medial wall). Triangles take their majority corner label, and `limitJunctions` enforces at most three parcels meeting per vertex. If more than 15% of a hemisphere's pial area finds no MindSnap parcel (a heuristic bound), **Statistics** warns that fitted surfaces and labels disagree.

Cortical thickness (`thickness.ts`) implements FreeSurfer's rule (Fischl & Dale, 2000, [doi:10.1073/pnas.200033797](https://doi.org/10.1073/pnas.200033797)): at each vertex, the mean of the white-to-nearest-pial and pial-to-nearest-white distances (each capped at 5 mm), restricted to vertices on the opposing surface with agreeing pial normal and outward displacement. Searching all vertices rather than FreeSurfer's 20-edge neighbourhood matched native `mris_place_surface --thickness` at 99.95–99.99% of vertices (mean difference < 0.0001 mm), whereas raw paired vertex distance overestimated regional means by 0.47–0.62 mm. Vertices without a MindSnap parcel are unmeasured; regions with fewer than half of their vertices measured receive no mean. Thickness is stored as `uint8` over 0–5 mm, with the colour key spanning the 1st–99th percentiles.

Without WebGPU, without a licence, or if TopoFit fails, `marchedCortex` extracts smoothed marching-cubes surfaces from MindSnap's labels at 1 mm voxel resolution (sampling T1 1.25 mm inward along the normal, keeping hemisphere boundaries separate) with no cortical morphometry.

#### Registration to fsaverage

For fitted surfaces, FreeSurfer 8.2's WebAssembly tools (`register/chain.ts`, compiled with Emscripten 7.0.1 via `scripts/scan-tools/`) register each hemisphere in parallel to FreeSurfer's folding atlas: `mris_remesh --edge-len 0.9` (~95,000 vertices; mean reached edge 1.05 mm on AOMIC left, coarser than `recon-all`'s ~0.9 mm), followed by `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register -nsurfaces 2 -tol 2`. Using `-nsurfaces 2 -tol 2` halves runtime relative to `recon-all`'s defaults at a cost of 0.2–1.0 percentage points in atlas agreement (median sphere distance 1.60–1.87 mm vs 1.46–1.63 mm on AOMIC and `bert`). The 0.9 mm target edge length was selected on AOMIC and `bert` among 1.1, 1.0, 0.9 and 0.75 mm so all five atlases reach ≥ 90% of FastSurfer's agreement with FreeSurfer.

`carrySphere` transfers `sphere.reg` back to TopoFit's 245,762 vertices via closest point on the remeshed surface, and reads Destrieux, HCP-MMP, Julich-Brain and Schaefer at the nearest `fsaverage` vertex. Registration quality is tracked from `mris_sphere`'s final distance error and inward-facing triangle count on the remeshed `sphere.reg` (note that transferring to TopoFit's denser mesh can introduce folds — 145 left and 227 right of 491,520 on AOMIC — which do not affect nearest-vertex atlas lookup). **Statistics** flags registrations exceeding the test scans' maximum distance error by > 0.5 percentage points (above 20.07% left, 19.99% right) or leaving any fold on the remeshed sphere. If registration fails, the scan stays open on Desikan-Killiany with **Try again**.

#### Sulcal depth

Subject folders read `surf/?h.sulc` directly. Because `mris_inflate`'s sulcal depth scales with mesh density (the 0.9 mm registration mesh ran 7–9% too deep against FreeSurfer), each browser registration worker remeshes the fitted white surface separately at 0.75 mm target edge length (~141,000 vertices, close to `recon-all`), runs `mris_smooth -n 3 -nw` and `mris_inflate`, and transfers the depth in millimetres back to TopoFit's vertices (`carryValues`). Values are normalised across both hemispheres' range in `manifest.json`; label-meshed cortices carry no sulcal depth.

#### Fold shading

Like published anatomies ([dissection and display](dissection-and-display.md#cortical-openness)), each scan's pial surface is shaded by cortical openness: 256 Fibonacci-lattice rays cast to 10 mm from 0.01 mm along each angle-weighted vertex normal (`occlusion.ts`), distributed deterministically across up to eight workers. Subject folders and label-meshed scans are shaded before opening; a T1 undergoing registration opens unshaded (avoiding a ~6 s delay on TopoFit's 491,524 vertices) and is shaded when rebuilt with its registered atlases.

### Structures and cerebellar lobules

#### Structures and volumes

`mesh.ts` ports `brain_model/surfaces/geometry.py` ([internal anatomy](internal-anatomy.md#method)): marching cubes at 0.5 on each padded label mask, 16 iterations of Taubin smoothing bounded to 0.6 voxels, and pull-back whenever the surface crosses a voxel centre. For browser-segmented T1 scans, structure volumes are 1 mm³ voxel counts (partial-volume correction on MindSnap's labels [failed its gate](#structure-volumes-corrected-for-partial-volume)).

For subject folders holding `mri/aseg.mgz` and `mri/norm.mgz`, `partialVolumes` ports FreeSurfer 8.2's `mri_segstats --pv` (`MRIvoxelsInLabelWithPartialVolumeEffects`): interior voxels count whole, while boundary voxels split between their label and the most frequent 26-neighbour in a $15^3$ window whose local mean intensity brackets the voxel's intensity, in single precision rounded to tenths (`aseg.stats`' `Volume_mm3`). FastSurfer subject folders (detected by `?h.aparc.DKTatlas.mapped.annot`) also use `mri_segstats --pv` on their `aseg.mgz` and `norm.mgz`; **Statistics** notes that FastSurfer's own `segstats.py` produces slightly different values (median 0.6–0.9%, up to 9.0% in inferior lateral ventricles across three test folders).

#### CerebNet lobules from the subject folder

When a FastSurfer folder includes `mri/cerebellum.CerebNet.nii.gz` on the grid of `aparc+aseg.mgz` with only background (0) and CerebNet's 27 codes (25 lobules and bilateral cerebellar white matter; [Faber et al., 2022](../reference/references.md#reference-datasets-and-tools)), Planum meshes each code on a second internal-anatomy level (**Internal anatomy** › **CerebNet lobules**), drawing all other aseg structures except cerebellar white matter and cortex (7, 8, 46, 47). Names and colours follow FreeSurfer 8.2's `FreeSurferColorLUT.txt` and CDMD's lobule names; voxel counts appear under **Cerebellum** in **Statistics** and under atlas `subregions` in CSV exports.

#### CerebNet lobules run in the browser

On WebGPU-capable browsers, a separate worker runs FastSurfer v2.6.0's CerebNet ONNX models (`cerebnet/cerebnet.ts`) after the initial view opens (never if TopoFit failed, because `onnxruntime-web` 1.31.1 blocks subsequent WebGPU sessions on a failed thread):
1. Centre a 128³ crop on the largest 26-connected component of MindSnap's cerebellar labels (7, 8, 46, 47).
2. Run axial, coronal and sagittal networks sequentially on 7-slice min–max normalised stacks (16 slices per batch), verifying each ONNX file's SHA-256 first.
3. Combine logits with weights 0.4, 0.4 and 0.2 (splitting the sagittal network's 17 bilateral classes across 28 labels) and take the argmax FreeSurfer code.

Lobules are omitted — leaving the scan open on aseg — without WebGPU, on download/SHA-256/device failure, if MindSnap labels no cerebellum, or if any cerebellar voxel lies within 5 mm of the acquired scan edge (kept conservatively even where lobules agreed on mildly cropped copies; [cut field of view](#cerebnet-lobules-on-a-cut-field-of-view)).

### Morphometry and quality measures

#### Global and regional volumes

`volumes.ts` implements FreeSurfer 8.2's `mri_brainvol_stats` (`ComputeBrainVolumeStats2`, `KeepCSF = 1`) on 1 mm³ voxels, without partial-volume correction:

| Measure | Definition |
| :--- | :--- |
| `BrainSegVol` | Voxels in `ASegStatsLUT.txt`, excluding brainstem (16) and optic chiasm (85) |
| `BrainSegVolNotVent` | `BrainSegVol` minus ventricles (4, 5, 14, 15, 43, 44, 72), choroid plexus (31, 63) and CSF (24) |
| `lhCortexVol`, `rhCortexVol` | Volume enclosed by pial surface minus white surface (`MRISvolumeInSurf`); sum is `CortexVol` |
| `lhCerebralWhiteMatterVol`, `rhCerebralWhiteMatterVol` | Cerebral white matter (2, 41), non-hypointense lesions (78, 79), hypointensities (77) lateralised by MNI305 $x$ via `talairach.xfm`, and half the callosum (251–255); sum is `CerebralWhiteMatterVol` |
| `SubCortGrayVol` | Bilateral thalamus, caudate, putamen, pallidum, hippocampus, amygdala, accumbens and ventral diencephalon |
| `TotalGrayVol` | `SubCortGrayVol` + `CortexVol` + cerebellar cortex (8, 47) |
| `SupraTentorialVol` | `BrainSegVol` minus cerebellum (7, 8, 46, 47) |
| `EstimatedTotalIntraCranialVol` | $1948.106\ \text{cm}^3 / \det(A_{\text{talairach}})$ (`MRIestimateTIV`) when `talairach.xfm` is present |

In FreeSurfer 8.2's aseg, label 24 holds the CSF outside the ventricles: 281 cm³ of CDMD's 1,187 cm³ `BrainSegVol` (`aseg.stats`). The panel therefore names `BrainSegVol` **Brain segmentation, with ventricles and CSF** and `BrainSegVolNotVent` **Brain without ventricles or CSF**.

Regional `GrayVol` follows `mris_anatomical_stats -no-th3`: each triangle's mean corner thickness times its mean white/pial area, split equally to its three vertices and summed per region.

FreeSurfer 8+ subject folders report every global measure and regional `GrayVol` across all atlases (folders without `talairach.xfm` omit eTIV and lateralised white matter if label 77 occurs; folders earlier than 8.0 omit cortical and total grey volumes). Browser-segmented T1 scans report only measures that stayed within 5% of FreeSurfer on three test heads ([validation](#global-volumes-and-grayvol)): `BrainSegVolNotVent`, `CerebralWhiteMatterVol` (and sides), and when fitted, `CortexVol` (and sides) and `TotalGrayVol`. `BrainSegVol`, `SupraTentorialVol` (MindSnap omits extracerebral CSF), `SubCortGrayVol`, regional `GrayVol` and eTIV are omitted for T1 scans.

#### Curvature

`curvature.ts` ports FreeSurfer 8.2's `MRIScomputeSecondFundamentalForm` on `?h.white` over two-edge vertex neighbourhoods: a local quadratic $z = Au^2 + 2Buv + Cv^2$ fitted by least squares (falling back to extreme height-over-squared-distance ratios when condition number $\ge 500{,}000$) yields principal curvatures $k_1, k_2$ (eigenvalues of $2\begin{bmatrix}A & B \\ B & C\end{bmatrix}$, $\lvert k_1\rvert \ge \lvert k_2\rvert$), mean curvature $H = (k_1+k_2)/2$ (negative on gyri, positive in sulci) and Gaussian curvature $K = k_1 k_2$.

Per-region `aparc.stats` columns are `NumVert`, white `SurfArea`, area-weighted means of $|H|$ (`MeanCurv`, mm⁻¹) and $|K|$ (`GausCurv`, mm⁻²), `FoldInd` ($\sum \text{area}\cdot|k_1|(|k_1|-|k_2|)/4\pi$) and `CurvInd` ($\sum_{K>0}\text{area}\cdot K/4\pi$). FreeSurfer 8+ subject folders report all six columns; pre-8.0 folders report `NumVert` and `SurfArea`; browser-fitted T1 scans report `SurfArea` alone because on TopoFit's denser mesh vertex counts differ by 78–83%, mean and Gaussian curvature by 45–54%, and `FoldInd` and `CurvInd` by 9–17% ([validation](#curvature-and-the-other-aparcstats-columns)).

#### Quality measures

`quality.ts` computes five ungraded FreeSurfer 8.2 reconstruction quality metrics:

| Measure | Definition | Subject folder | Browser T1 |
| :--- | :--- | :--- | :--- |
| Grey–white contrast (`pctsurfcon`) | $100(W - G)/((W + G)/2)$ along white vertex normals: $W$ 1 mm inward, $G$ 0.3× thickness outward, sampled trilinearly on the acquired scan | Read from `?h.w-g.pct.mgh` | Computed above the [scan's floor](#the-t1-on-the-labels-grid) on TopoFit surfaces (measured vertices only) |
| Grey/white and grey/CSF CNR (`mri_cnr`) | $(G-W)^2/(\sigma_G^2+\sigma_W^2)$ and $(G-C)^2/(\sigma_G^2+\sigma_C^2)$ across white/pial vertices, 1 mm inward ($W$) and 1 mm outward ($C$) | Computed on `orig.mgz` | Omitted (> 20% off FreeSurfer on test heads) |
| White-matter SNR (`wm-anat-snr`) | Mean / sample SD of `norm.mgz` inside 3× eroded white matter (26-neighbourhood) | Computed on `norm.mgz` | Omitted (> 20% off FreeSurfer on test heads) |
| Euler number (`mris_euler_number`) | $V - E + F$ of `?h.orig.nofix` ($2 - 2g$ for $g$ handles) | Computed from `?h.orig.nofix` | None (TopoFit has fixed topology) |
| Topological defects | Count of distinct labels in `?h.defect_labels` (`defects to be corrected`) | Read from `?h.defect_labels` | None |

Missing optional files on a subject folder omit only their corresponding metric and are named in **Statistics**.

### Group layers, coordinate spaces and tracts

#### Group tables

Nine region-keyed group tables from the default anatomy carry onto a reader's scan (`tables.ts`), filtered to the regions drawn:

| Table | Rows | Available on a scan |
| :--- | :--- | :--- |
| CAB-NP networks ([functional networks](functional-networks.md)) | HCP-MMP areas | Registered / subject folder |
| [Functional divisions](functional-divisions.md) | HCP-MMP areas | Registered / subject folder |
| Term search ([functions](functions.md)) | HCP-MMP and aseg (plus other atlases) | Registered / subject folder |
| [Receptor fingerprints](receptor-fingerprints.md) | Julich-Brain areas and 4 aseg structures | Structures always; cortex once registered |
| [Stimulation responses](stimulation-responses.md), Lyu et al. | Destrieux parcels and 12 aseg structures | Structures always; cortex once registered |
| [Stimulation responses](stimulation-responses.md), F-TRACT | Julich-Brain areas (centroid distances recomputed on the scan to 0.1 mm) | Registered / subject folder |
| [Functional connectivity](functional-connectivity.md) | Julich-Brain areas | Registered / subject folder |
| Network matrix ([functional networks](functional-networks.md)) | Schaefer 200 parcels by Yeo network | Registered / subject folder |
| [Cell density by layer](cortical-layers.md) | 12 Julich-Brain areas | Registered / subject folder |

#### Group maps

A registered scan or subject folder builds three per-vertex group maps from `fsaverage` (`group-maps.ts`), mirroring the Python compiler's rules:
- **Yeo 17 networks**: read from each vertex's Schaefer 17-network parcel name (`networks-17-<atlas>.field` and region histograms in `networks-17.json`).
- **Language network (LanA)**: nearest `fsaverage` vertex byte from `language.bin` (medial wall 0), with mid-thickness area summaries at 0.1, 0.25 and 0.5 overlap, left share, and nearest-vertex cortical voxel volume for Linked MRI.
- **Body map (HCP)**: nearest `fsaverage` vertex code from `body.bin` restricted to the scan's own Destrieux central strip, with strip/movement area summaries; a strip where any movement wins no vertex stops the build.

Browser builds do not rerun the published build's spatial sanity checks for language or body maps. The [visual field map is not carried](#group-maps-body-map-and-visual-field-omission).

#### Maps and coordinates on a scan

Any scan with surfaces offers **Add** › **Overlay** and **Coordinate** in its own scanner RAS space (for statistical maps or masks already aligned to the T1). Because the conformed grid preserves scanner axes, scanner point $\mathbf{p}$ maps to surface RAS $\mathbf{q} = \mathbf{p} - \mathbf{c}$ (FreeSurfer's `c_ras`), bounded by the labelled voxels widened by 4 mm. Overlays sample 10 depths between pial and white surfaces per vertex, resample volumes at 1 mm for cuts and Linked MRI, and report cluster peaks in scanner millimetres ([overlays](overlays.md)). Region tables and courses cut each parcel's ribbon solid from `ribbon-<atlas>.labels` (verified against the drawn parcels), and `cortex-<atlas>.vertices` links each parcel vertex directly to its native surface vertex. Label-meshed scans offer neither tool.

#### MNI152NLin2009cAsym on a subject folder

When a FreeSurfer 8.2 folder includes `mri/transforms/synthmorph.1.0mm.1.0mm/warp.to.mni152.1.0mm.1.0mm.nii.gz`, Planum reads (never computes) that warp and packs a 1.5 mm displacement field (`mni.ts`, `coordinates-mni152nlin2009casym.field`, 101 × 126 × 108 nodes over (−76, −112, −76) to (75, 76, 85) mm, 0.01 mm `int16` displacements). The file must be a 193 × 229 × 193 × 1 × 3 float32 NIfTI-1 vector volume (`intent_code` = 1006) on the template's 1 mm sform with filler matching the folder's voxel (0, 0, 0) outside FreeSurfer's crop. Nodes are kept where they land within 4 mm of `aparc+aseg.mgz` labelled voxels; one folded cell (non-positive Jacobian determinant) or < 98% hemisphere agreement refuses the space and records the reason in `warp_refused`. The 102 MB warp is inflated slice by slice. Coordinates map forward through the field; overlays invert it by Newton's method with step halving ([overlays](overlays.md#field-inversion)). Neither unstated MNI nor SPM12 is offered.

#### Tracts from a TractSeg folder

Because a structural scan holds no diffusion data, readers who ran [TractSeg](tracts.md) (Wasserthal et al., 2018) on the same subject's diffusion scan can add its output folder (recognised by `TOM_trackings` and `bundle_segmentations`, reading `.tck` or `.trk`) to an open scan via **Open another scan…** or **Add a folder…** (`tracts/build.ts`). Its trackings and masks must lie under one output folder, each path once: a parent of several TractSeg outputs is refused (`tracts/folder.ts`).

Up to 20,000 seeded mask voxels are rigidly fitted (6-DOF Nelder–Mead simplex from five pitches, −30° to 30°) to minimise mean distance to the scan's white-matter mask (cerebral white matter, deep grey inside the white surface, cerebellar white matter, brainstem, ventral diencephalon) using an exact Euclidean distance transform capped at 10 mm. Because loose masks can sit anywhere inside white matter at low cost, each fitted parameter is perturbed ±2° or ±2 mm and any folder whose minimum cost rise is below 0.02 mm is refused. The 31 catalogued bundles (bilateral AF, C, IFOF, ILF, UF, SLF I–III, CST, ATR; corpus callosum and segments 1–7; MCP and bilateral ICP) are transformed, trimmed to the brain mask (excluding CSF 24), resampled to 0.5 mm steps, stored as TrackVis files with provenance, and preserved across staged rebuilds and IndexedDB storage. Tract profiles and FA are not computed.

#### NextBrain from a FreeSurfer folder

NextBrain does not run in the browser. Readers who ran FreeSurfer 8.2's `mri_histo_atlas_segment_fireants` (Casamitjana et al., 2025; Puonti et al., 2026) on both sides of the same T1 can add its output folder to the open scan, by the same two routes (`nextbrain/folder.ts`). Planum reads four of its files: `seg.left.nii.gz`, `seg.right.nii.gz`, `lut.txt` and `SuperSynth/segmentation.mgz`. A folder that lacks one of them, holds two copies, or holds a label that is not NextBrain's is refused. Both hemisphere files must contain only finite label values. Zero denotes background.

The folder is first compared with the open scan. SuperSynth's labels and the scan's own are read at the same scanner RAS points, and the median Dice of 12 structures (thalamus, caudate, putamen, pallidum, hippocampus and amygdala of each side) must reach 0.75. This finds a folder from another scanner position. It does not always find another person's folder ([limits](#nextbrain-folder-check)).

The level is then built by the rules of the [published one](internal-anatomy.md), read from the same `config/model.yaml` (`nextbrain/build.ts`), with the differences given below. Both hemispheres are joined by nearest neighbour on one 0.4 mm grid. A voxel both label goes to the side whose own voxel centre is nearer, where the published level uses SuperSynth's MNI *x*. Right labels are offset by 10,000, and labels 352 and 310 are merged as 9001, the substantia nigra. Structures of at least 10 mm³ are meshed under the 0.6 mm smoothing cap. The layers of each hippocampal field are drawn as one solid (CA1, CA2–CA3, CA4 and the dentate gyrus), and cuts still show the layers. Cortical, white-matter and smaller labels appear on cuts only, which take the majority label of each 0.8 mm block. A label that wins no block appears on no cut (22 to 33 labels on the five brains [below](#nextbrain-folder-check)). The ventricles, callosum and cerebellum are the scan's own.

The fornix takes its shape from labels 821 and 822 of the folder's SuperSynth segmentation, because NextBrain's atlas holds too little of it (`nextbrain/shapes.ts`). On one hand-labelled post-mortem hemisphere, SuperSynth's fornix had a Dice of 0.67 and NextBrain's 0.25 ([Validation](internal-anatomy.md)). Both NextBrain labels must reach the 10 mm³ mesh cutoff. On each side the shape's largest piece must hold at least 80% of its area, at least 80% of NextBrain's label must lie within 1 mm of the shape, and at least half of the shape must lie within 1 mm of the label. If either side fails, or SuperSynth has no fornix there, both sides keep NextBrain's own label, and the sheet says so.

Other thin structures are drawn as they were segmented. The published brains replace a structure in pieces with the atlas's surface, fitted through NextBrain's registration, where that surface is accepted. FreeSurfer does not save that registration in the folder. A structure whose largest piece holds under 80% of its surface area carries a note that the gaps may come from the segmentation.

Except for the fornix's shape, these positions come from fitting an atlas of five donors to the scan, and borders inside the thalamus, hippocampus, amygdala, hypothalamus and brainstem come mostly from that atlas. The sheet of each region and the cut captions say that its position is estimated, and **About this data** names these borders. No NextBrain volume is given on the sheet, in **Statistics** or in the regions CSV, whose `position_basis` column reads `atlas_estimate`. The sheets also carry the published levels' notes on labels the simplified atlas misplaces or outlines differently from the published atlas (`nextbrain/notes.ts`). As on the published brains, a structure under 100 mm³ takes no value from a registered map. On any scan, deficit profiles and circuits say that their findings come from other people.

### Opening, storage, export and batch

#### Opening the anatomy

`scanFiles` (`files.ts`) builds the in-memory anatomy with gzipped volumes and SHA-256 records and mounts `anatomy=your-scan`. Scan processing code loads lazily off the initial page bundle. For browser T1s undergoing registration or CerebNet labelling, the first view opens immediately on Desikan-Killiany while subsequent builds are staged (`stageLocalFiles`) and swapped in once ready (waiting until any modal dialog closes or text input blurs). Subject folders open immediately on the drawable files while quality measures, curvature, parcel ribbon labels and the MNI warp compute in the background and complete in place without reloading the stage; fetches to **Statistics** or parcel solids wait for completion.

#### Keeping the scan in the browser

**Subject** › **Keep in this browser** stores the built in-memory files (not the raw input scan) in IndexedDB (`planum-kept-scan`) alongside a `localStorage` manifest (`planum.kept-scan`) recording file sizes, format version (`SCAN_FORMAT`) and a unique ID, also stored beside the files (`kept-files.ts`). A restore serves the files only while the note and the files carry the same ID, and Web Locks serialize keeping and restoring across tabs where the browser provides them. Only one scan is kept at a time; a scan kept during registration updates automatically when registration completes. On reload, files are verified by size and read back without recomputation. While a scan that is not the kept one is open, a `beforeunload` handler (`kept-scan.ts`) has the browser ask before the page reloads or closes, also after the reader switches to another subject. Scans kept under a format older than 4 or corrupted by browser storage eviction are removed with a notice, which asks the reader to open the scan again; failed writes, and a folder whose measures failed, leave any previously kept scan intact. On an Apple M5 (Chromium 156), saving and reopening AOMIC took 0.2 s / 0.5 s for a label-meshed scan (56 MB) and 0.6 s / 0.8 s for a registered scan (230 MB, avoiding a 278 s registration).

#### Exported files

**Statistics…** › **Download labels and surfaces (ZIP)** (or **Download labels (ZIP)** for label-meshed scans) generates a FreeSurfer-compatible subject folder (`<scan>-planum/`) in the browser (`export.ts`):

| File | Content |
| :--- | :--- |
| `mri/orig.mgz` | Conformed `uint8` T1 with scanner `c_ras` (for a folder, its own `orig.mgz` stripped of tags) |
| `mri/aparc+aseg.mindsnap.nii.gz` | MindSnap `uint16` labels (`NIFTI_INTENT_LABEL`) on the conformed grid (a folder exports `mri/aparc+aseg.mgz`) |
| `mri/cerebellum.CerebNet.nii.gz` | CerebNet lobule volume (`uint16` NIfTI-1) where present |
| `surf/?h.{white,pial,sphere.reg}` | FreeSurfer triangle meshes in surface RAS with volume geometry (`sphere.reg` once registered) |
| `surf/?h.{thickness,sulc,w-g.pct.mgh}` | Per-vertex thickness, sulcal depth (once registered), and grey–white contrast |
| `label/?h.<atlas>.annot`, `label/?h.cortex.label` | FreeSurfer annotations (`aparc`, `aparc.a2009s`, `HCPMMP1`, `JulichBrain3.1`, `Schaefer2018_400Parcels_7Networks_order`) and cortex label files (own files preserved on subject folders) |
| Carried folder files | Where present on a subject folder: `mri/transforms/talairach.xfm`, `mri/{aseg,norm}.mgz`, `surf/?h.{orig.nofix,defect_labels}`, and the SynthMorph warp (~45 MB), stripped of maker/host metadata |
| `stats/planum-statistics.csv` | Subject folders only (UTF-8, LF, period decimal): `scan,measure,atlas,hemisphere,region,source_name,source_code,value,unit` |
| `tracts/<bundle>.trk`, `tracts/{provenance,surface-space}.json` | Placed TractSeg bundles where added (not re-imported from archives; add the TractSeg folder again). A NextBrain level is not exported |
| `provenance.json`, `README.txt` | Machine-readable provenance (Planum version/commit, tools, weights SHA-256, matrix, timings, cautions, browser/GPU, `exported.sha256` file checksums) and plain-text summary |

#### What an archive names

FreeSurfer embeds command lines, hostnames, usernames and local file paths in MGH tags, `talairach.xfm` comments, surface headers and SynthMorph NIfTI extensions. Subject-folder archives strip all of those fields while preserving headers, grids, scan parameters, voxel values and mesh geometry (`withoutMaker`, `mghWithoutTags`). The archive still names the subject/file (in `README.txt`, `provenance.json` and CSV rows), browser/GPU adapter (in `provenance.json`), FreeSurfer's colour-table build path (inside annotations) and subject name (on line 1 of `cortex.label`). Verification is recorded under [Archive metadata stripping](#archive-metadata-stripping).

#### Reading an archive back

**Open your scan…** accepts a Planum `.zip` archive or its unpacked folder (`zip.ts`, `subject.ts`), checking CRC-32, rejecting encrypted/split/ZIP64 archives, and verifying every file listed in `exported.sha256` before opening (tampered or missing files stop the import; archives from schema v1 or without `provenance.json` are refused as outdated).

The archive reopens through the subject-folder pipeline using `provenance.json` without models, WebGPU or a licence: `orig.mgz` is not rescaled, `sphere.reg` transfers `fsaverage` atlases, CerebNet lobules and carried folder files restore all volumes, quality measures and MNI152NLin2009cAsym space, and **Statistics** recomputes all values from the geometry and volumes (never reading `planum-statistics.csv`). `provenance.json` is preserved verbatim so re-exporting retains the original run record.

#### Several scans

Selecting a FreeSurfer `SUBJECTS_DIR` measures all valid subject folders sequentially into one CSV (`batch.ts`), dropping each subject's 3D assets after computing its sheet and continuing past individual failures. Archives must be opened individually, nested ZIPs are ignored, and raw volumes alongside subjects (or multiple T1 volumes) are refused because T1 figures are estimates. Non-finite intensities/contrast, invalid codes, or invalid `talairach.xfm` fail only the affected subject.

`planum-statistics-<n>-scans.csv` uses one header, prefixing each measured subject with a `cortex` row (`source_name = subject`), each failure with a `failed` row, and each cancelled subject with a `cancelled` row. A `software` row gives the FreeSurfer or FastSurfer version that made a measured subject, and a `review` row marks one that **Statistics…** flags for a check. These rows leave `value` empty, so that pandas and R read the column as numbers. Nothing from a batch is kept in the browser.

## Display

### Opening and processing

**Subject** › **Open your scan…** offers **Choose a file…**, **Choose a folder…**, and page-wide drag-and-drop, with two status rows (segmentation; surfaces/registration with **Choose license.txt…**, **Get a free licence**, **Remove licence**, and WebGPU availability) and a collapsible **Inputs and processing** summary. A line under them says whom the T1 method was tested on and that a lesion is labelled as normal tissue or left out. For DICOM folders, **Choose the T1-weighted series** lists candidates when confirmation is needed.

During processing, the dialog renders sagittal, coronal and axial mid-brain planes (256 × 256 px, radiological coronal/axial, sagittal from left), updating progressively from the raw scan to MindSnap labels and TopoFit white/pial contours beside timed steps and a monotonic 0–99% progress bar. Closing the dialog moves progress into the masthead and **Subject** list, with **Show processing…** and **Cancel processing** always reachable and an unload warning active while processing runs. When registration or CerebNet runs in the background, the scan opens first on Desikan-Killiany and reloads in place with a notice once the staged atlases or lobules finish.

### Viewing the scan and layers

An open scan renders with the standard viewer tools: cortical atlases, aseg structures (and **CerebNet lobules** when available), label-capped [cuts](sections-and-cuts.md), [linked MRI](linked-mri.md) on the subject's T1 (with **Surface outlines** enabled on fitted and folder scans), fold openness shading, **Cortical thickness** (fitted/folder), and **Sulcal depth** (registered/folder). The **Subject** menu identifies the source (fitted, label-meshed, subject folder, or reopened archive) and browser persistence status.

Registered scans and subject folders unlock all nine [group tables](#group-tables) and three [group maps](#group-maps) (**Yeo 17 networks**, **Language network**, **Body map**). On scans with surfaces, **Add** › **Overlay** and **Coordinate** operate in the scan's own scanner RAS space (with **Space** adding **MNI152NLin2009cAsym** when a FreeSurfer 8.2 SynthMorph warp is valid, naming any refused warp in popovers and **Provenance**). Scans lack the teaching level, arousal nuclei and spinal cord, and NextBrain until [its folder](#nextbrain-from-a-freesurfer-folder) is added; **Tracts** shows CDMD `sub_013` as a reference until a [TractSeg folder](#tracts-from-a-tractseg-folder) is added, and deficits or circuits requiring unlabelled structures stay on CDMD `sub_013`.

### Statistics sheet and exports

**Subject** flags quality warnings beside **Statistics…**, and a separate notice flags registrations outside the tested range. **Subject** › **Statistics…** identifies whether figures are T1 estimates or subject-folder measurements, shows any input/quality cautions first (contrast < 1.15, unparcelled surface > 15%, voxel size > 1.5 mm, labels at field edge, hidden background, pre-FreeSurfer-8 version, or FastSurfer DKT mapping), then lists global volumes, structure volumes (noting partial-volume correction vs voxel counts and, for a T1, the structures that came out small in the [21 test scans](#agreement-with-freesurfer-on-21-public-scans) and that left–right differences are not to be read), CerebNet lobule volumes, hemisphere and regional surface/thickness/curvature tables, **Source** and timing details, and **Quality measures**.

Subject folders offer **Download CSV** (`<folder>-planum-statistics.csv`) with full `source_name`/`source_code` columns and FreeSurfer metric names; T1 scans omit CSV export. Both offer **Download labels and surfaces (ZIP)** (or **Download labels (ZIP)**), prompting readers to check file names and MRI for identifying information before sharing.

### Measuring a batch

Opening a `SUBJECTS_DIR` launches **Measuring your scans**, displaying overall progress, elapsed time, and each subject's status (**Waiting**, active step, **Measured** with detected software and warning flags, **Not measured** with reason, or **Cancelled**). When finished, **Measurements of your scans** offers **Download CSV**, **Open** beside any measured subject to view it in 3D, and **Choose other files**.

## Validation

CDMD `sub_013` informed the surface model and registration settings. AOMIC-PIOP1 `sub-0022` ([Snoek et al., 2021](../reference/references.md#reference-datasets-and-tools)) and FreeSurfer's `bert` were [held out for the initial comparison](#agreement-with-freesurfer-on-two-held-out-scans) and later informed the registration mesh. The [independent registration check](#a-scan-that-chose-no-part-of-the-route) used OpenNeuro `ds000117` `sub-01` and combined native and WebAssembly tools. On all three tested FreeSurfer 8.2 folders, the MNI152NLin2009cAsym coordinate approximation exceeded its prespecified 0.1 mm criterion (95th percentile discrepancy 0.137–0.146 mm). Every major addition was scored against prespecified acceptance criteria; features or metrics that failed their criteria were withheld and are documented below.

The [21 public scans](#agreement-with-freesurfer-on-21-public-scans) test the T1 method across ages and scanners, and [two scans with a tumour](#two-scans-with-a-tumour) show what it does with a lesion.

These benchmarks compare methods on specific scans; they do not establish anatomical accuracy or support clinical diagnosis.

| Area | Test data | Headline outcome |
| :--- | :--- | :--- |
| [Segmentation, surfaces and registration](#segmentation-surfaces-and-registration) | 21 public scans of adults aged 20 to 32 and 60 to 86, two scans with a tumour, CDMD `sub_013`, AOMIC `sub-0022`, `bert`, `ds000117` `sub-01`, MNI template | 21 scans: all met the criteria, 32-structure median Dice 0.858 (0.779–0.872), falling with age; accumbens and hippocampus small, asymmetry shifted. Three browser runs: median Dice 0.843–0.867, median volume difference −9.4% to −6.3%, pial area −5.0% to −2.8% vs FreeSurfer 8.2; all five registered atlases ≥ 90% of FastSurfer's agreement; sulcal depth r = 0.988–0.991; openness r ≥ 0.99997 |
| [Input formats and robustness](#input-formats-and-robustness) | MGH volumes, synthetic and clinical DICOM, tilted/coarse grids, 65 NIfTI variants, 9 non-head files, 28 contrast cases | Exact MGH and DICOM conversion (small MindSnap shifts from float-to-int rounding); contrast ratio ≥ 1.15 separates all 28 contrast cases (FA map unchecked); grid, resolution and edge sensitivities measured |
| [Subject folders and subregions](#subject-folders-and-subregions) | FreeSurfer 8.2 and FastSurfer 2.6 folders (`aomic`, `bert`, `ds000117`), FreeSurfer 5.2 `bert`, 14 folder variants | Vertices within 0.000004 mm, 100% own-annotation match, 4-subject CSV exact vs FreeSurfer stats; browser CerebNet median Dice 0.970–0.975 vs FastSurfer; `segment_subregions` and cerebellar fissures failed criteria and are omitted |
| [Morphometry and quality checks](#morphometry-and-quality-checks) | AOMIC `sub-0022`, `bert`, `ds000117` `sub-01` (folders and browser T1s) | Folders reproduce FreeSurfer 8.2 `aseg.stats` (45/45 partial-volume rows), `aparc.stats`, `MeanThickness`, curvature and quality metrics; browser T1s keep only metrics passing prespecified bounds |
| [Layers, spaces and tracts](#layers-spaces-and-tracts) | `aomic`, `bert`, `ds000117`, CDMD `sub_013`, Connectome 2.0 `sub-08`, CDMD `sub_001` | Group maps and body map match Python builds; visual field map failed (1/3 passed) and is omitted; scan-space overlays match nilearn within $1.0 \times 10^{-7}$ of range; MNI warp inversion fixed (r = 0.925–0.977), coordinate p95 = 0.137–0.146 mm; TractSeg rigid fit median 0.28–0.60 mm; NextBrain level has the published regions on CDMD, with up to 7 more structures in pieces |
| [Exports, archives, batch and resilience](#exports-archives-batch-and-resilience) | `bert`, AOMIC, `ds000117`, CDMD `sub_013`; fault-injection runs | Archives pass FreeSurfer 8.2, nibabel, pandas and R checks, strip maker/host metadata, and reopen byte-identical; 3-folder batch matches single-folder CSVs; injected fault and worker cleanup checks verified |
| [Tests](#tests) | Automated Vitest unit and browser suites | All listed test suites pass |

### Segmentation, surfaces and registration

#### Agreement with FreeSurfer on CDMD `sub_013`

CDMD `sub_013`'s conformed 8-bit T1 (`public/models/cdmd/mri.volume`) was opened in Chromium 156 on WebGPU and compared voxel for voxel against FreeSurfer 8.2's `aseg.volume` and `tissues-desikan.volume` via `scripts/scan-agreement.mjs` (Dice $2\,\lvert M \cap F \rvert / (\lvert M \rvert + \lvert F \rvert)$ over complete grids; 34 named parcels per hemisphere, excluding `unknown` and `corpuscallosum`; FreeSurfer volumes are voxel counts, not partial-volume-corrected `aseg.stats`):

| Structure | FreeSurfer L (mm³) | MindSnap L (mm³) | Dice L | FreeSurfer R (mm³) | MindSnap R (mm³) | Dice R |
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
| Cerebral white matter | 174,107 | 174,755 | 0.953 | 172,509 | 175,049 | 0.955 |
| Cerebral cortex, all parcels | 181,597 | 180,382 | 0.923 | 179,766 | 180,215 | 0.927 |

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

Across the 32 drawn structures, median Dice is 0.861 (range 0.635–0.943; lowest in sub-700 mm³ inferior lateral ventricles and accumbens), with 24 structures smaller in MindSnap (median difference −8.8%). Across the 68 Desikan-Killiany labels, median Dice is 0.802 (0.648–0.906). TopoFit white areas are 70,202 / 69,946 mm² (L/R) and pial areas are 83,024 / 82,791 mm² against FreeSurfer 8.2's 85,619 / 85,459 mm² (−3.0% / −3.1%); per-region pial area differs by a median of −3.5% (8.5% absolute; extremes +73% right rostral anterior cingulate to −41% right temporal pole). This scan informed the surface model and registration settings.

#### The scan as acquired

Opening CDMD `sub_013` directly from its original 1 mm LAS float64 T1 (rather than FreeSurfer's conformed volume) exercises browser conforming and intensity scaling (rows 2–4 predate the current `scan-agreement.mjs` scoring update; row 1 reproduces identically under the current script):

| Input | 32 structures, median Dice (range) | Smaller; median diff | Desikan-Killiany, median Dice (range) | Pial area vs FreeSurfer (L / R) |
| :--- | :--- | :--- | :--- | :--- |
| T1 as acquired (float64) | 0.861 (0.637–0.943) | 24/32; −8.5% | 0.803 (0.648–0.905) | −3.1% / −3.2% |
| Published copy (int16) | 0.861 (0.642–0.943) | 24/32; −8.7% | 0.803 (0.649–0.905) | −3.1% / −3.2% |
| FreeSurfer `orig.mgz` | 0.861 (0.641–0.943) | 24/32; −8.6% | 0.802 (0.647–0.906) | −3.0% / −3.1% |
| FreeSurfer `brain.mgz` (skull-stripped) | 0.856 (0.614–0.941) | 22/32; −5.7% | 0.788 (0.625–0.898) | −3.3% / −3.6% |

Conformed bytes from the acquired T1 correlated with `orig.mgz` at r = 1.0000 (mean difference 2.3/255), with volumes within −0.9% to +0.8% (median −0.1%) and surface areas within 0.1%. Skull-stripped `brain.mgz` differed by a median 3.6% absolute (−7.7% left hippocampus to +11.0% left cerebellar white matter).

#### Agreement with FreeSurfer on two held-out scans

AOMIC-PIOP1 `sub-0022` (`sub-0022_T1w.nii.gz`) and FreeSurfer's `bert` (`rawavg.mgz`) were opened in Chromium 156 on WebGPU and compared against FreeSurfer 8.2 `recon-all` (`aseg.mgz` and `aparc+aseg.mgz`). Browser MindSnap labels matched CLI Brainchop 1.1.7 on 98.9% of labelled voxels on both scans.

| Measure | CDMD `sub_013` | AOMIC `sub-0022` | `bert` |
| :--- | :--- | :--- | :--- |
| 32 structures, median Dice (range) | 0.861 (0.635–0.943) | 0.843 (0.549–0.936) | 0.867 (0.574–0.948) |
| Structures smaller in MindSnap | 24 of 32 | 21 of 32 | 22 of 32 |
| Median volume difference | −8.8% | −9.4% | −6.3% |
| 68 Desikan-Killiany labels, median Dice (range) | 0.802 (0.648–0.906) | 0.794 (0.618–0.855) | 0.796 (0.643–0.903) |
| Cerebral white matter Dice (L, R) | 0.953, 0.955 | 0.948, 0.949 | 0.949, 0.951 |
| Cerebral cortex Dice (L, R) | 0.923, 0.927 | 0.901, 0.898 | 0.912, 0.912 |
| White surface area vs FreeSurfer (L, R) | not compared | −3.3%, −4.0% | −2.0%, −2.2% |
| Pial surface area vs FreeSurfer (L, R) | −3.0%, −3.1% | −4.7%, −5.0% | −3.0%, −2.8% |
| Regional pial area diff (median / median abs.) | −3.5% / 8.5% | −3.8% / 8.4% | −4.1% / 9.7% |

Extremes in regional pial area reached +28% / −27% on AOMIC and +44% / +38% on `bert`. Measured from FreeSurfer vertices to TopoFit surfaces (native `dsurffe fit-cortex`, matching browser areas to the mm²):

| FreeSurfer vertices to TopoFit surface | AOMIC L | AOMIC R | `bert` L | `bert` R |
| :--- | ---: | ---: | ---: | ---: |
| White, median / 95th percentile (mm) | 0.10 / 0.48 | 0.10 / 0.54 | 0.13 / 0.53 | 0.13 / 0.51 |
| Pial, median / 95th percentile (mm) | 0.14 / 0.62 | 0.15 / 0.66 | 0.11 / 0.47 | 0.11 / 0.47 |

In the reverse direction, medians were 0.08–0.13 mm; by lobe (`lobesStrict`), 95th percentiles were 0.28–0.81 mm outside the insula and up to 3.85 mm in AOMIC's right insular white surface. Because MindSnap's training set is unpublished and TopoFit was trained to reproduce FreeSurfer, these figures measure agreement with FreeSurfer rather than anatomical ground truth.

#### Agreement with FreeSurfer on 21 public scans

This evaluation asked whether the T1 method agrees with FreeSurfer in older adults and on scanners of three makers. It was run on 13 December 2026. Every figure below comes from [`data/your-scan-evaluation.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/your-scan-evaluation.json), which lists each scan's participant number, age and scanner and its values for every surface, atlas and structure.

- **Scans.** 21 public T1-weighted scans at 3 T and 1 mm, of healthy adults aged 20 to 32 and 60 to 86 (12 women, 8 men, one with no sex recorded), all CC0: 14 from OpenNeuro `ds003592` (seven GE Discovery MR750, seven Siemens TimTrio; [Spreng et al., 2022](../reference/references.md#reference-datasets-and-tools)) and seven Philips scans from `ds004856` ([Park et al., 2025](../reference/references.md#reference-datasets-and-tools)). Each scanner gave the lowest participant numbers of each age band: two aged 18–39, two aged 60–69, two aged 70–79 and one aged 80 or over. No image was opened before the choice.
- **Method.** The command-line equivalents of the browser's steps ran once on each scan, with nothing retuned: Brainchop 1.1.7's MindSnap, TopoFit in FreeSurfer's native form, and the published registration tools under Node. In two other scans, the browser's MindSnap labels matched the command line's on 98.9% of labelled voxels. The reference is FreeSurfer 8.2's `recon-all`, and FastSurfer 2.6.0 on the same conformed scan is the comparison.
- **Criteria, set before any scan was downloaded.** Each white and pial surface lies within a mean symmetric distance of 0.5 mm of FreeSurfer's. For each atlas, vertex agreement and median Dice reach 0.9 of FastSurfer's, and HCP-MMP's median Dice reaches 0.70. Across the 32 structures, median Dice reaches 0.9 of FastSurfer's, and the absolute median volume difference exceeds FastSurfer's by at most 10 percentage points. The 10 points were set from the four scans already measured (CDMD `sub_013`, AOMIC `sub-0022`, `bert` and `ds000117` `sub-01`, −9.4% to −6.3%), so that criterion flags a scan that does worse than those.

All 21 scans met the four criteria, which rest on medians across structures and areas. Single structures did worse, as the third table shows. Median Dice across the 32 structures was 0.858 (0.779–0.872 per scan) against FastSurfer's 0.874 (0.818–0.893), with a lowest ratio of 0.909 at age 83. The median volume difference was −6.7% (−9.0% to −2.5%) against FastSurfer's −6.8% (−11.0% to +0.1%). FastSurfer matches FreeSurfer 8.2 poorly in the five segments of the corpus callosum, which raises the ratio. Without them the medians are 0.860 and 0.888, and the lowest ratio is 0.915.

**Age.** Agreement on the structures falls with age (Spearman ρ = −0.87):

| Age (scans) | 32 structures, median Dice, T1 route / FastSurfer | HCP-MMP, median Dice, T1 route / FastSurfer | Largest surface distance, median |
| :--- | ---: | ---: | ---: |
| 20–32 (6) | 0.864 / 0.882 | 0.89 / 0.94 | 0.19 mm |
| 60–68 (6) | 0.858 / 0.880 | 0.88 / 0.93 | 0.18 mm |
| 70–77 (6) | 0.837 / 0.871 | 0.88 / 0.93 | 0.22 mm |
| 80–86 (3) | 0.801 / 0.849 | 0.87 / 0.93 | 0.27 mm |

**Surfaces and atlases.** The median distance to FreeSurfer's surface was 0.17–0.19 mm on each of the four surfaces (FastSurfer 0.12 mm). The largest was 0.33 mm (FastSurfer 0.20 mm). HCP-MMP, Julich-Brain and Schaefer agreed with FreeSurfer less than FastSurfer's did in the typical scan:

| Atlas | Vertex agreement, T1 route / FastSurfer | Median Dice, T1 route / FastSurfer | Lowest Dice ratio |
| :--- | ---: | ---: | ---: |
| Desikan-Killiany | 0.923 / 0.929 | 0.921 / 0.931 | 0.98 |
| Destrieux | 0.818 / 0.829 | 0.821 / 0.829 | 0.97 |
| HCP-MMP | 0.874 / 0.924 | 0.882 / 0.931 | 0.92 |
| Julich-Brain | 0.890 / 0.933 | 0.860 / 0.921 | 0.91 |
| Schaefer | 0.884 / 0.928 | 0.894 / 0.939 | 0.92 |

**Structures.** Of the 672 pairs of scan and structure, 77 had a Dice under 0.9 of FastSurfer's: 49 of the 288 in adults aged 70 or over, and 28 of the 384 in the others. The lowest Dice was 0.39, for a left inferior lateral ventricle (FastSurfer 0.45). The next was 0.40, for the right caudate of `ds003592` `sub-272`, aged 77 (FastSurfer 0.78).

The accumbens was a median 26% smaller than FreeSurfer's on the left (5–49% over the scans) and 29% on the right (16–60%). The hippocampus was 11% smaller on the left and 10% on the right (2–16% on each side), and the putamen 14% and 7%. The left caudate was a median 18% smaller in the nine adults aged 70 or over and 10% in the others. In four of those nine it was 29–51% smaller, with a Dice of 0.52–0.74. In two of the four, aged 77 and 80, the right caudate was also 37% and 26% smaller, with a Dice of 0.40 and 0.65. Medians across the 21 scans:

| Structure | Dice, T1 route / FastSurfer | T1 route volume vs FreeSurfer (range) | FastSurfer volume | Scans below 0.9 × FastSurfer |
| :--- | ---: | ---: | ---: | ---: |
| Lateral ventricle, left | 0.91 / 0.92 | −10.8% (−32 to −3) | −8.6% | 1 |
| Lateral ventricle, right | 0.90 / 0.91 | −13.7% (−27 to −5) | −9.8% | 1 |
| Inferior lateral ventricle, left | 0.67 / 0.68 | −2.1% (−46 to +37) | −28.8% | 6 |
| Inferior lateral ventricle, right | 0.65 / 0.73 | +8.1% (−29 to +63) | −22.9% | 10 |
| Cerebellar white matter, left | 0.81 / 0.88 | +5.3% (−8 to +32) | −8.1% | 3 |
| Cerebellar white matter, right | 0.81 / 0.88 | +9.2% (−11 to +35) | −12.0% | 5 |
| Cerebellar cortex, left | 0.89 / 0.91 | −7.2% (−14 to −1) | +1.5% | 0 |
| Cerebellar cortex, right | 0.88 / 0.91 | −7.6% (−14 to −1) | +2.6% | 0 |
| Thalamus, left | 0.90 / 0.92 | −7.0% (−14 to +8) | +6.9% | 3 |
| Thalamus, right | 0.91 / 0.92 | +3.8% (−10 to +30) | +8.4% | 1 |
| Caudate, left | 0.87 / 0.91 | −11.1% (−51 to +1) | −12.3% | 7 |
| Caudate, right | 0.87 / 0.91 | −4.5% (−37 to +9) | −11.8% | 5 |
| Putamen, left | 0.88 / 0.88 | −14.3% (−21 to −5) | −11.3% | 0 |
| Putamen, right | 0.89 / 0.90 | −6.9% (−16 to +10) | −6.6% | 1 |
| Pallidum, left | 0.81 / 0.77 | −0.2% (−15 to +43) | +35.0% | 0 |
| Pallidum, right | 0.83 / 0.78 | −5.5% (−20 to +11) | +32.4% | 0 |
| Hippocampus, left | 0.88 / 0.90 | −10.6% (−16 to −2) | −1.8% | 0 |
| Hippocampus, right | 0.86 / 0.90 | −10.1% (−16 to −2) | −1.5% | 0 |
| Amygdala, left | 0.86 / 0.84 | −2.7% (−11 to +24) | −10.0% | 0 |
| Amygdala, right | 0.85 / 0.83 | −6.8% (−23 to +23) | −6.8% | 0 |
| Accumbens area, left | 0.62 / 0.73 | −26.5% (−49 to −5) | −29.5% | 11 |
| Accumbens area, right | 0.64 / 0.78 | −29.3% (−60 to −16) | −14.3% | 18 |
| Ventral diencephalon, left | 0.84 / 0.88 | +2.6% (−4 to +25) | +1.1% | 1 |
| Ventral diencephalon, right | 0.84 / 0.89 | +7.2% (0 to +24) | −1.0% | 0 |
| Third ventricle | 0.86 / 0.90 | −10.7% (−37 to +30) | +3.4% | 4 |
| Fourth ventricle | 0.83 / 0.87 | −7.0% (−25 to +7) | −18.7% | 0 |
| Brainstem | 0.94 / 0.93 | +5.1% (0 to +19) | −2.8% | 0 |
| Corpus callosum, posterior | 0.81 / 0.79 | +4.9% (−29 to +23) | −10.6% | 0 |
| Corpus callosum, mid-posterior | 0.74 / 0.40 | −4.5% (−26 to +44) | −68.9% | 0 |
| Corpus callosum, central | 0.68 / 0.36 | −24.8% (−49 to +29) | −51.8% | 0 |
| Corpus callosum, mid-anterior | 0.80 / 0.55 | +1.0% (−51 to +22) | +60.1% | 0 |
| Corpus callosum, anterior | 0.77 / 0.59 | −13.9% (−38 to +5) | −43.4% | 0 |

**Left–right differences.** Asymmetry is the left volume minus the right, as a percentage of their mean. Relative to the right, the left thalamus, putamen and caudate are each smaller than FreeSurfer's in 20 of 21 scans. Each median shift is larger than the median size of the asymmetry FreeSurfer measures there. Without regard to direction, the median shift is largest in the inferior lateral ventricle (13.8 points) and the accumbens (13.1), then the thalamus (11.5), the putamen (10.7), the pallidum (8.2) and the caudate (7.4). **Statistics**, **About this data** and the archive's `README.txt` therefore say not to read asymmetry from a T1's volumes. Medians, in percentage points for the shifts:

| Structure | FreeSurfer | T1 route | Median shift (scans shifted the same way) | FastSurfer's shift |
| :--- | ---: | ---: | ---: | ---: |
| Lateral ventricle | +2.3 | +3.4 | +2.5 (15/21) | +1.5 |
| Inferior lateral ventricle | −1.3 | −1.6 | +3.8 (13/21) | −8.5 |
| Cerebellar white matter | +0.2 | −2.4 | −1.7 (13/21) | +4.1 |
| Cerebellar cortex | −0.7 | +0.5 | +0.8 (13/21) | −1.7 |
| Thalamus | +5.4 | −2.5 | −11.5 (20/21) | −0.4 |
| Caudate | +0.2 | −8.1 | −7.4 (20/21) | −3.4 |
| Putamen | +4.2 | −6.4 | −10.7 (20/21) | −5.3 |
| Pallidum | −0.7 | +5.5 | +6.7 (18/21) | +0.5 |
| Hippocampus | +0.4 | −1.9 | −0.6 (13/21) | +0.4 |
| Amygdala | −1.6 | +4.3 | +5.0 (18/21) | −5.8 |
| Accumbens area | −2.4 | +0.7 | +7.7 (13/21) | −15.4 |
| Ventral diencephalon | −0.5 | −6.4 | −5.3 (19/21) | +0.9 |

**What this does not establish.** FreeSurfer is a method, not the anatomy. Nobody aged 33 to 59 was scanned, and three scans are of people aged 80 or over. No scan was made at 1.5 T or 7 T, with a contrast agent, or of a child or a patient. Neither dataset is in FastSurfer's training data, and whether MindSnap or TopoFit was trained on either is not known.

#### Two scans with a tumour

On 19 December 2026, two preoperative T1-weighted scans of OpenNeuro `ds001226` 5.0.1 (CC0; Siemens Trio, 3 T, no contrast agent; [Aerts et al., 2018](../reference/references.md#reference-datasets-and-tools)) were opened in the browser. The labels were counted inside the tumour masks the dataset distributes:

| Scan | Tumour | Labels inside the tumour mask |
| :--- | :--- | :--- |
| `sub-PAT16` | Anaplastic astrocytoma, grade II–III, right frontotemporal and insular, 45.4 cm³ | 42% unlabelled, 20% right insula; the rest orbitofrontal and temporal cortex, putamen, amygdala and white matter |
| `sub-PAT03` | Meningioma, grade I, right parietal, 85.2 cm³ | 46% right cerebral white matter, 18% unlabelled; the rest parietal and central cortex |

Both scans opened in 6–7 s without a refusal or a caution, and both fitted surfaces without one. The surfaces pass through the tumour: 9.3% (`sub-PAT03`) and 7.5% (`sub-PAT16`) of the right pial vertices lie inside its mask. Thickness there read 1.84 mm and 2.80 mm, against hemisphere means of 2.2–2.3 mm. The method labels a lesion as normal tissue or leaves it out, and nothing detects it. The dialog, **Statistics**, **About this data** and the archive's `README.txt` say so. Two scans show that this happens, not how often.

#### Agreement with FreeSurfer on the MNI template

Opening the scaled [MNI template](mni-template.md) T1 (0.9 mm, 193 × 229 × 193, int16; scored before the current `scan-agreement.mjs` update) against its FreeSurfer 8.2 reconstruction gave 32-structure median Dice 0.873 (0.578–0.951; 22/32 smaller, median −5.2%), Desikan-Killiany median Dice 0.822 (0.594–0.895), cerebral white matter Dice 0.933 / 0.931 (7% smaller in MindSnap), cortex Dice 0.899 / 0.895 (11% larger in MindSnap), and pial areas −1.3% / −2.0% (regional median −0.7%, median absolute 4.8%, range −22% to +19%).

#### Brainchop's own evaluation

In the [`brainchop-core` README](https://github.com/neuroneural/brainchop-core), Brainchop's authors report mean Dice 0.826 against manual labels on 11 Mindboggle-101 structures, 0.790 across six manually labelled cohorts, 2.26% scan–rescan volume difference on OASIS-TRT-20, and 0.729 on 5 mm slices. Planum has not independently reproduced these figures.

#### The registration route's test scans

On AOMIC `sub-0022` and `bert` (which selected the 0.9 mm remesh edge length), `scripts/prepare_scan_statistics.py` checks that all five atlases reach ≥ 90% of FastSurfer 2.6's vertex agreement and median Dice against FreeSurfer 8.2 (lowest ratio 0.94, Julich-Brain on `bert`; on CDMD `sub_013`, lowest ratio 0.93) and records the upper `mris_sphere` distance-error references (20.07% left, 19.99% right; 0 folds on remeshed spheres; repeat runs of `bert` differed by 0.11 points on the right):

| Atlas | Route median Dice (AOMIC, `bert`) | FastSurfer median Dice (AOMIC, `bert`) |
| :--- | ---: | ---: |
| Desikan-Killiany | 0.918, 0.921 | 0.933, 0.925 |
| Destrieux | 0.820, 0.827 | 0.834, 0.827 |
| HCP-MMP | 0.888, 0.887 | 0.935, 0.944 |
| Julich-Brain | 0.873, 0.873 | 0.927, 0.930 |
| Schaefer | 0.900, 0.901 | 0.943, 0.949 |

#### A scan that chose no part of the route

OpenNeuro `ds000117` `sub-01` ([Wakeman & Henson, 2015](https://doi.org/10.1038/sdata.2015.1), PMID 25977808; CC0; 3 T MPRAGE, 1 mm) was nominated before download and scored once with CLI MindSnap, native TopoFit and the WebAssembly registration chain under Node against FreeSurfer 8.2 and FastSurfer 2.6 (`recon-all` SynthSeg ran on CPU after a GPU stall):

| Atlas | Route vertex agreement | FastSurfer | Route median Dice | FastSurfer |
| :--- | ---: | ---: | ---: | ---: |
| Desikan-Killiany | 0.923 | 0.927 | 0.924 | 0.928 |
| Destrieux | 0.825 | 0.833 | 0.823 | 0.821 |
| HCP-MMP | 0.891 | 0.936 | 0.898 | 0.943 |
| Julich-Brain | 0.906 | 0.943 | 0.891 | 0.932 |
| Schaefer | 0.901 | 0.940 | 0.907 | 0.949 |

All five atlases exceeded 90% of FastSurfer's agreement; bidirectional mean surface distance to FreeSurfer was 0.16–0.18 mm (FastSurfer 0.11–0.13 mm; criterion ≤ 0.5 mm), and `mris_sphere` distance error was 18.55% left / 19.03% right (within threshold). Regional thickness also met both criteria across all five atlases ([cortical thickness below](#cortical-thickness)).

#### Sulcal depth and fold shading

- **Sulcal depth**: Across four subject folders, decoded parcel depths matched `?h.sulc` within 0.000002 mm. On three browser-fitted and registered T1s (`aomic`, `bert`, `ds000117`), the 0.9 mm registration mesh gave slopes 1.07–1.09 and left mean 0.23 mm on AOMIC (failing the 0.90–1.10 / ±0.2 mm criteria); the separate 0.75 mm remesh passed across all six hemispheres (r = 0.988–0.991, slope 0.976–0.994, mean −0.03 to 0.18 mm, median difference 0.39–0.47 mm; exported `?h.sulc` bit-identical).
- **Fold shading**: Across ten hemispheres (three folders, fitted T1 and label-meshed T1), browser ray-cast openness matched `cortical_openness` (trimesh/embree) with r ≥ 0.99997 (median difference $6 \times 10^{-9}$, 0–3 outlier vertices > 0.05) and was byte-identical across 1, 3, 8 and 10 workers. Casting on TopoFit's 491,524 vertices delayed initial opening by a median 6.1 s (failing the 6 s criterion), so fitted T1s defer shading to the registered rebuild. Label-meshed cortices have shallower sulci (mean openness 0.62 vs 0.46–0.48 on surfaces).

#### Time and the surface fit on two laptops

- **Windows 11, integrated AMD RDNA 2 GPU (Chromium 156)**: 16 consecutive runs of CDMD `sub_013`'s conformed T1 took 53–64 s each (8–10 s read/segment, 36–46 s fit, ~6 s build) with 16/16 fitting both hemispheres identically. Before `maxNumPendingDispatches = 1`, ~1 in 4 runs lost the GPU device (`DXGI_ERROR_DEVICE_HUNG`).
- **macOS, Apple M5 (Chromium 156)**: 10 runs of CDMD `sub_013`'s published T1 took 11.0–11.7 s each (~1.6 s read/segment, 7.3–8.1 s fit, ~2.0 s build; no measurable cost from single-dispatch submission). Full `fsaverage` registration added 4–5 min (298 s AOMIC, 225 s `bert`).

### Input formats and robustness

#### FreeSurfer volumes and DICOM series

- **MGH conversion**: `mghToNifti` reproduced nibabel's shape, voxel values and affine exactly across synthetic `.mgz`/`.mgh` volumes and four real FreeSurfer 8.2 `orig.mgz`/`rawavg.mgz` files (32–155 ms), giving identical CDMD volumes and surface areas to the last digit.
- **DICOM series**: On two synthetic classic MR series (original and 6°-tilted 1.2 × 1.1 × 1.1 mm) and a 4,533-file (2.99 GB, 11-series) clinical Siemens session, browser `dcm2niix` matched CLI `dcm2niix` v1.0.20250505 voxel for voxel and corners within 0.00003 mm (listing took 36 s cached; converting the 192-slice MPRAGE took 0.4 s). A third synthetic series, recoded by GDCM, converted identically across implicit VR, JPEG lossless, JPEG-LS, JPEG 2000 and RLE; deflated DICOM is refused. Converting CDMD's float64 scan to uint16 shifted 7/32 MindSnap volumes by > 1% (median 0.6%, max 2.8% left pallidum) due to MindSnap's sensitivity to sub-integer intensity rounding, not `dcm2niix`.

#### Tilted grids, coarser voxels and alternative encodings

Resampling CDMD `sub_013`'s conformed T1 onto a tilted RAS float32 grid (1.2 × 1.1 × 1.1 mm, turned 6° and 4°, shifted (3, −4, 5) mm) gave 32-structure volumes within median +0.3% (2.1% absolute, max +8.0%), white area −3.3% / −3.1%, and pial area −4.4% / −4.7%. Block-averaging CDMD `sub_013`'s T1 as acquired (scored before the current `scan-agreement.mjs` update) showed that a half-voxel grid shift alone lowered agreement nearly as much as 2 mm resampling:

| Input | 32 structures, median Dice (range) | Desikan-Killiany, median Dice (range) | Pial area vs FreeSurfer (L / R) | Area vs 1 mm scan (white / pial) |
| :--- | :--- | :--- | :--- | :--- |
| 1 mm, as acquired | 0.861 (0.637–0.943) | 0.803 (0.648–0.905) | −3.1% / −3.2% | — |
| 1 mm, grid shifted half a voxel | 0.823 (0.539–0.914) | 0.704 (0.584–0.798) | −6.5% / −6.7% | −2.4%, −2.3% / −3.6%, −3.6% |
| 2 mm blocks | 0.815 (0.514–0.911) | 0.689 (0.574–0.787) | −11.1% / −11.1% | −6.1%, −6.2% / −8.3%, −8.2% |
| 1 × 1 × 5 mm slices | 0.812 (0.417–0.932) | 0.697 (0.538–0.825) | −9.5% / −10.7% | −11.1%, −11.3% / −6.6%, −7.7% |

(other-encodings-of-the-same-scan)=
Across 65 additional nibabel encodings of CDMD `sub_013` (different types, byte orders, slopes/intercepts, axis orders, oblique resamplings, intensity offsets/MP2RAGE ranges, NaN backgrounds, bias fields, noise, cropped planes, and malformed headers):
- 24 encoding/slope variants matched the plain copy to the last digit (shifted origin areas within 0.46 mm²); 6 axis-order permutations stayed within median 0.18–0.24% volume and 0.39% area.
- 6 oblique/anisotropic resamplings stayed within median 0.33–0.98% volume and 1.67% area; 20°-tilted headers shifted volumes by median 2.26–3.75% (up to 24.4% in a pallidum).
- Intensity-offset and NaN-background scans matched the plain copy's conformed bytes via `scanFloor` (Brainchop's internal conforming still differed by median 0.42%, up to 2.10% on shifted float32 `bert`).
- Unreadable variants (multi-member gzip, missing sform/qform, NIfTI-2, `.hdr`/`.img` pairs, 4D series, > $2^{25}$ voxels, conflicting qform/sform) were refused with specific messages.
- **Unresolved edge case**: placing the head at the top of a 320 mm field of view caused Brainchop's centred 256 mm crop to cut the top 5 mm of cortex (15–17% less labelled cortex), while MindSnap left the outer 4 planes empty so the edge caution did not fire (the >15% unparcelled caution did fire).

#### Non-head inputs and contrast

Nine non-head files were tested before single-slice and NIfTI intent checks were added: synthetic z-maps and shuffled noise were refused outright; a uniform ball, contrast-inverted T1, `aseg.mgz`, `ribbon.mgz`, and a half-brain opened with the >15% unparcelled warning (17.6–100% unparcelled); an upper-head crop and a 1 mm fractional anisotropy (FA) map opened without warning (the FA map reached 32-structure median Dice 0.725 and contrast ratio 2.44).

(contrast)=
The white-to-cortex intensity threshold of 1.15 separated all 28 tested contrast files with no value between 1.11 and 1.26:

| Files | Count | White-to-cortex ratio | Cautioned |
| :--- | ---: | :--- | :--- |
| T1-weighted scans (CDMD variants, AOMIC, `bert`, `ds000117`) | 7 | 1.31–1.76 | None |
| MNI template | 1 | 1.26 | No |
| Coarse/shifted CDMD T1 copies | 3 | 1.46–1.52 | None |
| Synthetic T1 (SuperSynth, 5 heads) | 5 | 1.40–1.60 | None |
| Synthetic T2 (SuperSynth, 5 heads) | 5 | 0.99–1.11 | All |
| Synthetic FLAIR (SuperSynth, 5 heads) | 5 | 1.03–1.08 | All |
| Contrast-inverted CDMD T1; skull-stripped b0 (JHU) | 2 | 0.95; 1.01 | All |

### Subject folders and subregions

#### A FreeSurfer subject folder

In browser checks on four FreeSurfer 8.2 folders (CDMD `sub_013`, AOMIC `sub-0022`, `bert`, `ds000117` `sub-01`) and FastSurfer 2.6 AOMIC:
- Exported CSVs matched `aseg.stats` across all 32 corrected structures at printed precision, matched `?h.aparc.stats` and `?h.aparc.a2009s.stats` (`NumVert`, `ThickAvg`, `ThickStd`) across all 216 regions per subject, and agreed across all 12 global volumes within 0.089 mm³.
- Vertices matched nibabel within 0.000004 mm with identical triangles; label volumes and own annotations (`aparc`, `aparc.a2009s`) matched 100%; carried `fsaverage` atlases matched float64 Python references on 100% of vertices; folders opened in 7.7–8.0 s without WebGPU, models or a licence.
- Default FastSurfer folders (without `--fsaparc`) opened with 62 Desikan-Killiany (DKT-mapped) regions; Destrieux carried from `fsaverage` agreed with the omitted subject annotation at 82.8–84.5% of labelled vertices across three heads.

#### Earlier FreeSurfer versions

Testing FreeSurfer 5.2.0 `bert` against both FreeSurfer 8.2 reruns and its original 5.2 stats files showed exact agreement with 8.2 across vertices (≤ 0.000004 mm), annotations (100%), thickness, `NumVert`, `SurfArea`, `GrayVol`, global volumes, and quality metrics. Against the folder's own 5.2 stats files, `MeanCurv` (median 10%, max 54%), `GausCurv` (43%, 98%), `FoldInd` (19%, 100%), `CurvInd` (44%, 98%), `CortexVol` (+1.48–1.57%, because 5.2's pial/white surfaces sit ~1.0 mm apart off the cortex label vs 0.002 mm in 8.2) and `TotalGrayVol` (+1.14%) exceeded 1% and are therefore omitted on folders stamped earlier than FreeSurfer 8 (or unstamped), while measures within 1% (`CerebralWhiteMatterVol`, `SupraTentorialVol`, `BrainSegVol`, `BrainSegVolNotVent`, `SubCortGrayVol`, eTIV) are kept with a version notice.

Across 14 folder variants, FastSurfer `--seg_only` is refused for missing `surf/lh.white`, `-hires` (320³, 0.8 mm) is refused after reading `aparc+aseg.mgz` alone, missing required files (`rh.aparc.a2009s.annot` alone, `lh.sulc`) are refused by name, and folders lacking `stats/`, `talairach.xfm`, SynthMorph warp, `scripts/`, or `recon-all.done` open cleanly (note: `fsaverage_sym` took 201 s to build for an undetermined cause).

#### CerebNet lobules and omitted subregions

- **From FastSurfer folders**: Across AOMIC, `bert` and `ds000117`, all 27 codes matched `mri_segstats` voxel counts and names exactly, smoothed mesh vertices stayed within 0.441 mm of label boundaries with every voxel centre on its correct side, invalid files were refused naming `mri/cerebellum.CerebNet.nii.gz`, and folders without CerebNet built byte-identically.
- **In the browser**: Across the same three heads on WebGPU, browser ONNX outputs matched the reference port voxel for voxel and agreed with FastSurfer 2.6's file at median Dice 0.970–0.975 (lowest lobule 0.935–0.948, cerebellar outline 0.907–0.925, median volume difference 0.6–0.8%, max 2.3–6.9%), staging in 7.2–8.7 s after the first view. Missing WebGPU, altered model bytes, destroyed GPU devices and cropped scans each left the scan open on aseg with the specific cause.

(cerebnet-lobules-on-a-cut-field-of-view)=
- **Cut field of view**: Cropping AOMIC below at seven levels confirmed the 5 mm edge rule catches every failing crop while also rejecting two borderline passing crops:

| Last acquired plane | Distance to cerebellum | Refused | Lowest lobule Dice | Meets accuracy marks |
| :--- | :--- | :--- | ---: | :--- |
| 21 / 11 / 5 mm below | 23 / 13 / 7 mm | No | 0.943 / 0.934 / 0.927 | Yes |
| 1 mm below / 5 mm into cerebellum | 3 / 2 mm | Yes | 0.923 / 0.819 | Yes |
| 11 / 23 mm into cerebellum | 2 / 0 mm | Yes | 0.483 / 0 | No |

- **Cerebellar fissures not opened**: Opening cerebellar fissures on raw `orig.mgz` rather than bias-corrected `brain.mgz` fell to Dice 0.62 on AOMIC (below the 0.80 criterion; 6.9% vs 3.1% opened), so scan cerebella are drawn whole.

(segment-subregions-files-not-carried)=
(segment_subregions-files-not-carried)=
- **`segment_subregions` files not carried**: FreeSurfer 8.2's thalamic ([Iglesias et al., 2018](../reference/references.md#reference-datasets-and-tools)), brainstem ([Iglesias et al., 2015](../reference/references.md#reference-datasets-and-tools)) and hippocampal/amygdala ([Iglesias et al., 2015; Saygin et al., 2017](../reference/references.md#reference-datasets-and-tools)) `*.FSvoxelSpace.mgz` files were evaluated on AOMIC, `bert` and `ds000117`. While thalamus and brainstem met criteria, 1 mm voxel counts of the hippocampal body and amygdala fell 6.3–10.3% below `segment_subregions`' posterior-summed `.volumes.txt` totals (exceeding the 5% criterion; hippocampal fissure 26–63% below), and loading time exceeded the 5 s limit on AOMIC (+8.3 s). These files are therefore not read.

### Morphometry and quality checks

#### Cortical thickness

Regional mean thickness on browser-fitted and registered scans met both prespecified criteria (r ≥ 0.9 × FastSurfer and median absolute difference ≤ 0.20 mm) across all five atlases on AOMIC `sub-0022`, `bert` and `ds000117` `sub-01` against FreeSurfer 8.2:

| Atlas | Regions | Route r (AOMIC, `bert`, `ds000117`) | FastSurfer r | Route median abs. diff (mm) | FastSurfer (mm) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desikan-Killiany | 68 | 0.974, 0.965, 0.966 | 0.980, 0.975, 0.956 | 0.060, 0.066, 0.052 | 0.041, 0.032, 0.041 |
| Destrieux | 148 | 0.880, 0.912, 0.897 | 0.877, 0.931, 0.899 | 0.084, 0.088, 0.081 | 0.073, 0.051, 0.051 |
| HCP-MMP | 358 | 0.958, 0.949, 0.960 | 0.986, 0.985, 0.973 | 0.082, 0.075, 0.062 | 0.042, 0.033, 0.030 |
| Julich-Brain | 271 | 0.953, 0.929, 0.966 | 0.982, 0.971, 0.963 | 0.082, 0.081, 0.067 | 0.047, 0.033, 0.035 |
| Schaefer | 400 | 0.964, 0.950, 0.964 | 0.986, 0.985, 0.979 | 0.078, 0.083, 0.065 | 0.044, 0.039, 0.032 |

Before registration (MindSnap Desikan-Killiany), r was 0.961–0.969 and median absolute difference 0.050–0.074 mm. Largest single-region discrepancies occurred in the subcallosal gyrus (+1.62 mm AOMIC, +1.06 mm `ds000117`) and ≤ 0.90 mm elsewhere; non-cortical areas over the hippocampus (`H`, CA1, DG, CA2) had < 50% measured vertices and received no value.

On FreeSurfer 8.2 subject folders, counting zero-thickness vertices on own annotations brought all 216 regions of `aparc` and `aparc.a2009s` within `ThickAvg`/`ThickStd` printed precision on all three heads, and single-precision summation over `label/?h.cortex.label` reproduced `MeanThickness` (`%g`) on all six hemispheres (excluding zeros lowered hemisphere means by 0.0002–0.0007 mm).

#### Global volumes and GrayVol

On all three FreeSurfer 8.2 folders, Planum reproduced every `aseg.stats` global volume (voxel counts exact, cortical volumes within 0.0011 mm³, eTIV within +0.017 to +0.064 mm³) and every `GrayVol` across 216 regions within 0.50 mm³. On browser-processed T1s (percentage differences vs FreeSurfer 8.2; criterion ≤ 5% for global volumes, ≤ 10% median absolute difference for regional `GrayVol`):

| Measure | AOMIC (%) | `bert` (%) | `ds000117` (%) | FastSurfer (%) | Reported on browser T1 |
| :--- | ---: | ---: | ---: | ---: | :--- |
| `BrainSegVol` | −23.0 | −19.8 | −22.6 | −19.6, −17.6, −19.0 | No (MindSnap omits outer CSF) |
| `BrainSegVolNotVent` | −1.5 | +0.9 | −1.6 | +2.7, +3.6, +3.0 | Yes |
| `lhCortexVol` / `rhCortexVol` | −2.2 / −3.9 | −3.2 / −2.7 | −1.1 / −1.5 | +1.3/0.0, −0.1/+0.1, +1.1/+0.5 | Yes (fitted) |
| `CortexVol` | −3.1 | −2.9 | −1.3 | +0.7, 0.0, +0.8 | Yes (fitted) |
| `lh` / `rhCerebralWhiteMatterVol` | +1.1 / −0.5 | +1.2 / +2.2 | −1.0 / −0.8 | +1.6/+1.1, +2.5/+2.3, +3.0/+3.1 | Yes |
| `CerebralWhiteMatterVol` | +0.3 | +1.7 | −0.9 | +1.3, +2.4, +3.1 | Yes |
| `SubCortGrayVol` | −4.4 | −6.6 | −11.2 | −0.9, −2.6, −2.1 | No |
| `TotalGrayVol` | −4.4 | −4.0 | −4.8 | +0.8, +1.2, +0.6 | Yes (fitted) |
| `SupraTentorialVol` | −25.1 | −21.5 | −24.2 | −21.9, −20.1, −21.4 | No (MindSnap omits outer CSF) |

Regional `GrayVol` correlated at r = 0.988–0.990 but had median absolute differences of 7.1%, 10.2% (`bert`, failing the 10% bound; extremes −43% to +34%) and 6.8%, so it is omitted on browser T1s.

#### Structure volumes corrected for partial volume

On AOMIC, `bert` and `ds000117` FreeSurfer 8.2 folders, raw voxel counts differed from `aseg.stats` by median 2.6–3.8% (up to 12–15% in the 3rd ventricle). Planum's `mri_segstats --pv` port reproduced all 45/45 printed rows of `aseg.stats` on every folder (and 45/45 on FreeSurfer 5.2 `bert` once reading `aseg.mgz` rather than `aparc+aseg.mgz`, which differed at 110,087 voxels in 5.2). On FastSurfer 2.6 folders, `mri_segstats --pv` differed from FastSurfer's own `segstats.py` by median 0.6–0.9% (up to 9.0% in left inferior lateral ventricle).

Running the correction on MindSnap's labels and the conformed T1 failed both criteria: median absolute difference vs `aseg.stats` worsened on `ds000117` (10.32% vs 9.88%), and 5–12 structures per scan moved > 2 percentage points further from `aseg.stats` (up to 10.65 points). Browser T1s therefore keep voxel counts.

#### Curvature and the other `aparc.stats` columns

On all three FreeSurfer 8.2 folders, Planum's curvature port matched native `mris_curvature -w` at 99.995–100% of vertices (r ≥ 0.99999994), matched `?h.curv` after 10 neighbour averages at 100% of vertices, and reproduced `NumVert`, `SurfArea`, `MeanCurv`, `GausCurv`, `FoldInd` and `CurvInd` across all 216 regions per folder within printed precision.

On browser-fitted T1s (median absolute percentage difference across 68 Desikan-Killiany regions; criterion ≤ 10%):

| Column | AOMIC (%) | `bert` (%) | `ds000117` (%) | Reported on browser T1 |
| :--- | ---: | ---: | ---: | :--- |
| `SurfArea` | 8.3 | 9.6 | 8.4 | Yes (r = 0.99) |
| `NumVert` | 83.0 | 80.8 | 77.5 | No (TopoFit 245k vs ~135k vertices) |
| `MeanCurv` | 45.7 | 45.4 | 45.2 | No (r = 0.45–0.57) |
| `GausCurv` | 48.5 | 50.4 | 53.7 | No |
| `FoldInd` | 16.7 | 14.8 | 14.3 | No |
| `CurvInd` | 9.0 | 12.8 | 15.4 | No |

#### Quality measures against FreeSurfer

On all three FreeSurfer 8.2 folders, computed grey–white contrast matched `?h.w-g.pct.mgh` within 0.0041 points at every vertex and `?h.w-g.pct.stats` within 0.00005 across all 68 regions; SNR matched `wm-anat-snr` within 0.000045; CNRs matched `mri_cnr` within relative $6 \times 10^{-7}$; Euler numbers (−18 to −36) and defect counts (12–24) matched FreeSurfer exactly. Adding Gaussian noise (4% and 12% SD) and blur (1.5 and 3.0 mm FWHM) to `bert` shifted every metric monotonically in the expected direction (contrast −15% / −34% with blur; CNRs −6–10% / −25–36% and SNR −31% / −70% with noise).

On browser-processed T1s, grey–white contrast passed both criteria: hemispheres within +0.7 to +1.5 points of FreeSurfer, and 68 regions within median absolute difference 0.55–1.03 points (r = 0.939–0.963; largest regional difference +7.3 in `ds000117` left entorhinal). Grey/white CNR (+11% to +18%), grey/CSF CNR (+13% to +31%), and SNR (+17%, +28%, −30%) failed the 20% bound and are omitted on browser T1s.

### Layers, spaces and tracts

#### Group maps, body map and visual field omission

- **Yeo 17 and LanA language network**: Across `aomic`, `bert`, `ds000117` and CDMD folders, per-vertex fields and region counts matched float64 Python references at 100% of vertices, language summaries agreed within 0.001, and CDMD's language volume matched the published volume on 98.3% of valued voxels (differing only where `aparc+aseg` vs `aparc.a2009s+aseg` ribbon masks differ). On browser-registered AOMIC vs its FreeSurfer folder, left language share was 0.616 vs 0.619, cortex shares at 0.1 were within 0.008, and all 17 network shares were within 0.016.
- **Body map**: Across the four folders, vertex codes matched Python references at 100% of vertices, strip/movement areas agreed to 0.1 mm², and all four published spatial criteria held in every hemisphere. On browser-registered AOMIC vs its FreeSurfer folder, strip areas differed by 0.3% (L) and 3.2% (R), movement areas by ≤ 7.4%, and all four criteria passed.
- **Visual field map not carried**: Projected with `retinotopy.project_all`, only `bert` passed the published V1/V2/V3 Dice and half-field checks (clearing the 0.70 right V1 floor by 0.0003); AOMIC failed left V1 vertical field inversion and `ds000117` fell below the 0.70 right V1 floor (0.691). Because fewer than two of three folders passed, scans carry no visual field map.

#### Scan-space overlays and parcel solids

- **Scan-space maps**: Across three folders and fitted AOMIC, synthetic linear and oblique 2 mm smoothed maps matched nilearn 0.12.1 `vol_to_surf` within $1.0 \times 10^{-7}$ of map range across all vertices; left cortical ribbon masks reached 99.92–99.96% left and 0.27–0.36% right (dropping to 86.2–87.0% when shifted 3 mm); AOMIC's own T1 overlaid on itself correlated at r = 0.99996 over 1,225,044 labelled voxels (0.711 when shifted 3 mm).

(parcel-solids-on-a-scan)=
- **Parcel solids on a scan**: Across `bert` and `aomic` folders (148 Destrieux rows each, 360 HCP-MMP on `bert`) and fitted `bert` (68 Desikan-Killiany rows), every parcel row and 3-volume course matched Python references within $0.013\,\tau$ ($\tau = 10^{-5}$ of range) with exact point counts. Across 296 Destrieux parcels, T1 means agreed with `mri_segstats` over `aparc.a2009s+aseg.mgz` at r = 0.9994 (median difference 0.8% of white–cortex contrast; median count difference 2.8%), and cuts/Linked MRI remained pixel-identical.

#### MNI152NLin2009cAsym from the folder's warp

Six routes to MNI152NLin2009cAsym were scored across `aomic`, `bert` and `ds000117` against [`config/coordinate-spaces.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/coordinate-spaces.yaml) (hemisphere agreement ≥ 0.98, 14 subcortical structures each ≥ 0.70 and median ≥ 0.80, cortex ≥ 0.65):

| Route | Hemisphere | Min subcortical Dice | Median | Cortex Dice | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| FreeSurfer 8.2 SynthMorph warp | 0.9989–0.9995 | 0.831–0.878 | 0.898–0.904 | 0.700–0.715 | Passes (all 3) |
| `talairach.xfm` → MNI305 → MNI152 | 0.9987–0.9994 | 0.512–0.583 | 0.728–0.758 | 0.460–0.471 | Fails |
| Affine via 35 / 103 MindSnap centroids | 0.9989–0.9994 | 0.542–0.738 | 0.795–0.842 | 0.479–0.544 | Fails |
| Affine + thin-plate spline (35 / 103 centroids) | 0.9972–0.9993 | 0.574–0.712 | 0.816–0.848 | 0.457–0.564 | Fails |

The browser-built 1.5 mm field matched the Python reference across all 1,374,408 nodes with no folded cells (smallest determinants 0.122, 0.066 and 0.082; hemisphere agreement 0.9983–0.9988) and refused corrupted or wrong-intent warps cleanly. Over all 1,886,574 template brain-mask voxels, the 95th percentile coordinate discrepancy from the full warp was **0.146, 0.138 and 0.137 mm** (median 0.03 mm, max 0.77 mm), exceeding the prespecified 0.1 mm criterion (on 20,000 jittered brain points, p95 was 0.098–0.102 mm); **Coordinate** therefore makes no 0.1 mm claim on folders.

(inverting-the-folders-field)=
Unmodified Newton inversion cycled at one compressed node on `aomic` (determinant 0.2), refusing MNI overlays there. Adding damped step-halving solved that node in three steps to 0.000002 mm (0.11 mm from the inverse warp) without altering any converged node on `bert`, `ds000117` or the three published fields. Across all three folders, 512,841–537,142 nodes converged within median 0.05–0.06 mm (max 0.95 mm) of FreeSurfer's inverse warp, and `test.nii.gz` overlaid in MNI152NLin2009cAsym correlated with `orig.mgz` at r = 0.925–0.977 (falling to 0.30–0.64 when shifted 3 mm; ≤ 6 unvalued vertices per hemisphere; overlay load 0.71–0.87 s).

#### Tracts placed from a TractSeg folder

Rigid white-matter mask placement was tested against released diffusion-to-T1 registrations on Connectome 2.0 `sub-08`, CDMD `sub_001` (29 TractSeg 2.10 bundles, 2,000 streamlines each) and CDMD `sub_013`'s FreeSurfer 8.2 folder (18 published bundles):

| Subject & target labels | Median point error vs reference | 95th percentile | Rotation error |
| :--- | ---: | ---: | ---: |
| Connectome 2.0 `sub-08` (DKT / MindSnap) | 0.31 / 0.46 mm | 0.34 / 0.67 mm | 0.10° / 0.36° |
| CDMD `sub_001` (FreeSurfer / MindSnap) | 0.55 / 0.60 mm | 0.65 / 0.72 mm | 0.16° / 0.22° |
| CDMD `sub_013` (FreeSurfer 8.2, 5 bundles / 10k streamlines) | 0.28 mm | 0.39 mm | — (max 0.47 mm) |

Browser placement matched SciPy fits within 0.10 mm median (2.1–3.6 s for 29 bundles in `.trk` or `.tck`, white-matter shares 0.865–0.990; left SLF III sat at 0.887 vs 0.886 reference, so per-bundle shares are reported rather than gated). Cross-subject mismatching gave costs of 0.78 and 1.31 mm vs 0.31 and 0.49 mm for matching subjects — too close to threshold reliably, so Planum cannot detect wrong-subject folders. Across 120 random 1–6 mask subsets on MindSnap labels, all 34 misplacements > 3 mm (9–104 mm off) had cost rises of 0.0006–0.017 mm, whereas 85 of 86 placements within 1.65 mm rose ≥ 0.022 mm (full folders 0.064 and 0.073 mm), establishing the 0.02 mm refusal bound.

#### NextBrain added from its folder

The levels built from the NextBrain folders of CDMD `sub_013` and the MNI152 template were compared with the published ones.

| | CDMD `sub_013` | MNI152 template |
| :--- | ---: | ---: |
| Regions, scan and published | 520 and 520 | 520 and 521 |
| Drawn in 3D, scan and published | 245 and 245 | 258 and 258 |
| Largest distance between centroids | 0.000 mm | 1.76 mm |
| Fornix, 95th percentile and largest distance between surfaces | 0.12 and 0.34 mm | 0.12 and 0.35 mm |
| Drawn in pieces on the scan | 16 | 20 |
| Of these, whole on the published brain | 7 | 6 |

Shared regions have the same names, parts and split between solids and cut-only labels. On the template, the subthalamic nucleus and its neighbours differ because the published level takes them from a second NextBrain run with a stiffer registration, which a FreeSurfer folder does not hold. The two fornix surfaces come from the same voxels and differ in how marching cubes splits its faces.

On CDMD, cut labels matched the published block rule exactly on the same blocks. They equal the published file in 87.3% of voxels, because its blocks start on another lattice. SuperSynth's fornix was accepted on both sides of all five brains below, which had 16 to 24 structures in pieces.

(nextbrain-folder-check)=
The folder check was measured on five brains with a FreeSurfer 8.2 NextBrain folder: CDMD `sub_013`, the MNI152 template, AOMIC `sub-0022`, `bert` and one patient's scan with its lesion filled.

| Folder and scan | Median Dice of 12 structures | Accepted at 0.75 |
| :--- | :--- | ---: |
| Same brain, FreeSurfer labels | 0.916–0.933 | 5 of 5 |
| Same brain, MindSnap labels | 0.845–0.897 | 5 of 5 |
| Another brain, as scanned | 0.000–0.294 | 0 of 40 |
| Another brain, heads centred | 0.403–0.748 | 0 of 40 |
| Another brain, both aligned to MNI by `talairach.xfm` | 0.652–0.849 | 14 of 20 |

The last row overlaps the correct folders, so no threshold separates them: for scans already in a template's space, Planum cannot tell another person's folder.

### Exports, archives, batch and resilience

#### Exported files and archive round-trip

Exported ZIP archives of `bert`'s folder (87.6 MB) and registered AOMIC T1 (60.7 MB) passed `unzip -t`, `mri_info`, `mris_info`, `mris_euler_number` (= 2), nibabel annotation/thickness checks, and FreeSurfer 8.2 `mris_anatomical_stats -a` (matching vertex counts, white areas, `GrayVol`, and thickness within printed precision on own annotations; carried atlases with zero-thickness vertices differ from FreeSurfer because Planum omits zeros there). Exported CSVs (English and French byte-identical, UTF-8/LF, commas quoted) parsed cleanly as numeric columns in pandas 3.1.2 and R 4.5.3.

Reopening archives of `aomic`, `bert` (8.2 and 5.2.0), `ds000117` and label-meshed or registered AOMIC T1s produced identical `statistics.json`, CSVs, coordinate spaces, MNI fields, CerebNet lobules and built assets (excluding rebuild time) without fetching any model or tool, and refused schema-v1 or pre-provenance archives.

#### Archive metadata stripping

On `bert`'s FreeSurfer 8.2 and FastSurfer archives, no byte (stored or inflated) contained the build machine's home directory, username or hostname; `mri_info` reported identical dimensions, voxel sizes, scan parameters and matrices for MGH volumes and warps, `talairach.xfm` lost comments only, `?h.orig.nofix` kept identical geometry, and reopened archives matched the original folder's statistics and CSV byte for byte across AOMIC, `bert` and `ds000117`.

#### Batch measurement and resilience

- **Batch measurement**: Running AOMIC, `bert` and `ds000117` as a `SUBJECTS_DIR` skipped `fsaverage` and produced CSV rows identical to each folder opened individually (43–55 s total).
- **Fault injection & worker cleanup**: Across 61 browser fault checks (corrupted/truncated/outdated IndexedDB entries, cross-tab licence and storage changes, refused writes, 9 aborted chunk/model downloads, registration tool failures, GPU device loss, and stage cancellations), failures surfaced with their specific cause and clean state; ending register workers jointly with the scan worker eliminated lingering WebAssembly worker memory leaks (workers terminate within ~2.0–2.3 s).

### Tests

| Test suite | Coverage | Result |
| :--- | :--- | :--- |
| `mesh.test.ts`, `mindsnap.test.ts` | Taubin smoothing/pull-back vs Python fixture; MindSnap code/colour/name coverage | pass |
| `mgh.test.ts`, `conform.test.ts`, `scan.test.ts` | MGH decoding/refusals vs nibabel; trilinear resampling, `scanFloor` offsets/NaN handling; contrast, placement, grid and edge checks | pass |
| `dicom.test.ts`, `dicom.svelte.test.ts`, `dropped-files.test.ts` | `dcm2niix` series listing, merging, conversion, cancellation and transfer-syntax refusals; recursive folder drops | pass |
| `topofit/{preprocess,topology}.test.ts`, `topofit/surfaces.test.ts` | 2 mm RAS alignment, hemisphere cropping, 245,762-vertex template subdivision and chunk-load failure | pass |
| `register/{chain,register,surface-file}.test.ts`, `fsaverage/read.test.ts`, `scan-error.test.ts` | Registration steps, 0.75 mm sulcal remesh, sphere/value transfer, surface geometry I/O, worker/licence/memory error handling | pass |
| `occlusion.test.ts`, `occlusion.svelte.test.ts` | Fibonacci ray casting, exact hit weighting, deterministic multi-worker partitioning, failure cleanup | pass |
| `anatomy.test.ts`, `thickness.test.ts`, `ribbon-labels.test.ts` | Parcel depth probing, 3-parcel junction cap, FreeSurfer-rule vertex thickness, parcel ribbon labels and solids | pass |
| `volumes.test.ts`, `curvature.test.ts`, `quality.test.ts` | Global volumes, `GrayVol`, `talairach.xfm`/eTIV, `mri_segstats --pv` fixture, second fundamental form/`aparc.stats` columns, `pctsurfcon`/CNR/SNR/Euler/defects | pass |
| `cerebnet/{cerebnet,lobules}.test.ts`, `subregions.test.ts` | CerebNet 128³ cropping, 3-axis inference, 5 mm FOV rule, FastSurfer lobule loading, refusals and Statistics/CSV rows | pass |
| `tables.test.ts`, `group-maps.test.ts`, `mni.test.ts` | Group table filtering and F-TRACT distances; Yeo 17, LanA and HCP body map generation; SynthMorph warp parsing, Jacobian/hemisphere checks and refusals | pass |
| `subject{,-archive,-cerebnet,-versions}.test.ts`, `annotation.test.ts`, `files.test.ts`, `provenance.test.ts`, `zip.test.ts` | Subject folder loading, FastSurfer DKT/`--fsaparc`, pre-8.0 version gating, annotation/curvature/label I/O, ZIP export/re-import, metadata stripping, checksums and provenance | pass |
| `nextbrain/{folder,build,level,notes,open}.test.ts`, `glb.test.ts` | NextBrain folder recognition, hemisphere join, merge, hippocampal fields, SuperSynth's fornix and its refusals, the note on structures in pieces, block majority, wrong-folder and unknown-label refusals, the published template's notes, and the level through later builds | pass |
| `batch.test.ts`, `tracts/{build,open,tracts}.test.ts` | `SUBJECTS_DIR` discovery, sequential queue, CSV formatting and refusals; TractSeg `.tck`/`.trk` reading, rigid fit, 0.02 mm sensitivity check, trimming and staging | pass |
| `statistics.test.ts`, `panels/statistics.test.ts`, `view.test.ts`, `section-mesh.test.ts`, `progress.test.ts` | Sheet/CSV formatting, cautions, `MeanThickness`, registration bounds, preview planes, surface slice contours and monotonic progress | pass |
| `user-scan.svelte.test.ts`, `ScanDialog.svelte.test.ts`, `scan-chunks.svelte.test.ts`, `statistics.svelte.test.ts`, `DataBar.svelte.test.ts`, `ListView.svelte.test.ts` | End-to-end dialog, batch UI, licence sync, staged updates, Statistics/CSV/ZIP controls, accessibility (axe at 1280/390 px) | pass |
| `kept-scan.svelte.test.ts`, `boot.svelte.test.ts`, `open.svelte.test.ts`, `scan.svelte.test.ts` | IndexedDB persistence, format upgrades, corruption recovery, cross-tab sync, the warning before an unkept scan is lost, and worker/chunk error states | pass |
| `OverlayPopover`, `CoordinatePopover`, `CoordinateReport`, `key`, `space-wording`, `partition`, `user-map-scan` tests | Scan-space and subject-folder MNI152NLin2009cAsym overlays, coordinates, captions, refused warps and native vertex lookup | pass |
| `web/build/brainchop-glue.test.ts` | Browser bundle keeps Brainchop glue lazy without Node top-level `await` | pass |

## Limitations

### Clinical scope and T1 segmentation

The result is a research method running on an unchecked client device; it is not for diagnosis, treatment or clinical decision-making. T1 figures are estimates and are excluded from CSV, archive, region and batch tables.

The T1 method was evaluated here on 24 scans of healthy adults at 3 T, on FreeSurfer's `bert`, whose field strength is not documented, and on the MNI template. Its agreement with FreeSurfer falls with age. Nobody was aged 33 to 59 in the 21-scan evaluation, and only three were 80 or over. It was not evaluated in children, with implants or contrast agents, on a scan known to be at another field strength than 3 T, or on non-T1 sequences. Lesions are labelled as normal tissue or left out without a caution ([two scans](#two-scans-with-a-tumour)). The accumbens, the hippocampus and, in some older adults, the caudate come out small, and left–right differences are shifted against FreeSurfer's ([21 scans](#agreement-with-freesurfer-on-21-public-scans)). Thick slices, half-voxel grid shifts, and large head tilts degrade agreement (20° header tilt shifted volumes by median 2.3–3.8% and a pallidum by up to 24%; 2 mm or 5 mm resampling reduced pial area by 7–8%). Fields larger than 256 mm are cropped about their centre, and missing anatomy can still escape the edge check (as on an off-centre 320 mm scan). The 1.15 white-to-cortex ratio catches T2/FLAIR contrasts but passed a fractional anisotropy map. Volumes exceeding $2^{25}$ voxels (such as whole-head 0.5 mm scans) and multi-member or trailing-byte `.nii.gz` files are refused.

### Surfaces, morphometry and quality

Browser T1 structure volumes are 1 mm³ voxel counts without partial-volume correction (median 7.2–11.8% from `aseg.stats`), and omit `BrainSegVol`, `SupraTentorialVol`, `SubCortGrayVol`, regional `GrayVol` and eTIV. No measurement is compared against normative ranges.

TopoFit surfaces have fixed template topology without per-subject topology correction, carry ~2× FreeSurfer's vertex density (so vertex counts differ by 78–83%, mean and Gaussian curvature by 45–54%, and `FoldInd` and `CurvInd` by 9–17%, and all five are omitted), and run 3–5% smaller in pial area (insular 95th-percentile distance up to 3.85 mm). Pre-registration Desikan-Killiany areas reflect volumetric MindSnap labels rather than surface parcellation (small-region differences up to 73%). Regional thickness differed by median 0.05–0.09 mm (max 1.62 mm), and sulcal depth uses a separate 0.75 mm remesh. Label-meshed cortices (used without WebGPU/licence or after GPU failure) follow 1 mm voxels, carry no morphometry, and shade more shallowly. Fold shading accounts for self-occlusion within each hemisphere only, stays unshaded if registration fails, and cerebellar lobules omit fine fissures. Quality metrics are ungraded; browser T1s report only grey–white contrast (checked on three magnitude images; offset scans depend on `scanFloor`).

### Registration and cerebellar lobules

Surface fitting and `fsaverage` registration require WebGPU and the reader's FreeSurfer licence; registration takes 4–5 min on an Apple M5 (~610 MiB per hemisphere). Distance error and fold checks compare against two test scans and do not verify anatomical fold correspondence. Destrieux, HCP-MMP, Julich-Brain, Schaefer and all group tables reflect group atlases aligned by folding rather than individual boundaries.

Browser CerebNet runs float16 ONNX models on MindSnap's cerebellum rather than FastSurferVINN, requires WebGPU, was evaluated on three adults only, and omits lobules conservatively whenever the cerebellum lies within 5 mm of the scan edge.

### Subject folders and DICOM

Subject folders are trusted as reconstructed; Planum checks file integrity and conformed 1 mm LIA geometry (refusing `-hires`), not reconstruction quality. `segment_subregions` files are not read. Folders stamped earlier than FreeSurfer 8 (or without `scripts/build-stamp.txt`) omit cortical/total grey volumes and curvature columns because FreeSurfer 5.3–7.4 were not tested; remaining measures follow FreeSurfer 8.2 definitions and may differ slightly from older stats files. FastSurfer folders without `--fsaparc` map DKT labels under `desikan` and carry group Destrieux from `fsaverage` (differing at ~1 in 6 vertices); partial-volume volumes follow `mri_segstats` rather than FastSurfer's `segstats.py` (median 0.6–0.9%, max 9.0%). Carried atlases exclude zero-thickness medial-wall vertices, missing cortex labels lower hemisphere means by 0.0002–0.0007 mm, and missing `talairach.xfm` omits eTIV. Mobile browsers may not support folder pickers.

DICOM support was validated on classic single-frame MR series (three synthetic and one Siemens session); deflated DICOM, enhanced multi-frame files, explicit VR big-endian and other vendors were not verified, and listing reads every file in the selected folder upfront.

### Group maps, spaces, tracts and storage

Yeo 17, LanA language and HCP body maps are group templates aligned by folding — not individual function, language lateralisation, or motor/sensory separation — and run without the build-time spatial checks applied to published anatomies. Scans carry no visual field map.

Scan-space overlays and coordinates trust input headers without checking alignment or correcting EPI distortion or inter-scan motion (tested only on synthetic maps and T1s). Subject-folder MNI152NLin2009cAsym requires FreeSurfer 8.2's SynthMorph warp, introduces a 0.14 mm 95th-percentile coordinate approximation error (exceeding the 0.1 mm criterion), and leaves occasional unvalued edge nodes during inversion. TractSeg placement is a single rigid fit validated on three research subjects without EPI distortion correction; it requires full bundle masks (bound set on two subjects) and cannot detect a wrong-subject folder.

NextBrain labels are as good as the reader's own FreeSurfer run. Planum does not check that run: a failed registration inside a folder whose SuperSynth labels are sound is drawn as it is. The folder check cannot tell another person's folder when both scans are in one template's space, and may refuse a correct folder in a brain whose deep structures are deformed or shrunken, which was not tested. Nuclei can be misplaced by millimetres within correct outlines, so the coordinates are not for targeting.

Batches accept subject folders only (rejecting mixed T1/folder selections such as top-level fMRIPrep or multi-volume BIDS trees, and archives), run sequentially while the tab stays open, and were tested up to three folders. Unkept scans clear on reload; kept scans stay in one browser and may be evicted by the browser. Archives from earlier formats cannot be reopened, subject-folder archives include ~45 MB for the stripped SynthMorph warp (without FreeSurfer's volume-geometry extension), and `README.txt`, `provenance.json` and CSVs retain input filenames and browser/GPU metadata.

## Code availability

Code
: Core pipeline: [`web/src/lib/core/user-scan/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-scan) (`open.ts`, `mgh.ts`, `dicom.ts`, `scan-worker.ts`, `scan.ts`, `batch.ts`, `conform.ts`, `mindsnap.ts`, `mesh.ts`, `occlusion.ts`, `anatomy.ts`, `files.ts`, `ribbon-labels.ts`, `mni.ts`, `tables.ts`, `statistics.ts`, `thickness.ts`, `volumes.ts`, `quality.ts`, `curvature.ts`, `group-maps.ts`, `export.ts`, `provenance.ts`, `subject.ts`, `subregions.ts`, `annotation.ts`, `zip.ts`, `view.ts`, `section-mesh.ts`, `progress.ts`; `topofit/`, `cerebnet/`, `fsaverage/`, `register/`, `tracts/`)
: Viewer state and interface: [`web/src/lib/state/user-scan.svelte.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/user-scan.svelte.ts), [`web/src/lib/state/scan-run.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/scan-run.ts), [`web/src/features/scan/ScanDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/scan/ScanDialog.svelte), [`web/src/features/scan/ScanBatch.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/scan/ScanBatch.svelte), [`web/src/features/statistics/StatisticsDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/statistics/StatisticsDialog.svelte), [`web/src/lib/ui/dropped-files.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/ui/dropped-files.ts), [`web/src/lib/core/assets/local-anatomy.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/assets/local-anatomy.ts), [`web/src/lib/state/kept-scan.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/kept-scan.ts), [`web/src/lib/state/kept-files.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/kept-files.ts), [`web/build/brainchop-glue.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/build/brainchop-glue.ts)
: Offline preparation and WebAssembly build: [`scripts/prepare_scan_topofit.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_topofit.py), [`scripts/prepare_scan_cerebnet.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_cerebnet.py), [`scripts/prepare_scan_statistics.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_statistics.py), [`scripts/prepare_scan_fsaverage.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_fsaverage.py), [`scripts/scan-tools/`](https://github.com/JoshuaDuq/planumatlas/tree/main/scripts/scan-tools) (`Makefile`, `fs-wasm.patch`, `notice.py`, `stamp.mjs`)

Tools
: [`public/scan-tools/`](https://github.com/JoshuaDuq/planumatlas/tree/main/public/scan-tools), with [`NOTICE.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/scan-tools/NOTICE.txt)

Configuration
: [`web/package.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/package.json) pins `@brainchop/core` 1.1.7, `onnxruntime-web` 1.31.1 and `@niivue/dcm2niix` 1.4.20261029. `SCAN_TOOLS` in [`web/vite.config.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/vite.config.ts) sets the registration tools URL (unset in tests). Structure smoothing uses `structures.smoothing` in [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml).

Tests
: `web/src/lib/core/user-scan/*.test.ts` (`topofit/`, `cerebnet/`, `fsaverage/`, `register/`, `tracts/`), `web/src/lib/state/{user-scan,kept-scan}.svelte.test.ts`, `web/src/lib/ui/dropped-files.test.ts`, `web/src/features/scan/{ScanDialog,scan-chunks}.svelte.test.ts`, `web/src/features/statistics/statistics.svelte.test.ts`, `web/src/features/masthead/DataBar.svelte.test.ts`, `web/src/lib/core/panels/statistics.test.ts`, `web/build/brainchop-glue.test.ts`

```bash
npm test --prefix web -- src/lib/core/user-scan build/brainchop-glue.test.ts
npm run test:browser --prefix web -- src/features/scan src/features/statistics src/features/masthead/DataBar.svelte.test.ts src/lib/state/user-scan.svelte.test.ts src/lib/state/kept-scan.svelte.test.ts
```

Validation
: [`scripts/scan-agreement.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/scan-agreement.mjs) opens a scan in the dev server and compares it against the published FreeSurfer reconstruction (requires WebGPU and a FreeSurfer licence to fit surfaces). Earlier runs produced the figures of [The scan as acquired](#the-scan-as-acquired), [coarse voxels](#tilted-grids-coarser-voxels-and-alternative-encodings), [the MNI template](#agreement-with-freesurfer-on-the-mni-template) and [non-head inputs](#non-head-inputs-and-contrast); the current script counts labels present in only one segmentation and retains each full grid in the Dice denominator, reproducing the CDMD T1-as-acquired result. [`data/your-scan-evaluation.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/data/your-scan-evaluation.json) holds the values of the 21 public scans.

```bash
npm run dev --prefix web
node scripts/scan-agreement.mjs data/cdmd/input/sub_013_t1w.nii.gz --licence ~/.freesurfer/license.txt
node scripts/scan-agreement.mjs data/mni152/input/tpl-MNI152NLin2009cAsym_res-01_T1w_scale-0.90.nii.gz mni152 --licence ~/.freesurfer/license.txt
```
