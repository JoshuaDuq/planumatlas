# Your scan

**Open your scan…**, under **Subject**, reads one T1-weighted (T1) magnetic resonance imaging (MRI) volume, as a file or as a DICOM series, and opens it as the subject, in the place of CDMD `sub_013` or the MNI template. Brainchop's MindSnap model labels 68 Desikan-Killiany cortical regions and 32 subcortical structures on FreeSurfer's conformed 1 mm grid. Where the browser has WebGPU and the reader has loaded their own FreeSurfer licence, FreeSurfer's TopoFit then fits the white and pial surface of each hemisphere, and the structures are meshed as the published anatomies' are. FreeSurfer's surface-registration tools, compiled to WebAssembly, then register each fitted hemisphere to `fsaverage`, which carries Destrieux, HCP-MMP, Julich-Brain and Schaefer onto the scan. Every step runs in the reader's browser: the file is not uploaded or carried by a link, and the built anatomy is stored only where the reader chooses to [keep it in the browser](#keeping-the-scan-in-the-browser). On three healthy adults, CDMD `sub_013` and two scans held out from the method's development, MindSnap's labels and FreeSurfer 8.2's aseg overlap at a median Dice of 0.843 to 0.867 over the 32 structures, and each hemisphere's fitted pial surface has 3 to 5% less area than FreeSurfer's. Two methods agreeing on three healthy adults is not accuracy, and nothing here is for diagnosis. A finished [FreeSurfer subject folder](#freesurfer-subject-folder) opens in the same place with the surfaces, labels and thickness it holds, and none of these steps runs on it. A registered scan and a subject folder also carry three [group maps](#group-maps) from `fsaverage`: Yeo's 17 networks, the LanA language network and the body map. On a scan with surfaces, **Add** › **Overlay** and **Coordinate** read a map or a coordinate in the [scan's own space](#maps-and-coordinates-on-a-scan), with no registration. On a FreeSurfer 8.2 subject folder, both also take [MNI152NLin2009cAsym](#mni152nlin2009casym-on-a-subject-folder) maps and coordinates, placed by the SynthMorph registration its `recon-all` wrote there, which Planum reads and does not run.

```{figure} figures/your-scan-1-light.webp
:alt: Four panels. a, three planes of a head MRI, sagittal, coronal and axial, with the structures of the brain tinted in colour and the cortex outlined by two thin lines. b, the brain from the left, its cortex in the large coloured regions of the Desikan-Killiany atlas. c, a coronal cut seen from the front, the cortex coloured by region around the white matter, with the ventricles, thalamus, hippocampus, brainstem and cerebellum on the cut face. d, the Statistics sheet with the file's name and grid, the time of each stage, the white and pial surface area of each hemisphere and the first volumes of the subcortical structures.
:name: fig-your-scan-1

**A T1-weighted scan is segmented, fitted with surfaces and opened as the subject, in the browser.** **a**, The dialog's three planes as the fit ends: MindSnap's labels in FreeSurfer's colours over the conformed scan, through the middle of the labelled brain, with TopoFit's white and pial surface of each hemisphere where it crosses the plane. The coronal and axial planes are radiological, and the sagittal plane is seen from the left. **b**, The opened scan from the left: the Desikan-Killiany regions of the left hemisphere on TopoFit's pial surface. **c**, Coronal cut at y = −10 mm surface RAS, seen from the front (the subject's right on the image's left). The cut face shows MindSnap's labels on the 1 mm grid, with the cortex in its Desikan-Killiany colours. **d**, **Subject** › **Statistics…** for the same scan. The white and pial areas, 70,202 and 83,024 mm² on the left and 69,946 and 82,791 mm² on the right, and the volumes are those of the [validation tables](#agreement-with-freesurfer-on-cdmd-sub_013); the times are those of the laptop that rendered the figure. The scan is the published T1 of CDMD `sub_013`, written as NIfTI-1 and opened under **Subject** › **Open your scan…** for each panel. No link carries a reader's scan, so the panels have none. Scale bars apply at the depth of the camera's target.
```

## Data

| Input | Content |
| :--- | :--- |
| The reader's file | One 3-D T1-weighted volume of a head, of any voxel size and orientation, in NIfTI-1 (`.nii`, `.nii.gz`) or as a FreeSurfer MGH volume (`.mgz`, `.mgh`). NIfTI is read by the reader that opens [overlays](overlays.md) (`readMapFile`, `readNifti`), which places the grid as nibabel does: by the sform where the header sets one, by the qform otherwise. An MGH volume is first rewritten in the page as the NIfTI of the same voxels (`mghToNifti`), on the grid nibabel reads from its header. A [DICOM series](#dicom-series) is first converted in the page to the NIfTI dcm2niix writes |
| A FreeSurfer subject folder | In place of a file: the folder `recon-all` or FastSurfer wrote for one subject. Sixteen of its files are read: `mri/aparc+aseg.mgz`, `mri/orig.mgz` and, for each hemisphere, `surf/?h.white`, `surf/?h.pial` (where the folder holds none: `?h.pial.T2`, `?h.pial.FLAIR` or `?h.pial.T1`, the first that it holds), `surf/?h.sphere.reg`, `surf/?h.thickness`, `surf/?h.sulc`, `label/?h.aparc.annot` and `label/?h.aparc.a2009s.annot`. A folder FastSurfer wrote without `--fsaparc` holds no `?h.aparc.a2009s.annot`, and fourteen files are read. Of the inputs below it uses `fsaverage` and the companions alone |
| An archive Planum saved | In place of a file: the ZIP archive of [Exported files](#exported-files), or its folder unpacked. It is [read back](#reading-an-archive-back) as the scan it was saved from, with `fsaverage` and the companions alone |
| dcm2niix | `@niivue/dcm2niix` 1.4.20261029 (BSD-2-Clause): dcm2niix ([Li et al., 2016](../reference/references.md#reference-datasets-and-tools)) compiled to WebAssembly with its JPEG-LS and JPEG 2000 decoders, 932,305 bytes, run unmodified. Its licence and those of the libraries compiled into it ship as `models/licenses/dcm2niix-BSD-2-Clause.txt` |
| MindSnap | Model `mindsnap` of `@brainchop/core` 1.1.7 (MIT; [Plis et al., 2024; Masoud et al., 2023](../reference/references.md#reference-datasets-and-tools)): 104 classes, which are the background, 34 Desikan-Killiany regions per hemisphere and 35 aseg classes. Weights `models/mindsnap.bin`, 790,688 bytes, SHA-256 `995cdb522ba941b41ba7ab61d0484e8700f6c3d6084398ce28c6ce75d1ca2a1a` |
| TopoFit | The alignment and surface models of TopoFit ([Hoopes et al., 2022](../reference/references.md#reference-datasets-and-tools)) from FreeSurfer 8.2's `deepsurfer`, as ONNX graphs written by `scripts/prepare_scan_topofit.py`: `align.onnx` (1,471,743 bytes, SHA-256 `13c7cd0842f111972c452a3e461daeac6691ab6ffa071a1bf7a454db02b50002`) and `topofit.onnx` (6,251,856 bytes, SHA-256 `e583f49f62760d302fd8a345ca1e3a9fbf90be26f1c827c33b55ecb83102ab24`). `template.json` (236,409 bytes) holds the template's 120 base triangles, its hull, its alignment points and its left-to-right transform. The graphs run on `onnxruntime-web` 1.31.1 (MIT) |
| Registration tools | FreeSurfer 8.2.0's `mris_remesh`, `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register`, compiled to WebAssembly by `scripts/scan-tools/` and served from `scan-tools/` as modified versions under the FreeSurfer Software License. `NOTICE.txt` beside them holds the license's Part B and the notices of the libraries linked into them, and each `.js` and `.wasm` carries the Part B terms. Each tool runs FreeSurfer's licence check on the reader's own `license.txt`. With them, FreeSurfer 8.2.0's folding atlases, `lh.` and `rh.folding.atlas.acfb40.noaparc.i12.2016-08-02.tif`, unmodified |
| `fsaverage` | `fsaverage/sphere.bin`, the registered sphere of `fsaverage` (163,842 vertices, float32), `labels.bin`, the label of each of the five atlases at each vertex of each hemisphere (int16), and `language.bin`, the LanA language atlas ([Lipkin et al. 2022](../reference/references.md#group-data-and-templates); CC BY 4.0) at each vertex of each hemisphere, a byte `round(255 p)` (327,684 bytes), and `body.bin`, the [body map](body-map.md)'s HCP group maps (HCP Open Access Data Use Terms) at each vertex of each hemisphere, a byte holding the movement whose z is largest where it reaches the floor and a bit per movement whose own z reaches it (327,684 bytes), written by `scripts/prepare_scan_fsaverage.py` |
| Companions | The default anatomy's appearance and its group tables, each cut down to the regions the scan draws: `neuropsych-domains.json` and `disorder-effects.json` (`scanDomains`, `scanDisorders`), and the nine tables of [Group tables](#group-tables) (`scanTables`) |

Nothing is published. The anatomy is built in memory as the files a published anatomy is served as, and `serveLocalAnatomy` serves them under `models/your-scan/` for the life of the page:

| Built in memory | Content |
| :--- | :--- |
| `cortex-desikan.glb` | Each hemisphere's cortex, split into its Desikan-Killiany parcels and its medial wall ("Unknown") |
| `structures.glb` | The 32 aseg structures MindSnap labels, cerebral white matter and CSF left out |
| `tissue-envelopes.glb` | Each hemisphere's pial and white surface, which close the cut faces |
| `mri.volume` | The T1 on the conformed grid, one byte per voxel, 256³ |
| `aseg.volume`, `tissues-desikan.volume` | MindSnap's labels as FreeSurfer codes (uint16), and the cut faces' labels, both cropped to the labelled box |
| `volumes.json`, `tissue-labels.json`, `manifest.json` | The records a published anatomy carries; `manifest.json` › `anatomy.reconstruction` names Brainchop's version and the backend that ran, and `volumes.json` › `grid_to_scanner_ras_mm` holds the conformed grid's matrix to scanner RAS |
| `statistics.json` | The file's name and grid, how the cortex was made, the seconds each stage took, each hemisphere's surface areas and share of pial surface without a parcel and, where the surfaces were fitted, its mean thickness and each cortical region's |
| `cortical-thickness.json`, `thickness-<atlas>.field` | Where the surfaces were fitted: each cortical region's mean thickness and standard deviation, and a byte per vertex of each atlas's cortex, as a [published anatomy](cortical-thickness.md) carries them |
| `networks-17.json`, `networks-17-<atlas>.field`, `language-<atlas>.field`, `language-network.volume`, `body-map-<atlas>.field` | Where `fsaverage`'s atlases are carried: the three [group maps](#group-maps), in the files a published anatomy gives [Yeo's 17 networks](functional-networks.md), the [language network](language-network.md) and the [body map](body-map.md) |
| `vertex-thickness.bin`, `vertex-labels-<atlas>.bin` | Where the cortex has surfaces: the thickness and each atlas's label at each vertex, for the [export](#exported-files) |
| `vertex-white.bin`, `vertex-pial.bin`, `vertex-sphere.bin` | Where the cortex has surfaces: the surface RAS millimetres of each white and pial vertex, and of each vertex on `sphere.reg` once there is one, as float32, left hemisphere then right, for the export |
| `provenance.json` | How the scan was made, as the archive states it: the Planum that built it, each step with its tool and version, the conformed grid's matrix to scanner RAS in double precision, the input, the seconds of each stage and the registration's checks |
| `neuropsych-domains.json`, `disorder-effects.json` | The companions above |
| `cab-np.json`, `functional-regions.json`, `neurosynth-terms.json`, `receptor-fingerprints.json`, `stimulation-responses.json`, `stimulation-ftract.json`, `functional-connectivity.json`, `network-connectivity.json`, `cortical-layers.json` | Each [group table](#group-tables) that names a region of the scan |

## Method

### Reading the file

The scan worker (`scan-worker.ts`) reads the file before any model is fetched, so a file that cannot be read fails at once. A file holding more than one volume is refused (`series`). The worker then asks WebGPU for an adapter (`hasWebGpu`); the answer decides whether surfaces are fitted. Three planes through the centre of the volume as read are sent to the dialog.

A FreeSurfer volume, told by its name (`.mgz`, `.mgh` or `.mgh.gz`), is rewritten before it is read (`mghToNifti`, `mgh.ts`) as an uncompressed NIfTI-1 file of the same values, in the same order and of the same type, so that Brainchop and the worker read one format. Its grid is the one nibabel's `MGHHeader.get_affine` gives. With $M$ the header's direction cosines, one column per voxel axis, $\Delta$ the voxel sizes, $n$ the dimensions and $c$ the header's `c_ras`, the voxel-to-world matrix has the linear part $A = M\,\mathrm{diag}(\Delta)$ and the translation $c - A\,n/2$, which places voxel $n/2$ at $c$. It is written as the sform, with `qform_code` 0, so both readers place the scan by it.

Five voxel types are read: unsigned 8-bit, signed and unsigned 16-bit, signed 32-bit and 32-bit float (`MRI_UCHAR`, `MRI_SHORT`, `MRI_USHRT`, `MRI_INT`, `MRI_FLOAT`). A file that is not version 1 of the format, that holds another voxel type, more than one frame or more than 2²⁵ voxels, or that ends before its values is refused. So is a header whose `goodRASFlag` is 0: it states no grid, the program reading it would have to assume one, and a NIfTI file with neither qform nor sform is refused for the same reason. A `.mgz` is inflated into a buffer of the length its header states, after the header is checked. What follows the values, FreeSurfer's scan parameters and tags, is inflated to the end of the stream, so that a damaged file is found, and kept nowhere; a footer of more than 16 MiB is refused.

### DICOM series

One file whose name ends in `.nii`, `.gz`, `.mgz` or `.mgh` is read as a volume. Any other file, several files and a folder are given to dcm2niix (`dicom.ts`), which runs in a worker of the page and reads each file where it lies on the device. A dropped folder is walked with its subfolders (`droppedFiles`). Each file keeps its path under the folder, so files of the same name in different folders stay apart.

`listDicom` lists the series without converting any (`dcm2niix -n -2`) and keeps those with an image matrix; a physiology log is listed with one row and one column. Each folder is listed on its own, and a series found in several folders is one series. A series is then converted from the folders that hold it, not from every file given. A tree of more than 64 folders is listed as one, since each listing starts dcm2niix anew, and its series are converted from every file.

A lone series is converted at once. Several are shown with their number, description, file count and matrix. The one dcm2niix's BIDS guess names `T1w` is offered, or the first series where the guess names none, and the reader chooses. `convertDicom` runs `dcm2niix -n <series> -b n -z n -f %s_%d`: one uncompressed NIfTI volume, named by the series number and description, with no sidecar. That volume is read as a chosen NIfTI file is. A series that converts to more than one volume, as the echoes of a field map do, is refused (`dicomVolumes`), and so are files with no DICOM image among them (`dicomNone`).

### FreeSurfer subject folder

A chosen or dropped folder is a FreeSurfer subject where one of its files lies at `surf/lh.white` (`subjectFolder`, `subject.ts`). The folder above `surf/` is the subject, and its name names the scan. A folder that holds several subjects is refused (`subjects`). An average subject beside one subject is left out (`fsaverage`, `fsaverage3` to `fsaverage6`, `fsaverage_sym`), so a `SUBJECTS_DIR` or fMRIPrep's `sourcedata/freesurfer` with one subject opens that subject. A subject that lacks one of its files is refused with the file named (`subjectFile`). A folder without a subject goes to dcm2niix as before, unless it holds one volume beside BIDS sidecars (`.json`, `.tsv`, `.bval`, `.bvec`) and hidden files: that volume is read as a chosen file is.

The page reads the sixteen files, and `mri/transforms/talairach.xfm` and the files of the [quality measures](#quality-measures) where the folder holds them, and hands them to the scan worker. No segmentation model, TopoFit graph or FreeSurfer tool is fetched, so the route needs no WebGPU and no licence in the browser. The dialog shows two steps, **Read the subject folder** and **Build the 3D view**.

Both volumes are read through `mghToNifti`. They must lie on one grid, and that grid must be FreeSurfer's conformed one, 256³ voxels of 1 mm in LIA order. A subject run with `-hires` is refused (`subjectGrid`). `aparc+aseg.mgz` gives the labels (`subjectCodes`). A voxel keeps its code where the anatomy draws that aseg structure or Desikan-Killiany parcel, or where it is cerebral white matter. Every other code reads 0: white-matter hypointensities (77), the choroid plexus (31, 63) and the cortex left without a parcel (1000, 2000) among them. `orig.mgz` is scaled so that the median of the cerebral white matter reads 144 (`toBytes`), as a scan's T1 is.

The white and pial surfaces are the folder's, vertex for vertex and triangle for triangle. The thickness is `?h.thickness` as FreeSurfer measured it, not measured again, and the [sulcal depth](#sulcal-depth) is `?h.sulc`. A region of the folder's own annotations counts every vertex in its thickness, 0 included, as `mris_anatomical_stats` counts `ThickAvg` and `ThickStd` (`regionThickness`). A region of an atlas carried from `fsaverage` leaves out the vertices of 0, which lie on the medial wall. Desikan-Killiany and Destrieux are the subject's own annotations (`annotationLabels`): the entry of each vertex is matched by name to the table of the same atlas on `fsaverage`, and a name that table lacks stops the build. HCP-MMP, Julich-Brain and Schaefer are read at the nearest `fsaverage` vertex on the subject's `sphere.reg` (`readLayers`), as they are after the browser's own registration.

FastSurfer writes `?h.aparc.a2009s.annot` only with `--fsaparc`. Where both hemispheres lack it, Destrieux is read from `fsaverage` as the other three atlases are; where one hemisphere lacks it, the folder is refused. Without `--fsaparc`, FastSurfer also links `?h.aparc.annot` to `?h.aparc.DKTatlas.mapped.annot` and `aparc+aseg.mgz` to `aparc.DKTatlas+aseg.mapped.mgz`: its DKT labels under Desikan-Killiany's names. The DKT protocol has no banks of the superior temporal sulcus, frontal pole or temporal pole, so those three regions are absent in each hemisphere and their cortex belongs to their neighbours. A folder whose `?h.aparc.annot` equals its `?h.aparc.DKTatlas.mapped.annot` byte for byte in both hemispheres is recorded as mapped, and `anatomy.reconstruction` says so. The mapped files are read by their own names where a copy of the folder did not follow the links. The white surface, the pial surface, the sphere, the thickness, the sulcal depth and both annotations of a hemisphere must hold the same number of vertices, and both surfaces the same triangles (`subject`).

The anatomy is then built as a fitted and registered scan's is (`buildAnatomy`, `scanFiles`), with all five atlases at the first opening. `statistics.json` records the cortex as `subject` and the atlases the folder gave as annotations (`folder_atlases`), and `manifest.json` › `anatomy.reconstruction` names the folder's files. The Statistics sheet gives the surface areas, FreeSurfer's thickness, the voxel counts and FreeSurfer's [global and regional volumes](#global-and-regional-volumes), with the intracranial volume, and its [quality measures](#quality-measures). It shows no caution on contrast, unparcelled surface or voxel size, which bear on MindSnap and TopoFit, and no registration check. The surface areas are of the whole surface, medial wall included, where `aparc.stats` gives the cortex alone. **Download labels and surfaces (ZIP)** saves the subject as Planum shows it, an [archive](#exported-files) it reads back.

### Segmentation

`buildScan` (`open.ts`) calls `brainchop.segment` with `model: 'mindsnap'`, `saveConform: true` and `worker: true`. Brainchop conforms the scan to FreeSurfer's grid, 256³ voxels of 1 mm in LIA orientation (left, inferior, anterior), runs MindSnap on it in its own worker and returns the labels on that grid, after its class-aware connected-component cleanup. It runs on WebGPU where it can and on WebGL 2 otherwise. Its multi-threaded CPU backend needs a cross-origin isolated page, which Planum is not, so a device with neither graphics backend is refused (`device`). Brainchop's worker and graphics device are released as soon as it returns.

`readLabels` maps the 104 classes to FreeSurfer codes (`MINDSNAP_CODES`): 1001–1035 and 2001–2035 for the Desikan-Killiany regions, without 1004 and 2004, and the aseg codes for the rest. Three checks follow, and each stops the scan:

- The labels' grid must be 256³ with FreeSurfer's conformed axes, to 10⁻⁴.
- The centre of that grid and the centre of the scan as Planum reads it must lie within 0.1 mm (`checkPlacement`). Brainchop places its grid by the qform where `qform_code` exceeds `sform_code`, and Planum by the sform, as nibabel does. A header whose two transforms place the scan apart is refused (`placement`), because the labels would not lie on the scan.
- The labels must hold cerebral white matter (codes 2 and 41) and cortex in each hemisphere, and at least half of MindSnap's 103 classes (`checkLabels`). Otherwise the file is refused as not a T1-weighted scan of a head (`input`). A volume that is not a head leaves most classes out. MindSnap labels whatever it is shown, so this is no test of contrast.
- The contrast is measured on the labels (`whiteToCortex`): the median of the conformed scan in cerebral white matter, divided by its median in the cerebral cortex. White matter is the brighter on a T1-weighted scan. The ratio is kept with the scan's statistics, and the **Statistics** sheet cautions [below 1.15](#contrast). The file still opens.

### The T1 on the labels' grid

`resample` (`conform.ts`) samples the reader's volume at each conformed voxel centre by trilinear interpolation, a corner outside the volume counting as 0, as `scipy.ndimage.map_coordinates(order=1, mode='constant')` does. A voxel that is not a number counts as 0 too, so a background of NaN is not spread into the voxels beside it. `toBytes` scales the result linearly so that the median of the voxels labelled cerebral white matter reads 144, clips at 255 and sets negative and non-finite values to 0. The value 144 is the median of CDMD `sub_013`'s `orig.mgz` under aseg's cerebral white matter, the scan the [linked MRI](linked-mri.md)'s window and the cortex's shading were set on. No bias field is corrected.

### FreeSurfer licence

TopoFit and the registration tools are FreeSurfer's, and FreeSurfer asks each user to [register](https://surfer.nmr.mgh.harvard.edu/registration.html) for a licence file. The dialog takes the reader's `license.txt` once. `licenceAccepted` (`register/chain.ts`) runs `mris_curvature` on a six-vertex surface under it, so FreeSurfer's own check (`chklc`) decides. That check does not verify the old three-line format on this platform, so a file with fewer than four values is refused before it. An accepted licence is kept in the browser's local storage (`planum.freesurfer-licence`) until **Remove licence**, and is not uploaded. Each tool reads it as `$FREESURFER_HOME/license.txt` in its own in-memory file system and checks it when it opens a surface. Without a licence the scan runs no FreeSurfer code: MindSnap labels it, and its cortex is meshed from the labels.

### Cortical surfaces

Where WebGPU has an adapter and a licence is loaded, `fitSurfaces` (`topofit/surfaces.ts`) fits both hemispheres with TopoFit. `topofit/preprocess.ts` ports the preprocessing of `deepsurfer`'s `align.estimate` and `topofit.estimate`:

1. The conformed bytes are reoriented to RAS (right, anterior, superior) and every second voxel is kept, a 128³ grid of 2 mm. Intensities are shifted to a minimum of 0, divided by their 0.99 quantile and clipped to 0–1 (`alignInput`).
2. `align.onnx` returns 24 points on that image, 12 per hemisphere, each with a weight. A weighted least-squares fit of each hemisphere's 12 points to the template's (`fitAffine`) gives the affine from the template to the scan.
3. The template's hull, carried through the affine and widened by 14, 14 and 12 voxels, gives the hemisphere's crop of the 1 mm grid, grown to a multiple of 16 voxels on each axis (96 × 128 × 176 voxels on CDMD). The right hemisphere is mirrored first, so that one model fits both. The crop is scaled to 0–1 by its minimum and maximum (`topofitInput`).
4. `topofit.onnx` deforms the template from its 120 base triangles through six subdivisions (`templateTopology`) to 245,762 vertices and 491,520 triangles, and returns that mesh twice, as the white surface (`interior`) and as the pial surface (`exterior`). The two share their vertices' order and their triangles. They are carried to FreeSurfer's surface RAS (tkregister) in millimetres.

`deepsurfer`'s two models use operations that `onnxruntime-web`'s WebGPU provider lacks or runs slowly. `scripts/prepare_scan_topofit.py` runs them on CDMD `sub_013`'s `orig.mgz` as `dsurffe fit-cortex` does and rewrites those operations: each edge convolution as two linear maps over a padded neighbour table, mesh pooling as a padded gather and a maximum, grid sampling as trilinear interpolation from gathers, and each 3 × 3 × 3 convolution as three 2-D convolutions over depth slices. It exports the graphs only if the rewritten models' surfaces and alignment points lie within 0.001 mm of `deepsurfer`'s. On CDMD they lie within 0.0003 mm, and the script writes `align.onnx` and `topofit.onnx` byte for byte as committed, and `template.json` as committed once Prettier formats it.

One `onnxruntime-web` session exists at a time and is released once it has run, with one GPU dispatch per submission (`maxNumPendingDispatches`), so that no single submission holds an integrated GPU long enough for the system to reset it. The option changes when work is submitted, not what is computed: on CDMD the surface areas are the same to the square millimetre with and without it.

`fittedCortex` (`anatomy.ts`) labels the surface from MindSnap's volume. A vertex takes the first cortical code of its own hemisphere found along its white-to-pial segment at depths 0.5, 0.25, 0.75, 0 and 1 (`PARCEL_DEPTHS`, nearest voxel), and a vertex that finds none is the medial wall. A triangle belongs to the label most of its corners carry. `limitJunctions` relabels triangles until at most three parcels meet at a vertex, the most the border blend draws: where more meet, the triangles of the vertex's least common parcels take its most common one. Two neighbouring vertices can each give the triangle they share to a parcel the other then gives back, so after eight passes the lowest code at a vertex takes the triangles instead; a triangle's code then only falls, and the relabelling ends on any labels. The cortex's T1 shading reads the scan at mid-thickness.

The share of a hemisphere's pial area on which no parcel is found is the medial wall where the surface and MindSnap's cortex agree. `buildAnatomy` measures it on the triangles that take no label of the volume, and `statistics.json` records it (`unparcelled`). Where it is over 15% in a hemisphere (`UNPARCELLED_LIMIT`), the surface and the labels disagree, and the **Statistics** sheet says that the areas are not to be relied on. The bound is not derived. The share is MindSnap's before and after the registration: a registered scan's Desikan-Killiany is `fsaverage`'s, whose medial wall says nothing about the labels.

Cortical thickness is measured between the two fitted surfaces (`vertexThickness`, `thickness.ts`). At each vertex it is the mean of two distances: from the vertex's white position to the nearest pial vertex, and from its pial position to the nearest white vertex. This is FreeSurfer's measure (Fischl & Dale 2000, [10.1073/pnas.200033797](https://doi.org/10.1073/pnas.200033797)), taken between vertices and not between points of the surfaces, and it stops at 5 mm as `mris_thickness` does. The distance between a vertex's own white and pial positions is not used: on the two test scans its regional means were 0.47 to 0.62 mm above FreeSurfer's. A vertex without a parcel of MindSnap's has no thickness, under any atlas. A region's thickness is the mean and standard deviation over its measured vertices (`regionThickness`), unweighted, the standard deviation over their count, as FreeSurfer's tables give them. A region measured on fewer than half of its vertices (`MEASURED_SHARE`) is given none: an atlas carried from `fsaverage` has areas over the hippocampus, which MindSnap does not label as cortex. The half is not derived. Each vertex's thickness is kept as a byte, 255 levels over 0 to 5 mm, and the key spans the measured vertices' 1st and 99th percentiles, out to the half millimetre.

Where WebGPU has no adapter, where no licence is loaded, or where the fit fails on the device, the cortex is meshed from the labels (`marchedCortex`). The pial surface is the marching-cubes surface around a hemisphere's cortical labels and the structures they enclose, the white surface the one around those structures alone, both smoothed as the structures are. A pial vertex takes the code of the voxel inside it and reads the scan 1.25 mm inward along its normal. This cortex follows the 1 mm voxels, and no surface area is measured on it. Both hemispheres are meshed from one grid, so the two surfaces hold the same points where the labels of one side lie against the other's. The border blend counts the parcels of both surfaces at such a point, so each surface keeps one parcel there (`facingVertices`). The dialog, the **Subject** list, the **Statistics** sheet and `statistics.json` › `cortex` (`fitted`, `no-webgpu`, `no-licence` or `fit-failed`) each say which cortex the scan has.

### Structures and volumes

`mesh.ts` ports `extract_structure` and `smooth_display` of `brain_model/surfaces/geometry.py`, the meshing of the published anatomies ([internal anatomy](internal-anatomy.md#method)): marching cubes at 0.5 on each label's padded mask, 16 Taubin iterations with the displacement held to 0.6 voxel, and a pull-back wherever the surface crossed a voxel centre. A structure's volume is its voxel count, in mm³, since the grid's voxels are 1 mm³. Its centroid is the mean of its voxel centres and its anchor its own voxel nearest that, as `brain_model/build.py` places regions.

### Global and regional volumes

`volumes.ts` computes the global measures of `aseg.stats`' header as FreeSurfer 8.2 does (`mri_brainvol_stats`: `ComputeBrainVolumeStats2` in `utils/cma.cpp`, with `KeepCSF=1` as `recon-all` runs it), and names each by FreeSurfer's term (`brainVolumes`). Each voxel is 1 mm³. A label is read as `aseg.mgz`'s code, a Desikan-Killiany parcel of `aparc+aseg.mgz` as cerebral cortex.

| Measure | Definition |
| :--- | :--- |
| `BrainSegVol` | Voxels whose code is in FreeSurfer's `ASegStatsLUT.txt`, without the brainstem (16) and the optic chiasm (85) |
| `BrainSegVolNotVent` | `BrainSegVol` less the lateral and inferior lateral ventricles and choroid plexus (4, 5, 43, 44, 31, 63), the 3rd, 4th and 5th ventricles (14, 15, 72) and CSF (24) |
| `lhCortexVol`, `rhCortexVol` | The volume inside the pial surface less the volume inside the white surface (`MRISvolumeInSurf`) |
| `lhCerebralWhiteMatterVol`, `rhCerebralWhiteMatterVol` | Cerebral white matter and its non-hypointense lesions (2 and 78, 41 and 79), white-matter hypointensities (77) on that side of MNI305's midline, and half the corpus callosum (251–255) |
| `SubCortGrayVol` | Thalamus, caudate, putamen, pallidum, hippocampus, amygdala, accumbens and ventral diencephalon of both sides |
| `TotalGrayVol` | `SubCortGrayVol`, `CortexVol` and the cerebellar cortex (8, 47) |
| `SupraTentorialVol` | `BrainSegVol` less the cerebellum (7, 8, 46, 47) |
| `EstimatedTotalIntraCranialVol` | 1948.106 cm³ over the determinant of `talairach.xfm`'s linear part (`MRIestimateTIV`), FreeSurfer's scale factor for this transform |

`CortexVol` and `CerebralWhiteMatterVol` are the sums of their two sides. A hypointensity's side is the sign of its MNI305 x: `talairach.xfm` applied to the voxel's scanner position (`mniX`). A folder without `talairach.xfm` gives no intracranial volume, and no side of the white matter where any voxel is labelled 77. None of these measures uses partial-volume correction. The structure rows of `aseg.stats` do, which is why the sheet's structure volumes differ from them.

Each cortical region's grey-matter volume is `aparc.stats`' `GrayVol` as `mris_anatomical_stats -no-th3` computes it (`vertexGrayVolume`). A triangle holds the mean thickness of its three corners times its area. That product is averaged over the white and pial surfaces, and a third of it goes to each corner. A region's volume is the sum over its vertices, given where its thickness is (`regionThickness`).

A FreeSurfer subject folder gives every measure, the intracranial volume included, and each region's `GrayVol` on every atlas. A scan segmented here gives the measures that came within 5% of FreeSurfer's on three heads ([below](#global-volumes-and-grayvol)): `BrainSegVolNotVent`, `CerebralWhiteMatterVol` and its sides, and where TopoFit fitted the cortex `CortexVol`, its sides and `TotalGrayVol` (`SCAN_VOLUMES`). MindSnap labels almost none of the CSF outside the brain, so `BrainSegVol` and `SupraTentorialVol` are not given. Nor are `SubCortGrayVol`, a region's `GrayVol` or an intracranial volume. `statistics.json` records the measures (`volumes`) and each region's `GrayVol` (`gray_volumes`).

### Curvature

`curvature.ts` ports FreeSurfer 8.2's curvature of a surface, as `mris_anatomical_stats` computes it on `?h.white` before it writes `aparc.stats` (`MRIScomputeSecondFundamentalForm` over each vertex's neighbours up to two edges away, `utils/mrisurf_metricProperties.cpp`). A vertex's normal is the normalised sum of its triangles' unit normals, and its area a third of theirs. The heights of its neighbours over its tangent plane are fitted by least squares with z = A u² + 2B uv + C v². The principal curvatures k1 and k2 are the eigenvalues of 2 [[A, B], [B, C]], the larger in magnitude first. Where the fit's normal matrix has a condition number of 500,000 or more, they are the largest and smallest height over squared distance instead. The mean curvature H is (k1 + k2) / 2 and the Gaussian curvature K is k1 k2. H is negative on a gyral crown and positive in a sulcus, FreeSurfer's sign. No curvature file is read: `mris_anatomical_stats` reads none either.

A region's columns are `aparc.stats`' (`regionSurface`). `NumVert` counts its vertices. `SurfArea` sums their areas on the white surface. `MeanCurv` and `GausCurv` are the mean over its vertices of |H| and |K| times the vertex's area, under FreeSurfer's units, mm⁻¹ and mm⁻². `FoldInd` is the sum of area × |k1| × (|k1| − |k2|) over 4π, and `CurvInd` the sum of area × K where K is positive, over 4π. A subject folder gives all six on every atlas, on its own white surface. A scan gives `SurfArea` alone, on TopoFit's white surface, whose curvature is not computed (`SCAN_SURFACE_COLUMNS`, [below](#curvature-and-the-other-aparcstats-columns)). `statistics.json` records them by region (`surface_measures`).

### Quality measures

`quality.ts` gives five of FreeSurfer 8.2's measures of a reconstruction's quality, each as FreeSurfer defines it and under its name. The sheet gives the figures and grades none of them.

| Measure | Definition | Subject folder | Scan processed here |
| :--- | :--- | :--- | :--- |
| Grey–white contrast (`pctsurfcon`) | At each vertex of `?h.cortex.label`, 100 (W − G) / ((W + G) / 2). W is the scan as acquired (`rawavg.mgz`) read 1 mm inside the white surface along FreeSurfer's vertex normal, G the same scan read 0.3 of the thickness outside it, both trilinearly (`mri_vol2surf --regheader`). A region's figure is the mean and SD of its vertices, and a hemisphere's the mean over its Desikan-Killiany regions' vertices, as `mri_segstats --annot aparc` writes `?h.w-g.pct.stats` | Read from `?h.w-g.pct.mgh` | Computed on the file as read, along TopoFit's white surface with its thickness; a vertex without a thickness is off the cortex |
| Grey/white and grey/CSF CNR (`mri_cnr`) | (G − W)² / (σG² + σW²) and (G − C)² / (σG² + σC²) over a hemisphere's vertices: G read at every white and pial vertex, W 1 mm inside the white surface, C 1 mm outside the pial surface; means and population variances | Computed on `orig.mgz` | Not given |
| White-matter SNR (`wm-anat-snr`) | The mean of `norm.mgz` over its SD (n − 1) in the white matter of `aparc+aseg.mgz` (2, 41, 7, 46, 251–255, 77, 78, 79), eroded three times over the 26-neighbourhood | Computed on `norm.mgz` | Not given |
| Euler number (`mris_euler_number`) | Vertices − edges + triangles of `?h.orig.nofix`, the white surface before topology correction: 2 for a sphere, 2 less for each handle | Computed from `?h.orig.nofix` | None |
| Topological defects | The defects `mris_fix_topology` found, the distinct labels of `?h.defect_labels` | Read from `?h.defect_labels` | None |

A figure read from a file is FreeSurfer's own. `recon-all` runs neither `mri_cnr` nor `wm-anat-snr`, so both are computed on the folder's volumes. The Euler number is computed because no file of the folder records it. A region's statistics and the SNR are rounded to single precision where FreeSurfer's are (`segStats`). A folder that lacks a measure's file gives no figure for it, and the sheet names the file. TopoFit deforms a template whose topology is fixed, so a fitted scan has no surface before correction: no Euler number and no defects. A cortex meshed from the labels has no white or pial surface, so it gives no contrast either. On a scan processed here the CNR and the SNR differed from FreeSurfer's by more than 20% on two of the [three test heads](#quality-measures-against-freesurfer), so neither is given (`SCAN_QUALITY`). `statistics.json` records each measure, or why it is absent (`quality`).

### Fold shading

A published cortex is darkened in its sulci by its [openness](dissection-and-display.md#cortical-openness), the share of the sky each pial vertex sees past its own hemisphere's folds. A scan's cortex carries the same field, cast on its own pial surfaces with the open anatomy's `appearance.occlusion`: a radius of 10 mm and 256 directions.

`castOpenness` (`occlusion.ts`) ports `cortical_openness` of `brain_model/surfaces/shading.py`. From a point 0.01 mm off each vertex along its angle-weighted normal, as trimesh computes it, a ray leaves in each direction of the Fibonacci lattice that points out of the surface. A ray stopped at distance $r$ by either face of a triangle counts $\min(r / R, 1)$ open, weighted by its cosine. The rays cross a uniform grid of cells a twelfth of the radius wide. The grid lists each triangle in the cells its plane crosses, and a ray tests a triangle once.

`castSurfaces` splits the cast over up to eight workers, worker $k$ taking every $n$-th vertex from $k$, so the values do not depend on the number of workers. The scan's worker builds the anatomy beside them once each has its job (`shadedAnatomy`, `anatomy.ts`). `shadeCortex` then writes each parcel vertex's `_OPENNESS` from its surface vertex. An openness that is not one share per vertex stops the build.

A subject folder and a cortex meshed from the labels are cast before they open. A scan being registered opens unshaded, every vertex fully open, and is cast when it is rebuilt with its atlases: the cast of TopoFit's 491,524 vertices [held the first view back](#openness-on-a-scan) by a median of 6.1 s.

### Opening the anatomy

`scanFiles` (`files.ts`) writes the files of the [Data](#data) table, gzipping each volume and recording its SHA-256 as the published records do. The store (`user-scan.svelte.ts`) serves them from memory and re-mounts the page on `anatomy=your-scan`. A link keeps the view but not the scan: opened elsewhere, or after a reload of a scan that is not [kept](#keeping-the-scan-in-the-browser), it shows the default anatomy.

Where a registration runs, the files are built twice (`buildScanFiles`, `scan.ts`). The first build, without the `fsaverage` atlases, opens the scan as the registration starts. The second, with them, is staged (`stageLocalFiles`, `local-anatomy.ts`) and adopted when the page next opens the scan (`adoptStagedFiles`), so a view never reads files of two builds.

### Keeping the scan in the browser

**Subject** › **Keep in this browser**, offered while the scan is the subject, saves the built files of the [Data](#data) table in the browser's IndexedDB, in the database `planum-kept-scan` (`keepScan`, `kept-scan.ts`). The scan file is not saved. One scan is kept at a time, and keeping another replaces it. A scan kept while it is registered is saved again with its atlases when the registration ends. While another subject is open, **Subject** names the kept scan with its size and offers **Remove from this browser**.

A note in local storage, `planum.kept-scan`, holds the anatomy's name, the file's name, the size of the files and an identifier drawn when the scan is kept. A page reads the note again when another tab changes it. The open scan counts as the kept one while the note carries its identifier, so a scan that another tab replaced or removed is not saved again. A page that starts on another subject lists the scan under **Subject** from the note alone. The files are read back when the page starts on `anatomy=your-scan` (`restoreKeptScan`), and nothing is computed again. **Remove from this browser** deletes the files and the note, and the scan stays open until the page reloads.

A browser can clear a site's storage on its own. A kept scan whose files are gone is forgotten, and the page opens the default anatomy.

On the AOMIC test scan in Chromium 156 on an Apple M5, one run each: the files of a cortex meshed from the labels take 56 MB, were saved in 0.2 s, and the reloaded page was ready 0.5 s later. Fitted and registered, with its five atlases, they take 230 MB, were saved in 0.6 s, and the reloaded page was ready in 0.8 s. That registration had taken 278 s.

### Registration to fsaverage

Where the surfaces were fitted, FreeSurfer 8.2's tools, compiled to WebAssembly, register each hemisphere to FreeSurfer's folding atlas (`register/chain.ts`). `mris_remesh --edge-len 0.9` first remeshes the fitted white surface, 245,762 vertices, to a mean edge length of 0.9 mm, about 95,000 vertices. `mris_smooth`, `mris_inflate`, `mris_curvature`, `mris_place_surface`, `mris_sphere` and `mris_register` then run on the remeshed surface. `carrySphere` (`fsaverage/read.ts`) carries the registered sphere back to TopoFit's vertices, each taking the sphere position of the closest point of the remeshed surface. The two hemispheres run in parallel, each in its own worker. Destrieux, HCP-MMP, Julich-Brain and Schaefer are then read from `fsaverage` through the registered sphere. A registration that fails leaves the scan open on Desikan-Killiany. The other hemisphere's worker is stopped, a notice says so once the scan is shown, and the Atlas list keeps the line with **Try again**, which processes the scan's file again without opening the scan anew. The cause is logged to the browser's console; the line does not tell a tool that could not be fetched from a registration that stopped.

`mris_register` reports each hemisphere's distance error and `mris_sphere` its folds. The **Statistics** sheet says that a registration is outside the test scans' range where a hemisphere's distance error is more than 0.5 points above the highest of the [two test scans](#the-registration-routes-test-scans) (20.07% left, 19.99% right) or where it has more folds than they left, which is none (`fitOutsideTested`, `statistics.ts`). Two runs of `bert` differed by 0.11 points on the right hemisphere (19.99 and 20.10%).

Registered on the fit's 61,442-vertex mesh, only Desikan-Killiany and Destrieux came within 90% of FastSurfer's agreement with FreeSurfer on the [two test scans](#the-registration-routes-test-scans). Remeshed, all five do, the lowest ratio 0.94 (Julich-Brain on `bert`). The 0.9 mm edge length was chosen on those two scans, among 1.1, 1.0, 0.9 and 0.75 mm. On CDMD `sub_013`, which did not set it, all five atlases also come within 90%, the lowest ratio 0.93 (Julich-Brain).

`scripts/scan-tools/` builds the tools from FreeSurfer's source at tag v8.2.0 with Emscripten 7.0.1: `fs-wasm.patch` extends FreeSurfer's platform conditionals to Emscripten, and the `Makefile` compiles the tools without OpenMP and without ITK's image classes. The licence check (`chklc`) is kept, built as FreeSurfer builds it without `FIPS_SUPPORT`, which needs no OpenSSL. Two builds of the recipe give the same bytes. `notice.py` writes `NOTICE.txt`, and `stamp.mjs` writes the terms into each tool and copies the folding atlases.

### Sulcal depth

A cortex that carries FreeSurfer's sulcal depth offers **Colour** › **Morphometry** › **[Sulcal depth](sulcal-depth.md)**, as a published anatomy does. A subject folder gives `surf/?h.sulc` as it stands.

A scan fitted in the browser has none until its registration. `mris_inflate` writes the depth as it inflates a surface, and its scale follows the mesh inflated: against FreeSurfer's own surfaces, the depth of the registration's 0.9 mm mesh is 7 to 9% too deep on the three [test scans](#sulcal-depth-on-a-scan). Each hemisphere's worker therefore remeshes the fitted white surface a second time, to 0.75 mm edges and about 141,000 vertices, close to the vertex count of FreeSurfer's own surface, and runs `mris_smooth -n 3 -nw` and `mris_inflate` on it, on files apart from the registration's (`STEPS`, `register/chain.ts`). `carryValues` (`fsaverage/read.ts`) reads the depth at each fitted vertex's closest point on that mesh. The scan first opens without a depth, and carries it once its atlases are shown.

The depth is in millimetres. `manifest.json` › `appearance.field_ranges._SULC` records its lowest and highest value over both hemispheres, and each parcel vertex's `_SULC` is its share of that span, which the cortex shader decodes as it does a published anatomy's (`sulcalDepth`, `anatomy.ts`). The key spans the larger magnitude, out to the whole millimetre. A depth that one hemisphere lacks, that is not one value per vertex, not finite or the same everywhere stops the build. A cortex meshed from the labels carries the neutral value and offers no depth.

The fold shading reads the depth as on a published anatomy. Its larger part is the cortex's [openness](#fold-shading): from above in the tissue colours, the depth alone lowered the mean brightness of `ds117` by 0.2%.

### Group tables

The default anatomy publishes nine tables of group data keyed by region id. On the regions of the five `fsaverage` atlases and of aseg, each table is the same on CDMD and on the MNI template, row for row: a row belongs to an atlas area or a structure, not to a brain. `scanTables` (`tables.ts`) gives each region of the scan the row of its id. A table none of whose regions the scan draws is left out, so a scan without a registration carries the rows of its structures and its Desikan-Killiany parcels alone.

| Table | Rows | On a scan |
| :--- | :--- | :--- |
| CAB-NP networks ([functional networks](functional-networks.md)) | HCP-MMP areas | Registered |
| [Functional divisions](functional-divisions.md) | HCP-MMP areas | Registered |
| Term search ([functions](functions.md)) | HCP-MMP areas and aseg structures, with tables on the four other atlases | Registered |
| [Receptor fingerprints](receptor-fingerprints.md) | Julich-Brain areas and four aseg structures | The structures always, the areas once registered |
| [Stimulation responses](stimulation-responses.md), Lyu et al. | Destrieux parcels and twelve aseg structures | The structures always, the parcels once registered |
| [Stimulation responses](stimulation-responses.md), F-TRACT | Julich-Brain areas | Registered |
| [Functional connectivity](functional-connectivity.md) | Julich-Brain areas | Registered |
| Network matrix ([functional networks](functional-networks.md)) | Schaefer's 200 parcels by Yeo network, no region of the anatomy | Registered, with the Yeo networks |
| [Cortical layers](cortical-layers.md) | Parcels of the five atlases | Desikan-Killiany always, the others once registered |

One value in these tables is a brain's own. F-TRACT sets each delay against the distance between the two areas' centroids, and `scanFtract` measures that distance between the scan's centroids, to 0.1 mm. An F-TRACT parcel whose area the scan lacks takes no region. The term search and the connectivity table address regions by position, so their rows are counted again on the regions kept (`scanTerms`, `scanConnectivity`), and a term that reaches no region of the scan is left out.

### Group maps

A scan that carries `fsaverage`'s atlases, registered in the browser or read from a subject folder, also carries three maps that a published anatomy draws per vertex. Each is built on the scan's own vertices by the rule the Python build applies to an anatomy (`group-maps.ts`, `fittedAtlases`).

Yeo's 17 networks come from the Schaefer parcels. The default anatomy's record of each Schaefer parcel holds its name in the parcellation's 17-network order, and the third field of that name is the network (`network17Of`), as `brain_model/layers/networks_17.py` reads it. Each vertex takes the network of the parcel it carries, and the medial wall takes none. `networks-17-<atlas>.field` holds a byte per vertex of each atlas's cortex, and `networks-17.json` counts each region's assigned vertices per network, most first (`networkCounts`).

The language network comes from `language.bin`. Each vertex reads the byte of its nearest `fsaverage` vertex on its `sphere.reg` (`readLayers`), the transfer the atlases use. A vertex that Desikan-Killiany labels as no region, the medial wall, is 0. The record's figures follow `brain_model/layers/language_network.py`. Areas are a third of each triangle's area at each corner, on the surface midway between white and pial (`midThicknessAreas`). Each hemisphere's shares are of its cortex area at or above 0.1, 0.25 and 0.5 of the group, and the left share is the left hemisphere's part of the value summed over cortex area (`languageSummary`). `language-network.volume` gives each cortex voxel the byte of its nearest pial or white vertex, for the linked MRI.

The body map comes from `body.bin`. `scripts/prepare_scan_fsaverage.py` applies the build's rule (`brain_model/layers/body_map.py`) at every `fsaverage` vertex: the movement whose group z is largest among the opposite foot, the opposite hand and the tongue, where that z reaches the floor, and for each movement whether its own z reaches it. A vertex reads the byte of its nearest `fsaverage` vertex, so it holds the movement the build gives it from that vertex's three z values. The central strip is the scan's own: its cortex vertices under Destrieux's five strip labels (`centralStrip`), from the folder's annotation or carried by the registration. A vertex on the strip keeps its movement, and every other vertex is 0 (`bodyCodes`). The record gives the strip's area, the share of it assigned, each movement's area and the share of each movement's cortex above the floor that lies off the strip, on the mid-thickness areas (`bodySummary`). `body-map-<atlas>.field` holds a byte per vertex of each atlas's cortex. A strip on which a movement wins no vertex stops the scan, as it stops the build.

The build holds a published anatomy's language map to four checks: its left share against `fsaverage`'s, its core parcel, its profile over parcels and its landmark parcels. It holds the body map to four more: the order of the movements along the strip, each movement in one piece, the movement that wins the paracentral and the subcentral gyrus, and each movement's size. The browser runs none of them on a scan. The [gate](#body-map-on-a-scan) ran the body map's four on the test scans. The visual field map is [not carried](#visual-field-map-not-carried).

### Maps and coordinates on a scan

A scan with surfaces, fitted by TopoFit or read from a subject folder, offers **Add** › **Overlay** and **Coordinate**. A published anatomy reads a map through its registration to a template. A scan has no such registration. It reads a map where the map's header places it, in scanner RAS millimetres of the file or folder the brain was made from. A statistical map of the same session, a mask drawn on the T1 and a map resampled to the T1 are in that space.

The conformed grid keeps the scanner's axes. A scanner point $\mathbf{p}$ therefore lies at $\mathbf{q} = \mathbf{p} - \mathbf{c}$ in surface RAS, where $\mathbf{c}$ is the grid centre's place in the scanner, FreeSurfer's `c_ras`. The manifest publishes this translation as the scan's one coordinate space, bounded by the box of the labelled voxels widened by 4 mm (`scannerSpaces`). The build stops if the grid's axes are not the conformed ones. The [overlay](overlays.md) then reads the map as on the [MNI template](overlays.md#on-the-mni-template), at a scale of 1 and with no field: each cortex vertex takes the mean of 10 samples from its pial to its white position, cut faces and the linked MRI read the map resampled at 1 mm, and the cluster table gives peaks in scanner millimetres. A coordinate is moved by the same translation and reported within 5 mm, as [published coordinates](published-coordinates.md) are.

A scan's parcels keep whole triangles of the surface, so every parcel vertex is a surface vertex. Each atlas writes `cortex-<atlas>.vertices`, the surface vertex of each parcel-mesh vertex as a 32-bit integer, 1.1 to 1.2 MB an atlas. The viewer checks each listed vertex against the pial surface's position before it draws a map (`listedParents`). A cortex meshed from the labels has no white surface under each vertex and offers neither tool.

### MNI152NLin2009cAsym on a subject folder

FreeSurfer 8.2's `recon-all` registers the subject to MNI152NLin2009cAsym with SynthMorph and leaves the warp in the folder, `mri/transforms/synthmorph.1.0mm.1.0mm/warp.to.mni152.1.0mm.1.0mm.nii.gz`. Planum reads that registration and does not run it. Where a folder holds the file, the page reads it with the subject's files, and the scan worker turns it into a coordinate field in the format the published anatomies use ([published coordinates](published-coordinates.md#field-sampling)) (`templateSpace`, `mni.ts`). A folder without the file opens with the scan's own space alone.

The file must be a single NIfTI-1 file of 193 × 229 × 193 × 1 × 3 float32 values with intent 1006 (a displacement vector), the template's 1 mm grid as its sform, no scaling, and exactly 102,360,252 bytes of data after its header (`checkHeader`). Its value at a template point is the scanner RAS position the point lands on, minus the point. The registration's target is FreeSurfer's crop of the template, the box from (−76, −112, −76) to (75, 76, 85) mm. Outside it the file holds filler, which carries each voxel to the folder's voxel (0, 0, 0). Every voxel outside the box must be filler and none inside it, which also checks that the warp was written on this folder's grid.

The nodes lie every 1.5 mm from (−76, −112, −76) mm, 101 × 126 × 108 of them, all inside the box. A node's displacement is the warp at the node, read trilinearly, minus `c_ras`, stored in hundredths of a millimetre and rounded half to even. A node carries it only where it lands closer than 4 mm to the centre of a voxel that `aparc+aseg.mgz` labels. A published field measures the same 4 mm margin on the template's brain mask, which the browser does not hold. The folder's own labelled brain gives that margin on the brain a coordinate is placed on. A coordinate that needs a node without a displacement is refused, not extrapolated.

Two checks follow. Over each cell whose eight nodes carry a displacement, the determinant of the map from nodes to surface RAS, by forward differences at the cell's first node, must be positive; one folded cell refuses the space. Over the nodes whose landing voxel `aparc+aseg.mgz` gives a side, at least 98% must land on the side their MNI x gives (`hemisphere_agreement_min` of [`config/coordinate-spaces.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/coordinate-spaces.yaml)). The space's registration record gives the nodes carried, that agreement, the nodes it was counted over and the smallest determinant. The warp's 102 MB of values are inflated one slice at a time and never held whole. The build holds about 120 MB, the compressed file among it, and releases it once the field is written.

The manifest lists the scan's own space first, still what a coordinate without a space reads as, then MNI152NLin2009cAsym with its field, `coordinates-mni152nlin2009casym.field` (8,246,448 bytes decoded, 3.5 to 3.8 MB gzipped on the test folders). A warp that fails a check is named with its reason in `warp_refused`, and the folder opens without the space. A coordinate given in MNI152NLin2009cAsym is placed through the field as on a published anatomy. A map in the template is read through the field inverted by Newton's method ([overlays](overlays.md#field-inversion)). A folder offers no unstated MNI and no SPM12 space.

### Exported files

**Statistics…** › **Download labels and surfaces (ZIP)** saves the scan, its labels and, where the cortex has surfaces, the surfaces, `sphere.reg`, the thickness, the atlases and the cortex (`scanExport`, `export.ts`). The archive is made when asked for, from the anatomy's own files. It holds one folder named after the scan's file (`sub-01_T1w-planum/` for `sub-01_T1w.nii.gz`), laid out as a FreeSurfer subject, which FreeSurfer's tools read in a `SUBJECTS_DIR`:

| File | Content |
| :--- | :--- |
| `mri/orig.mgz` | The T1 on the conformed grid as the scan shows it, one unsigned byte per voxel (`toBytes`), as a gzipped MGH volume. Its header states each axis's voxel size and direction and the grid centre's place in scanner RAS (`c_ras`), and its footer a field of view of 256 mm |
| `mri/aparc+aseg.mindsnap.nii.gz` | MindSnap's labels as FreeSurfer's codes on the whole conformed grid (256³ voxels of 1 mm, LIA), a gzipped NIfTI-1 volume of 16-bit integers. Its sform is the matrix of the labels Brainchop wrote, so the volume lies on the scan in scanner RAS. A subject folder's labels are `mri/aparc+aseg.planum.nii.gz`: its `aparc+aseg.mgz` with the codes the anatomy keeps (`subjectCodes`) |
| `surf/lh.white`, `surf/lh.pial`, `surf/rh.white`, `surf/rh.pial` | Where the cortex has surfaces: each as a FreeSurfer triangle file in surface RAS, TopoFit's 245,762 vertices or the subject's own. After the faces each file states the conformed grid as FreeSurfer's volume geometry, whose `c_ras` places the surface in scanner RAS, and names `../mri/orig.mgz` |
| `surf/lh.sphere.reg`, `surf/rh.sphere.reg` | Once the scan is registered, and of a subject folder: each white vertex on the sphere registered to `fsaverage`, with the white surface's faces and geometry. `mri_surf2surf` and `mris_apply_reg` map values between the scan and `fsaverage` through it |
| `surf/lh.thickness`, `surf/rh.thickness` | The [thickness](#cortical-surfaces) at each vertex in millimetres, as a FreeSurfer curvature file; 0 where no parcel was found |
| `surf/lh.sulc`, `surf/rh.sulc` | Once the scan is registered, and of a subject folder: the [sulcal depth](#sulcal-depth) at each vertex in millimetres, as a FreeSurfer curvature file |
| `label/lh.<annotation>.annot`, `label/rh.<annotation>.annot` | Each atlas the scan shows, at each vertex, as a FreeSurfer annotation under the atlas's FreeSurfer name (`aparc`, `aparc.a2009s`, `HCPMMP1`, `JulichBrain3.1`, `Schaefer2018_400Parcels_7Networks_order`). Each holds fsaverage's own colour table (`fsaverage/colortables.json`, written by `scripts/prepare_scan_fsaverage.py`), and a vertex without a label holds 0 |
| `label/lh.cortex.label`, `label/rh.cortex.label` | The cortex as FreeSurfer label files, as `recon-all` writes them: each vertex whose Desikan-Killiany label is a cortical region, at its white position to 0.001 mm. The medial wall is left out |
| `stats/planum-statistics.csv` | The measurements of the **Statistics** sheet, as **Download CSV** saves them |
| `provenance.json` | The anatomy's `provenance.json`, with the day of the export and the Planum that made it |
| `README.txt` | The source file, the day of the export, how the scan was made and what each file holds |

Before the registration ends the scan shows Desikan-Killiany alone, and `aparc` is then MindSnap's label at each vertex; the archive then holds no `sphere.reg` and no sulcal depth. Once the scan shows its atlases, all five are carried from `fsaverage` by the registration, `aparc` among them. A cortex meshed from the labels has no surfaces to export, and the control then reads **Download labels (ZIP)**: the README, `provenance.json`, `orig.mgz`, the labels and the CSV. The archive is a ZIP whose entries the browser deflates (`zip.ts`).

The surfaces, the annotations and the thickness are written from files the anatomy keeps for the export alone, in the order of the cortex's vertices, left hemisphere then right: `vertex-white.bin`, `vertex-pial.bin` and `vertex-sphere.bin` (float32 millimetres), `vertex-thickness.bin` (float32) and one `vertex-labels-<atlas>.bin` per atlas (int16).

### Reading an archive back

**Open your scan…** reads an archive Planum saved as the `.zip` it downloaded, chosen or dropped, or as the folder unpacked (`unpacked`, `subjectFolder`, `subject.ts`). `unzip` (`zip.ts`) reads the central directory and inflates each entry with the browser's `DecompressionStream`, and checks its length and CRC-32. It reads stored and deflated entries, an archive another program zipped again among them, and refuses one that is encrypted, split, ZIP64 or compressed another way (`zip`). The folder that holds `README.txt` beside `stats/planum-statistics.csv` is the archive, and its name names the scan. One without `provenance.json` was saved by an earlier Planum and is refused (`archiveOld`), as is one without `surf/lh.white`, a cortex meshed from the labels (`archiveLabels`). A file that the provenance says the archive holds and that it lacks is named (`archiveFile`).

The archive is then read as a [subject folder](#freesurfer-subject-folder) is, through the same code, with what `provenance.json` states. No segmentation model, TopoFit graph or FreeSurfer tool is fetched, and no licence or WebGPU is needed. `sphere.reg` and the sulcal depth are read where the scan was registered, and the atlases are then read from `fsaverage` at each vertex's nearest `fsaverage` vertex on `sphere.reg`, as after the registration; a scan saved before its registration ended reopens on its labels' Desikan-Killiany. Of a subject folder's annotations, only those the folder gave (`folder_atlases`) are read as annotations. `orig.mgz` is read as the bytes the scan showed, and not scaled again. The grid is the provenance's double-precision matrix, which must agree with the volumes' to 0.0001 mm. The input, the cortex, each stage's seconds, the registration's checks and the folder's atlases are the provenance's, and only the building is timed again. `provenance.json` is kept as it was, so an archive saved from the reopened scan states the run that made it. `manifest.json` › `scan_statistics.archive` names the archive, and `anatomy.reconstruction` adds that the files were read back from it.

## Display

**Subject** › **Open your scan…** opens a dialog that states what the file must be and that it stays on the device. **What opens** lists two parts with the status of each. The segmentation always opens. The cortical surfaces and the four further atlases open where the browser has WebGPU and a FreeSurfer licence is loaded, and the dialog says which of the two is missing. The licence row carries its commands (**Choose license.txt…**, **Get a free licence**, **Remove licence**). The time to expect and the method's limits follow, with a link to this page. A file or a DICOM folder is chosen (**Choose a file…**, **Choose a DICOM folder…**), or dropped anywhere on the page while the dialog is open. An archive Planum saved is chosen as its `.zip` or as its folder. While dcm2niix lists DICOM files the dialog shows their number, the share read once a folder of several is, and **Cancel**. Several series are listed under **Choose the T1-weighted series**, and **Open series** converts the one chosen.

While the scan is processed the dialog shows three planes of it, sagittal, coronal and axial, each 256 pixels a side with its orientation letters in the margin. The coronal and axial planes are radiological, the reader's right on the screen's left, and the sagittal plane is seen from the left. The planes show the scan as read, then MindSnap's labels in FreeSurfer's colours over the conformed scan, through the middle of the labelled brain, then each hemisphere's white and pial surface where it crosses them, as soon as it is fitted (`view.ts`). The key under the planes names each layer once it is drawn.

Beside the planes the steps are listed in order with the seconds each took: **Read the file**, **Segment the structures**, **Fit the cortical surfaces** with the hemisphere being fitted, **Register the cortex to fsaverage**, and **Build the 3D view**. A scan run without a licence has neither FreeSurfer step and says so under the steps. A single figure counts the whole scan from 0 to 99% and never falls (`progress.ts`). A step that reports nothing until it ends counts up against the time expected of it, evenly to 80% of the step and then ever more slowly: a rough time for most steps, 0.8 times the reading and segmentation for the fit's alignment, 2.5 times the alignment's own time for the left hemisphere, and the left hemisphere's time for the right. The alignment and the two hemispheres share the fit's part of the figure in the same proportions, 1 to 2.5 to 2.5. The dialog can be closed while the scan runs; the masthead and the **Subject** list carry the figure, **Show processing…** opens the dialog again, and **Cancel processing** stops every worker. Where a registration runs, the scan opens on Desikan-Killiany as it starts and the dialog closes. The **Atlas** list then says that Destrieux, HCP-MMP, Julich-Brain and Schaefer follow, with the figure, and a bar under the masthead's summary carries it. Once they are registered, a notice and the **Atlas** list offer **Show atlases**, which opens the scan again with the five atlases; the view the reader had is kept until then. While a scan runs, the browser asks before the page is reloaded or closed, since either would end it, and a file dropped on the open dialog is not read. A fit that fails is said on its step and under the steps, and the fitted outlines leave the planes. A file that cannot be opened is named with its reason: the device, a model that could not be downloaded, the file, a series, a header placing the scan twice, or a segmentation that stopped. A FreeSurfer volume that cannot be read is told why in its own terms: not an MGH volume, a damaged `.mgz`, a voxel type that is not read, or no orientation. A file that is neither NIfTI nor a FreeSurfer volume is told that `dcm2niix` converts a DICOM series.

Once open, the scan is drawn as any anatomy: Desikan-Killiany on the cortex, the aseg structures beneath it, [cuts](sections-and-cuts.md) capped with the labels, and the [linked MRI](linked-mri.md) on the reader's own T1. The **Subject** list names the file under **Your scan**, says how its cortex was made or that its files were read back from an archive Planum saved, and says whether the scan is gone at the next reload or [kept in this browser](#keeping-the-scan-in-the-browser). **Subject** › **Statistics…** lists FreeSurfer's [global volumes](#global-and-regional-volumes) the scan gives, each under its plain name with FreeSurfer's term beneath and a hemisphere's two sides beneath its total, then each structure's volume by side, and, where surfaces were fitted, each hemisphere's white and pial area and mean thickness, and the pial area, mean thickness and, of a subject folder, `GrayVol` of each region of the shown atlas, each region's white area beneath its pial area. A subject folder's regions also give their vertex count beneath the name, on its own annotations their `ThickStd` beneath the thickness, and their `MeanCurv` with `GausCurv`, `FoldInd` and `CurvInd` beneath it, at the decimals `aparc.stats` prints. Where the table is wider than the sheet, as on a phone, it scrolls sideways on its own with each region's name kept in view. The sheet gives the file's name and grid, how the cortex was made and each stage's time. Last, **Quality measures** lists each hemisphere's [quality measures](#quality-measures) the scan gives, each over the name of FreeSurfer's file or tool, then the white-matter SNR, and says in one sentence for each reason which measures are absent and why. Above the measurements the sheet says where white matter reads less than 1.15 times as bright as the cortex, so that the file does not look T1-weighted (`T1_CONTRAST_LIMIT`), where over 15% of a hemisphere's pial area has no parcel, and where a voxel side is over 1.5 mm, coarser than the scans the method was checked on (`COARSE_VOXEL_MM`, not derived). The CSV gives the white-to-cortex ratio, each hemisphere's share without a parcel, and each region's thickness as a mean and a standard deviation. After those rows come the global volumes, one row each under FreeSurfer's term (`lhCortexVol` with the hemisphere `left`, `EstimatedTotalIntraCranialVol` as `asegstats2table` names it), then each region's `GrayVol`, all in mm³, then each region's other `aparc.stats` columns under FreeSurfer's names and units: `NumVert` (`unitless`), `SurfArea` (`mm2`), `MeanCurv` (`mm-1`), `GausCurv` (`mm-2`), `FoldInd` and `CurvInd` (`unitless`). The quality measures follow under FreeSurfer's names: each hemisphere's `w-g.pct Mean` and each Desikan-Killiany region's `w-g.pct Mean` and `w-g.pct StdDev`, in percent, each hemisphere's `mri_cnr gray/white CNR` and `mri_cnr gray/csf CNR`, the `wm-anat-snr SNR`, and each hemisphere's `orig.nofix Euler number` and `orig.nofix defects`. **Download CSV** saves every measurement, one per row with the scan's file name in its first column so that several scans' sheets can be put together. A region's row also gives the name and the code its atlas's own files give it (`source_name`, `source_code`): `Left-Thalamus-Proper` and 10 as FreeSurfer's colour table lists the structure, `superiorfrontal` and 28 as `aparc` does. FreeSurfer 7 and later name the thalamus `Left-Thalamus`, under the same code. The file is saved in a file named after the scan's (`sub-01_T1w-planum-statistics.csv` for `sub-01_T1w.nii.gz`, `orig-planum-statistics.csv` for `orig.mgz`). **Download labels and surfaces (ZIP)** saves the scan, the labels and, where the cortex has surfaces, the surfaces, `sphere.reg`, the thickness and the atlases as [files other software opens](#exported-files). Of a scan read back from an archive, the sheet first names the archive and says that its times are those of the run that made it, but for building the 3D view, and that measures from files the archive does not hold are not given. **Provenance** says how the scan was segmented and that it is not for diagnosis.

The cortex's sulci are shaded by the openness of the scan's own pial surfaces, as a published cortex's are. A scan being registered is shaded once its atlases are shown.

On a fitted cortex, **Colour** › **Morphometry** offers **Cortical thickness**, drawn as on a [published anatomy](cortical-thickness.md). Its key says that the thickness was measured between the surfaces TopoFit fitted to this scan. A cortical region's **Measurements and source** gives its mean. The medial wall, where no parcel is found, keeps its tissue colour.

A subject folder, and a fitted scan once it is registered, also offers **Sulcal depth** there, drawn as on a [published anatomy](sulcal-depth.md). The key reads the scan's own span.

The [group tables](#group-tables) feed the same sections and colours as on a published anatomy. With `fsaverage`'s atlases a scan also offers **Colour** › **Yeo 17 networks**, each region's 17-network shares under **Functional networks**, **Circuits** › **Maps** › **Language network**, on the cortex and in the linked MRI, and **Circuits** › **Maps** › **Body map**. A scan that shows MindSnap's Desikan-Killiany alone offers none of the three. Once registered, a scan offers the CAB-NP colour and the functional divisions on HCP-MMP, the term search, the network matrix, and on a region's sheet its receptor fingerprint, stimulation responses, functional connectivity and cortical layers.

On a scan with surfaces, **Add** › **Overlay** shows no **Template** list: the popover says that the map is read in the scan's space, and **Map settings** names that space. Its cluster table gives peaks in scanner millimetres, and choosing a peak places a coordinate there. **Add** › **Coordinate** takes scanner millimetres, and its report gives the point entered, where it lands in surface RAS and the regions within 5 mm.

A subject folder with its SynthMorph warp adds a **Space** list to both popovers: **This scan's space**, first and chosen, and MNI152NLin2009cAsym. The note under the list says what the chosen space is. For MNI152NLin2009cAsym it says that the space comes from the folder's own SynthMorph registration, which Planum reads and does not run. A coordinate's report and a map's popover say the same, and the map's key names the space. A map whose field the viewer cannot invert is refused, and **Overlay** says so. **Provenance** gives the share of nodes that land on the matching hemisphere. A refused warp is named, with its reason, in the notes of both popovers and in **Provenance**.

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

This scan is not held out for the surfaces: the route's surface model and registration settings were chosen on it (`scripts/prepare_scan_statistics.py`). The input was FreeSurfer's conformed volume, so the comparison does not test resampling from another grid. The next section opens the scan as it was acquired. The one after it measures two scans that were not used, from their own files.

### The scan as acquired

FreeSurfer reconstructed CDMD `sub_013` from its defaced T1 as acquired, `data/cdmd/input/sub_013_t1w.nii.gz`: 176 × 220 × 220 voxels of 1 mm in LAS orientation, stored as 64-bit floats, with equal qform and sform. Planum publishes the same scan as 16-bit integers, as the MRI of the tract data (`diffusion/cdmd-sub-013/sub_013_t1w.nii.gz`), so a reader can open it. Both were opened as scans, and so were the `orig.mgz` and the skull-stripped `brain.mgz` that `recon-all` wrote from the scan. `scripts/scan-agreement.mjs` opened each in Playwright's build of Chromium 156, headless, on the Apple M5 of [the timings below](#time-and-the-surface-fit-on-two-laptops), and compared it with the published reconstruction as above. Brainchop centres its conformed grid on a scan as FreeSurfer does, so the labels of each lie on FreeSurfer's grid and are compared voxel for voxel. A scan is measured as it first opens, on MindSnap's Desikan-Killiany labels, before its registration.

| Input | 32 structures, median Dice (range) | Smaller than FreeSurfer's; median difference | Desikan-Killiany, median Dice (range) | Pial area relative to FreeSurfer, left / right |
| :--- | :--- | :--- | :--- | :--- |
| The T1 as acquired, 64-bit floats | 0.861 (0.637–0.943) | 24 of 32; −8.5% | 0.803 (0.648–0.905) | −3.1% / −3.2% |
| The published copy, 16-bit integers | 0.861 (0.642–0.943) | 24 of 32; −8.7% | 0.803 (0.649–0.905) | −3.1% / −3.2% |
| FreeSurfer's `orig.mgz` | 0.861 (0.641–0.943) | 24 of 32; −8.6% | 0.802 (0.647–0.906) | −3.0% / −3.1% |
| FreeSurfer's `brain.mgz`, skull-stripped | 0.856 (0.614–0.941) | 22 of 32; −5.7% | 0.788 (0.625–0.898) | −3.3% / −3.6% |

Opened as acquired, the scan is conformed by Brainchop and resampled by Planum, not by FreeSurfer. Inside FreeSurfer's labels its conformed bytes correlate with `orig.mgz` at r = 1.0000 and differ from them by 2.3 of 255 on average: the two programs scale intensities to bytes differently. Its 32 volumes differ from those of `orig.mgz` by a median of −0.1%, from −0.9% (third ventricle) to +0.8% (left cerebellar white matter), and its surface areas by 0.1% or less. Each file gave the same figures when opened a second time.

The first tables were measured on the AMD laptop of the timings below. On the M5, `orig.mgz` gave their four surface areas to the last digit and their 36 volumes within 0.6%, with a median of 0.1%. The skull-stripped `brain.mgz` is opened too. Its volumes differ from those of `orig.mgz` by a median of 3.6% in absolute value, from −7.7% (left hippocampus) to +11.0% (left cerebellar white matter), and its Desikan-Killiany agreement is lowest at the right frontal pole (0.625).

### A DICOM series

Four criteria were written before any series was made or converted. No DICOM copy of a test scan existed, so two were written (`writeSeries`, `dicom-test-support.ts`), each as one classic MR image per slice: CDMD `sub_013`'s T1 as acquired, rounded to unsigned 16-bit integers, and the same voxels under a header turned 6° about the left–right axis with voxels declared 1.2 × 1.1 × 1.1 mm. The command-line dcm2niix v1.0.20250505 is the reference. Volumes are compared reoriented to RAS, by their voxels and by the positions of their eight corners.

| | Criterion | Result |
| :--- | :--- | :--- |
| D1 | The command-line dcm2niix converts each written series to the source's rounded voxels on the source's grid, within 0.001 mm. This checks the writer | Holds: voxels equal, corners within 0.0000 and 0.0007 mm |
| D2 | The page's conversion of each series equals the command line's, within 0.001 mm | Holds: voxels equal, corners within 0.0000 mm on both |
| D3 | The scan opened from the DICOM folder and from the command line's NIfTI gives the same 32 volumes and white-to-cortex ratio | Holds: identical |
| | Against the scan as acquired, every volume is within 1% and the ratio within 0.01 | Fails: 7 of 32 volumes differ by more than 1%, the left pallidum most (1,186 against 1,154 mm³, 2.8%). The median difference is 0.6%, and the ratio is 1.532 on both |
| D4 | A scanner-written folder of a whole session lists its series in the page, its T1-weighted series opens, and its volume equals the command line's | Holds: 4,533 files (2.99 GB), 11 image series; the T1-weighted series (192 files) equal voxel for voxel, corners within 0.00003 mm |

The gate is not passed as written, since the second part of D3 fails. Its cause was looked for afterwards. The scan as acquired is stored as 64-bit floats from −5.5 to 523.8, with 88% of its voxels not whole numbers and 5.1% negative, and the written series holds unsigned integers. A 32-bit float copy of the scan opened with identical volumes. A copy with its negative voxels set to 0 and nothing rounded differed in 31 volumes, by up to 2.3%. A copy rounded to signed integers differed in 30, by up to 2.4%. Multiplying by 8 before rounding did not reduce the difference (up to 3.3%). MindSnap's labels therefore move with small changes of the voxel values, by a median of 0.6% of a structure's volume and up to 3% of a small one's, as between the [two copies above](#the-scan-as-acquired). The conversion adds nothing to this: the series opens as the NIfTI of the same integers does.

The session folder is one Siemens session of this laboratory, read where it lies and not published: a T1-weighted MPRAGE, three field-map series and seven BOLD runs, in ten folders. dcm2niix's guess names the MPRAGE alone `T1w`, and the dialog offered it. Listing the folder took 36 s, after an earlier read of the same files from a USB drive, and the command-line dcm2niix listed it in 22 s. A first read took 233 s with an earlier build that listed the tree as one. Converting the T1-weighted series from its own folder took 0.4 s; from every file of the session it had taken 94 s. From the folder chosen to the open scan, without a licence, the dialog took 43 s.

### A FreeSurfer subject folder

Seven criteria were written before a folder was opened in the page (`gate.json`). Four folders were opened once each on the final code, in headless Chromium on the M5 with no licence in the browser: the FreeSurfer 8.2 subjects of the three test scans (AOMIC, `bert`, ds000117 `sub-01`) and the FastSurfer subject of the AOMIC scan. The anatomy's built files were saved from the page and compared with the folder as nibabel 5.5 reads it.

| | Criterion | Result |
| :--- | :--- | :--- |
| S1 | Every white and pial vertex lies within 0.001 mm of the folder's file, and the triangles are identical | Holds on four: at most 0.000004 mm |
| S2 | Each voxel of the label volume equals `aparc+aseg.mgz` where the anatomy draws that code, and reads 0 elsewhere; each structure's volume is its voxel count | Holds on four: no voxel and no volume differs. Left out: code 77 on the FreeSurfer folders (4 to 57 mm³), and 31, 63 and 77 on the FastSurfer folder (568, 770 and 1,664 mm³) |
| S3 | Desikan-Killiany and Destrieux equal `?h.aparc.annot` and `?h.aparc.a2009s.annot` at every vertex | Holds on four: 100% in each hemisphere |
| S4 | HCP-MMP, Julich-Brain and Schaefer equal the reference annotations (nearest `fsaverage` vertex on `sphere.reg`, in float64) on at least 99.9% of vertices | Holds on the three FreeSurfer folders: 100% in each hemisphere. The FastSurfer folder has no reference annotations and is not scored |
| S5 | Each Desikan-Killiany region's mean and SD of thickness lie within 0.002 mm of `stats/?h.aparc.stats` | Holds on four: means within 0.001 mm, SDs within 0.002 mm, and the thickness at every vertex equals `?h.thickness`. One SD on the AOMIC folder differs by 0.002 mm, the bound itself |
| S6 | The scan is open within 30 s of the folder's choice, with five atlases, no licence, and no request for the MindSnap model, TopoFit's graphs or a FreeSurfer tool | Holds on four: 7.7 to 8.0 s, five atlases, none of those requests |
| S7 | A folder of two subjects, a subject without `rh.sphere.reg` and a label volume on a 2 mm grid are each refused with a message of their own | Holds: three messages, each naming its cause |

Both figures of S5 have three decimals. The scorer first compared them as floats, which read the difference of 0.002 as over the bound; it now compares at six decimals. On `bert` the sheet's left white surface is 90,811 mm², the whole surface's area as nibabel computes it from `lh.white`; `lh.aparc.stats` gives 84,992 mm² for the cortex label alone.

FreeSurfer before 8.2 was not tested, since no such folder is on the machine, and one FastSurfer folder was.

The three FastSurfer 2.6 folders of the test scans were run with `--fsaparc`. A folder as FastSurfer writes it by default was made from each: `aparc+aseg.mgz` and `?h.aparc.annot` replaced by the mapped files, and `?h.aparc.a2009s.annot` left out. The page's own code (`readSubjectFiles`, `buildSubjectFiles`) built each under Node in 10.6 to 10.9 s. Each opens with 62 Desikan-Killiany regions, the three the DKT protocol lacks absent in each hemisphere. Destrieux read from `fsaverage` equals the left-out annotation, which `mris_ca_label` wrote on the same `sphere.reg`, at 84.3 to 84.5% of the labelled vertices on the left and 82.8 to 83.5% on the right. No criterion was set before these were read, and they were not opened in a browser. The check scripts and the results are in `data/cache/your-scan-remesh/freesurfer-2026-12-08/` (`page-check.mjs`, `verify.py`, `results.json`).

### Group maps on a scan

Seven criteria were written before either map was built on a scan (`gate.json`). Four subject folders were opened once each in headless Chromium on the M5: the FreeSurfer 8.2 subjects of the three test scans, and CDMD `sub_013`'s own folder, which the published anatomy is built from. That folder holds no `mri/aparc+aseg.mgz`; FreeSurfer 8.2's `mri_aparc2aseg` made one from its aseg, ribbon, surfaces and Desikan-Killiany annotation. The anatomy's built files were saved from the page and compared with references computed in Python (nibabel 5.5, SciPy's k-d tree in float64). Each field file was read back at the surface's vertices through the positions of the meshes it follows.

| | Criterion | Result |
| :--- | :--- | :--- |
| M1 | Yeo 17 at each vertex equals the network of `fsaverage`'s 17-network-order annotation at the nearest `fsaverage` vertex, read directly and not through the parcels' names, on at least 99.9% of vertices. Each Desikan-Killiany region's counts equal the histogram over `?h.aparc.annot` to 0.1% of the assigned vertices | Holds on the three test folders: every vertex of each of the five atlases' fields, and no count differs (248,434 to 251,620 assigned vertices) |
| M2 | The language byte at each vertex equals the build's: the nearest `fsaverage` vertex's inside `label/?h.cortex.label`, 0 outside it, on at least 99.5% of vertices | Holds on three: every vertex. The vertices Desikan-Killiany labels were exactly those of `cortex.label` |
| M3 | The record's shares at 0.1, 0.25 and 0.5, its maxima and its left share lie within 0.005 of `language_network.describe` and its mass rule on the folder | Holds on three: at most 0.001, on a maximum read from the byte (0.902 against 0.903 on `bert`) |
| M4 | CDMD's folder as a scan: `networks-17.json` within 0.5% of the published counts over the five atlases; the language record within 0.005 of the published one; the language volume equal on at least 95% of the voxels valued in either | Holds: no count differs over 1,273 regions and 992,460 counted vertices; the record is within 0.001; the volume is equal on 98.3% of 364,680 voxels |
| M5 | The AOMIC scan fitted by TopoFit and registered in the browser carries both maps. Its left share lies within 0.02, each hemisphere's share at 0.1 within 0.03, and each of the 17 networks' share of assigned vertices within 0.02 of the same person's FreeSurfer folder | Holds: the scan carried neither map before its registration ended and both after. Left share 0.616 against 0.619; share at 0.1 within 0.004 on the left and 0.008 on the right; the largest network difference is 0.016, Limbic A, lower on the fitted scan |
| M6 | On a scan the viewer draws the 17 networks and lists them on a region's sheet, draws the language network on the cortex and in the linked MRI, and logs no error. A scan with Desikan-Killiany alone offers neither map | Holds on `bert`'s folder: the Yeo 17 colours and key, six 17-network shares on the left supramarginal gyrus, the language panel with the scan's figures (left share 62%), and the map on the three linked MRI planes; no page error. The AOMIC scan offered neither map before its registration ended and both after |
| M7 | The entry stays under 1,373,000 bytes, and a subject folder opens in 30 s or less | Holds: the entry is 1,365,793 bytes, as before, and the four folders opened in 7.4 to 8.4 s |

In M4, 6,051 voxels differ and 5,980 of them hold a value in one volume alone: the published cut takes its cortex voxels from `aparc.a2009s+aseg.mgz`, the scan from `aparc+aseg.mgz`. M5 compares two reconstructions of one person, TopoFit's surfaces under the browser's registration against `recon-all`'s, so it measures how far the route moves the maps, not where language lies in that person. The check scripts and the results are in `data/cache/your-scan-remesh/group-maps-2026-12-08/` (`page-check.mjs`, `verify.py`, `viewer-check.mjs`, `registered-check.mjs`, `registered.py`, `results.json`).

### Body map on a scan

Seven criteria were written before the body map was built on a scan (`gate.json`). The four subject folders of the [group maps' gate](#group-maps-on-a-scan) were opened once each in headless Chromium on the M5, and the built files were compared with references computed in Python from the pinned z maps on `fsaverage` (`data/fsaverage/surf`), which the browser never reads.

| | Criterion | Result |
| :--- | :--- | :--- |
| B1 | The code at each vertex equals `body_map.assign` on the z values of the nearest `fsaverage` vertex, with the strip from `label/?h.cortex.label` and the folder's own `?h.aparc.a2009s.annot`, on at least 99.9% of vertices | Holds on the three test folders: every vertex of each of the five atlases' fields (8,107 to 9,453 assigned vertices a hemisphere) |
| B2 | Each hemisphere's strip area and each movement's area lie within 0.5% of `body_map.describe` on the folder; its assigned share and each off-strip share within 0.005 | Holds on three: every figure equal as published, to 0.1 mm² and 0.001 |
| B3 | The scan's codes, read back at the surface's vertices, pass the build's four criteria on each folder and hemisphere | Holds on three. The median superior coordinate falls from foot to hand to tongue by at least 5.3 mm a step, the distance from the midline rises, each movement's largest piece holds at least 0.961 of its area, and the foot takes all of the assigned paracentral gyrus and the tongue at least 0.882 of the subcentral |
| B4 | CDMD's folder as a scan: the same figures within the same tolerances of the published record | Holds: every figure equal to the published record |
| B5 | The AOMIC scan fitted by TopoFit and registered in the browser carries the map. Against the same person's FreeSurfer folder, each hemisphere's strip area lies within 10%, its assigned share within 0.05 and each movement's area within 20%. On the scan's own surfaces, labels and codes it passes the build's four criteria | Holds. The strip's area differs by 0.3% on the left and 3.2% on the right, the assigned share by at most 0.004, and a movement's area by at most 7.4% (the right tongue, smaller on the fitted scan). The four criteria hold in both hemispheres. The scan opened at 15 s and was registered after 360 s; it listed no body map before and listed it after |
| B6 | On a scan the viewer lists the body map, draws it with the scan's own areas in the panel, draws one movement alone when it is chosen, and logs no error. A scan with Desikan-Killiany alone does not offer it | Holds on `bert`'s folder: the map on both hemispheres' strips with the scan's own areas in the panel (foot 1,802 and 1,625 mm²), the foot's territory alone when chosen, and no page error |
| B7 | The entry stays under 1,373,000 bytes, and a subject folder opens in 30 s or less | Holds: the entry is 1,365,793 bytes, as before, and the four folders opened in 7.2 to 8.2 s. `body.bin` adds 9,448 bytes gzipped to the files a scan's atlases fetch |

B5 compares two reconstructions of one person, as M5 does. The check scripts and the results are in `data/cache/your-scan-remesh/body-map-2026-12-08/` (`page-check.mjs`, `verify.py`, `viewer-check.mjs`, `registered-check.mjs`, `registered.py`, `results.json`).

### Visual field map not carried

The build refuses an anatomy whose [visual field map](visual-field-map.md) fails checks fixed before its first build. Wang et al.'s V1, V2 and V3 must meet the template's at a Dice of 0.7, 0.6 and 0.5 in each hemisphere. V1 must map the opposite half-field, and its upper half by height the lower field. CDMD passes them and the MNI template does not. A scan is held to the same checks, so one criterion was written before any projection on a scan (`gate.json`): the build's `retinotopy.project_all` raises no error on the three test folders, and the map is built for scans only if at least two pass.

| Folder | V1 Dice, left / right | V2 | V3 | Result |
| :--- | :--- | :--- | :--- | :--- |
| `aomic` | 0.742 / 0.717 | 0.681 / 0.639 | 0.585 / 0.604 | Fails: the upper half of left V1 does not map the lower field (mean vertical position -0.01° above, -0.26° below) |
| `bert` | 0.706 / 0.700 | 0.645 / 0.649 | 0.586 / 0.622 | Passes, the right V1 by 0.0003 |
| `ds117` | 0.720 / 0.691 | 0.647 / 0.630 | 0.602 / 0.575 | Fails: right V1 under 0.7 |

One folder of three passes, so the map is not built for scans. The V1 floor sits at the value `fsaverage` itself gives, 0.707 and 0.690, and a scan passes or fails it by a few thousandths. Why AOMIC's left V1 fails the field check was not established. Nothing was retuned. The scripts and the results are in `data/cache/your-scan-remesh/visual-field-2026-12-08/` (`gate.json`, `build_checks.py`, `results.json`).

### A map in the scan's own space

Six criteria were written before any map was measured on a scan (`gate.json`). Four maps were made in Python for each of three subject folders (`aomic`, `bert`, `ds117`): a linear map, $v = 0.31x - 0.47y + 0.23z + 5$ in scanner millimetres, and Gaussian noise smoothed at 3 voxels, both on a 2 mm grid turned 12°, −9° and 7° from the scanner's axes; the folder's left cortical ribbon; and that ribbon with its header moved 3 mm along x, as a control. The AOMIC T1 was also opened as a scan and fitted by TopoFit. The app's own code carried each map in headless Chromium on the M5, and the values at every vertex were compared with references computed in Python, which place the surfaces from `c_ras` as nibabel reads it, not from the space the scan publishes.

| | Criterion | Result |
| :--- | :--- | :--- |
| N1 | Linear map, the three folders and the T1 scan: every cortex vertex has a value, equal to the formula at the middle of its 10 depths within $10^{-4}$ of the map's range | Holds on all four: no vertex without a value (134,840 to 136,518 a hemisphere in the folders, 245,762 on the fitted scan), and a largest difference of $2.5 \times 10^{-8}$ of the range |
| N2 | Smooth map: the value at every vertex equals nilearn 0.12.1 `vol_to_surf` (linear, `inner_mesh`) between the pial and white surfaces placed in scanner millimetres, within $10^{-4}$ of the range | Holds on all four: a largest difference of $1.0 \times 10^{-7}$ of the range |
| N3 | Left ribbon, the three folders: at least 95% of the left cortex's vertices read 0.5 or more, and at most 2% of the right's | Holds: 99.92 to 99.96% on the left and 0.27 to 0.36% on the right |
| N4 | The T1 scan with its own T1 as the map: over the labelled voxels, the carried 1 mm volume and the scan's conformed MRI correlate at 0.98 or more | Holds: r = 0.99996 over 1,225,044 voxels |
| N5 | In the page, on `bert`: **Overlay** is offered and asks for no template; the ribbon is drawn on the left hemisphere alone, on the surface, a cut face and the linked MRI; the cluster table gives its peaks in scanner millimetres; a chosen peak places a coordinate whose report names left-hemisphere regions; no page error | Holds. The first of 12 clusters, 246,740 mm³, peaks at (−24.6, +3.0, +16.0) mm and lands at (−30.0, −15.0, +16.0) mm in surface RAS, in the insula. Its report lists 19 regions over the five atlases, all on the left |
| N6 | The entry stays under 1,373,000 bytes; a folder opens within 0.5 s of its time before; a 2 mm whole-head map is carried in under 5 s; the published anatomies' overlay tests pass | Holds: the entry is 1,367,592 bytes (before: 1,365,793), the three folders opened in 8.0 to 8.2 s (before: 8.0 to 8.2 s, each within 0.2 s), and a 128³ map at 2 mm was carried in 0.2 to 0.3 s |

With the ribbon's header moved 3 mm, 86.2 to 87.0% of the left cortex's vertices read 0.5 or more and 3.5 to 4.3% of the right's, and the T1 moved 3 mm correlates with the scan at 0.711. A map 3 mm out of place is therefore drawn 3 mm out of place. Nothing was retuned. The scripts and the results are in `data/cache/your-scan-remesh/own-map-2026-12-08/` (`make_maps.py`, `values.mjs`, `reference.py`, `reference_t1.py`, `viewer-walk.mjs`, `results.json`).

### MNI152NLin2009cAsym from the folder's warp

Six routes from a scan to MNI152NLin2009cAsym were scored first, against marks written before any was measured (`data/cache/your-scan-improve/mni/gate.json`). The marks are the acceptance of [`config/coordinate-spaces.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/coordinate-spaces.yaml), on each of the three folders: hemisphere agreement of at least 0.98, a Dice of at least 0.70 for each of 14 subcortical structures and 0.80 at their median, and a cortex Dice of at least 0.65. Each route carried the template's FreeSurfer 8.2 aseg onto the head, and `checks` compared it with the head's own aseg. The ranges are over the three folders.

| Route | Hemisphere agreement | Smallest subcortical Dice | Median | Cortex Dice | Result |
| :--- | :--- | :--- | :--- | :--- | :--- |
| A. The folder's SynthMorph warp | 0.9989–0.9995 | 0.831–0.878 | 0.898–0.904 | 0.700–0.715 | Passes on all three |
| B. `talairach.xfm` to MNI305, then FreeSurfer's MNI305-to-MNI152 matrix | 0.9987–0.9994 | 0.512–0.583 | 0.728–0.758 | 0.460–0.471 | Fails |
| C1. An affine through the centroids of 35 structures MindSnap labels | 0.9989–0.9994 | 0.552–0.738 | 0.811–0.836 | 0.479–0.498 | Fails |
| C2. The same through 103 centroids, the Desikan-Killiany parcels among them | 0.9990–0.9993 | 0.542–0.719 | 0.795–0.842 | 0.508–0.544 | Fails |
| D1. C1 and a thin-plate spline through its centroids | 0.9972–0.9985 | 0.574–0.656 | 0.816–0.838 | 0.457–0.465 | Fails |
| D2. C2 and a thin-plate spline through its centroids | 0.9991–0.9993 | 0.577–0.712 | 0.839–0.848 | 0.544–0.564 | Fails |

Route A on the published node grid then met the published grid error mark, with no folded cell. Its smallest cell determinant, 0.135, 0.037 and 0.093, failed on two folders the 0.1 floor set for a rejected refinement. That floor is not applied: one folded cell refuses the space, and the smallest determinant is reported.

The space the page builds was then held to eight criteria written before its field was built or measured (`data/cache/your-scan-improve/mni-build/gate.json`). Each was run once on the final code, in headless Chromium against a Python reference (nibabel 5.5, SciPy, `brain_model/layers/coordinate_spaces.py`).

| | Criterion | Result |
| :--- | :--- | :--- |
| M1 | On each folder the page's field equals the reference at all 1,374,408 nodes, its record's sizes and checksums hold, and the registration record's counts and hemisphere agreement equal the reference's | Holds. `aomic`, `bert` and `ds117` carry 749,360, 735,400 and 750,135 nodes, and land on the matching hemisphere at 0.9988, 0.9983 and 0.9988 |
| M2 | Each of the 1,886,574 voxels of the template's brain mask, placed by the page's **Coordinate** code, lands within a 95th percentile of 0.1 mm of where the warp itself puts it, and at most 0.5% are refused. The template's aseg carried through the page's inverted field meets the acceptance marks. Five coordinates entered in the page land where the reference puts them, to the report's printed precision | Fails. The 95th percentile is 0.146, 0.138 and 0.137 mm (median 0.03 mm, largest 0.77 mm), and 0, 0 and 11 points are refused. The carried aseg meets the marks on `bert` (hemisphere 0.9989, smallest subcortical Dice 0.877, median 0.899, cortex 0.709) and `ds117` (0.9994, 0.828, 0.900, 0.694). On `aomic` it could not be carried (M3). In the page on `bert`, three of five coordinates match, and two differ in the last printed digit |
| M3 | Each folder's `test.nii.gz`, `orig.mgz` carried to the template by `recon-all`, drawn as an MNI map by the page's **Overlay** code, correlates at r ≥ 0.90 with `orig.mgz` sampled at each vertex, with at least 99.9% of each hemisphere's vertices valued. The same map moved 3 mm along x falls under 0.90 | Fails on `aomic`: the viewer's inversion did not converge at one node, and the map is refused. `bert`: r = 0.926 and 0.925, the moved map 0.33 and 0.30. `ds117`: r = 0.972 and 0.977, the moved map 0.61 and 0.61. At most 6 vertices a hemisphere have no value |
| M4 | With the warp, a folder opens at most 2.0 s later than without it (median of three openings each, alternating), and every opening takes at most 30 s | Holds: 0.8 to 1.0 s later, 10.8 to 11.5 s against 9.9 to 10.5 s, with the machine's load average at 5 to 8 from other work. The browser's peak resident memory, 3.6 to 3.9 GiB, did not rise measurably |
| M5 | A FastSurfer folder and a FreeSurfer folder without the warp open with the scan's own space alone. A warp with its intent code set to 0, and one cut at half its bytes, each open with no MNI space and their reason in the manifest, the **Coordinate** note and **Provenance** | Holds. The two read "its header's intent_code is not FreeSurfer 8.2's" and "it is not a whole gzip file" |
| M6 | No cell is folded, and the page's smallest determinant equals the reference's within $10^{-6}$ | Holds: 0.122, 0.066 and 0.082 on `aomic`, `bert` and `ds117`, equal within $10^{-15}$. 0, 24 and 3 cells lie under 0.1 |
| M7 | The entry stays under 1,373,000 bytes, and `mni.ts` is in no chunk the entry loads | Holds: 1,368,908 bytes; `mni.ts` is in the subject chunks, loaded when a folder opens |
| M8 | In the page on `bert`: **Coordinate** offers this scan's space, first and chosen, and MNI152NLin2009cAsym; an MNI coordinate's report names the space and the folder's own registration; **Provenance** says the same; no page error; a folder without the warp shows no list. **Overlay** offers the same two, and `test.nii.gz` read in MNI152NLin2009cAsym is drawn | Holds for **Coordinate**, **Provenance** and the folder without the warp. **Overlay** held before its list was withdrawn after M3, and offered the scan's space alone until [the fix below](#inverting-the-folders-field) |

M2 and M3 fail. Nothing was retuned. **Coordinate** is built without the 0.1 mm claim, and this page gives the distance measured. **Overlay** was withdrawn from the folder's space until its inversion was fixed ([below](#inverting-the-folders-field)). On its first run M1 found two departures from the method as written, and the code was brought to it before the run above: the landing voxel rounded halves away from zero (2 of 471,098 nodes on `bert`), and `c_ras` was taken from the grid's translation, not its centre, $2 \times 10^{-7}$ mm apart on `aomic` (111 nodes). Measured after M2 failed, and not a mark: on 20,000 brain points jittered within their voxels, as the published fields are measured, the 95th percentile is 0.102, 0.099 and 0.098 mm. The scripts and results are in `data/cache/your-scan-improve/mni-build/` (`page.mjs`, `reference.py`, `coords.mjs`, `timing.mjs`, `walk.mjs`, `published_sampling.py`, `results.json`).

### Inverting the folder's field

M3 failed on `aomic` at one node of the viewer's inversion, at (19, 16.5, 45.5) mm in surface RAS, in a voxel `aparc+aseg.mgz` labels as white matter. Every cell Newton's method reached there has a displacement at all eight nodes. The folder's own inverse warp, `warp.to.mni152.1.0mm.1.0mm.inv.nii.gz`, puts the node's solution on such a cell too, and the field carries that point to within 0.07 mm of the node. From its seventh iteration, Newton's full step instead alternated between two points, with residuals of 2.89 and 6.08 mm, where the field's determinant falls to 0.2. With 200 iterations it alternates as with 20. The field's margin was not the cause: the same warp on nodes kept within 4 mm of the template's brain, as a published field keeps them, fails the same way at another node. On `bert`, `ds117` and the three published fields every node converged, but 0 to 1,585 nodes a field passed through a step that did not lower the residual.

The first pass is kept as it was, and a node it leaves unconverged is solved again with shorter steps ([overlays](overlays.md#field-inversion)). Seven criteria were written after this diagnosis and before the change was measured (`data/cache/your-scan-improve/mni-build/gate-inversion.json`). Each was run once on the final code, with the machine's load average at 9 to 27 from other work.

| | Criterion | Result |
| :--- | :--- | :--- |
| I1 | On each folder the inversion raises no error. Every node is solved to 0.001 mm, or has no value because its seed or path reached a node without a displacement, as before. A node the first pass leaves unconverged is solved or refuses the map. Each solved node lies within 2 mm of the inverse warp's point where that point's cell has a displacement at all eight nodes | Holds. The second pass solved `aomic`'s node in three steps, to 0.000002 mm and 0.11 mm from the inverse warp's point; `bert` and `ds117` have no such node. 537,142, 519,331 and 512,841 nodes are solved, at a median of 0.05 to 0.06 mm from the inverse warp's points and at most 0.95 mm |
| I2 | The three published fields are inverted to the same bytes before and after the change | Holds on CDMD's MNI152NLin2009cAsym and SPM12 fields and the MNI template's SPM12 field, and on `bert`'s and `ds117`'s |
| I3 | M3 as written, on all three folders | Holds. `aomic`: r = 0.970 and 0.969, the moved map 0.64 and 0.43, every vertex valued. `bert` and `ds117` as in M3 |
| I4 | A field folded on itself, with nodes it cannot reach, cannot be inverted before or after the change | Holds: 4 nodes unsolved before and after. A field on which the full step cycles fails at 20 nodes before and is inverted after. A test keeps both |
| I5 | In Node, inverting `bert`'s and `ds117`'s fields takes at most 0.1 s longer than before, and `aomic`'s at most 0.5 s. In the page, `test.nii.gz` chosen in MNI152NLin2009cAsym is drawn within 5 s (median of three) | Fails in Node on `ds117`: 0.16 s longer, 0.32 against 0.48 s at a load average of 15, with the same nodes and none for the second pass. `bert` took 0.01 s less and `aomic` 0.11 s more. Holds in the page: medians of 0.71, 0.87 and 0.75 s |
| I6 | The entry stays under 1,373,000 bytes, and `mni.ts` is in no chunk the entry loads | Holds: 1,369,334 bytes; `mni.ts` is in the subject chunks alone |
| I7 | In the page on `bert`, **Overlay** offers this scan's space, first and chosen, and MNI152NLin2009cAsym; `test.nii.gz` read in it is drawn with no page error, its settings name the space and the popover the folder's registration. A refused inversion names its reason in the reader's language (a browser test on a folded field). The folder without the warp shows no list | Holds, with no page error. `aomic`'s map is drawn as `bert`'s, and the copy of `aomic` without the warp shows neither list |

I5 fails in Node, 0.06 s over its margin on one folder under load. Measured after, and not a mark: the two inversions alternated ten times differ by 0.05, 0.01 and 0.01 s on `bert`, `ds117` and CDMD's MNI152NLin2009cAsym field. The other six hold. The rule written before the run withdraws **Overlay** only if I1 to I4 fail, so it reads MNI152NLin2009cAsym on a folder. Nothing was retuned.

Measured, and not a mark: as on a published anatomy, a node whose seed or path reaches a node without a displacement has no value. Of those, 16,438, 14,098 and 15,081 on the three folders have a point by the inverse warp on a cell with displacements, 459, 248 and 1,053 of them in labelled voxels. They leave at most 6 vertices a hemisphere without a value in I3. The diagnosis scripts are in `data/cache/your-scan-improve/mni-build/inversion/`, and the results in `results-inversion.json`.

### Sulcal depth on a scan

Five criteria were written before a depth was measured on a scan (`gate.json`), with two ways to measure it on a fitted scan: on the registration's 0.9 mm mesh, or on a second mesh of 0.75 mm edges, to be built if the first failed. S2 was reworded before any page was measured: a lit pixel is not the ramp's colour, so its colour check counts red- and blue-dominant pixels. The T1s of the three test scans (AOMIC, `bert`, ds000117 `sub-01`) were fitted and registered in headless Chromium on the M5, and their three FreeSurfer 8.2 folders and AOMIC's FastSurfer folder were opened. The built files were saved from the page and compared with each folder as nibabel reads it.

| | Criterion | Result |
| :--- | :--- | :--- |
| S1 | A folder: the depth the viewer decodes at each parcel vertex of the five atlases equals `?h.sulc` at its surface vertex within 0.001 mm, and the published span is the files' lowest and highest value | Holds on four: at most 0.000002 mm over 283,460 to 305,168 parcel vertices an atlas |
| S2 | In the page on `bert`'s folder: **Sulcal depth** is offered; the key is centred on 0 and spans the whole millimetre at or above the largest depth; from above, the pial surface shows more blue than red pixels and the white surface more red than the pial does; no page error. A registered T1 from above in the tissue colours is darker than before its registration. A cortex meshed from the labels offers no depth | Holds. The key reads −17 to +17 mm for depths of −14.0 to 16.1 mm. Pial: 95% of the brain's pixels blue and 2% red; white: 66% and 22%. The mean brightness of `ds117` fell by 0.2% |
| S3 | A fitted and registered T1 against the same person's folder, at fitted vertices within 1 mm of a folder vertex: r of 0.95 or more, a slope of 0.90 to 1.10, and each hemisphere's mean within 0.2 mm of 0 | Holds on the six hemispheres: r 0.988 to 0.991, slope 0.976 to 0.994, mean −0.03 to 0.18 mm, a median difference of 0.39 to 0.47 mm over 99.0 to 99.5% of the vertices |
| S4 | The exported `?h.sulc` of a registered scan, read by nibabel, holds the value at each fitted vertex | Holds on three, bit for bit |
| S5 | The entry stays under 1,373,000 bytes; a folder opens within 0.5 s of its time before; the registration takes at most 10% longer; the published anatomies' tests pass | Holds: the entry is 1,367,592 bytes, as before; the four folders opened in 8.0 to 8.5 s (before: 8.0 to 8.2 s); AOMIC showed its atlases 344 s after its file was chosen (before: 360 s), `bert` after 286 s and `ds117` after 273 s |

The first way fails S3. FreeSurfer's native tools ran the registration's own commands on the three fitted white surfaces the browser runs saved: the slope is 1.07 to 1.09 in the six hemispheres, r 0.982 to 0.983, and the left mean of AOMIC is 0.23 mm. This record is of native runs, not of the page.

S2's shading holds by a small margin. The two cortices compared are also parcelled differently, by MindSnap's labels before the registration and from `fsaverage` after it: 13% of the brain's pixels darkened by more than 2 of 255 levels and 9% lightened. Each timing of S5 is one run. Nothing was retuned. The scripts and the results are in `data/cache/your-scan-remesh/sulc-2026-12-08/` (`scan-check.mjs`, `verify.py`, `native_sulc.py`, `compare.py`, `viewer-check.mjs`, `shading-check.mjs`, `pixels.py`, `results.json`).

### Openness on a scan

Five criteria were written before a scan's openness was cast in the browser (`gate.json`). The three FreeSurfer 8.2 folders of the test scans were opened in headless Chromium on the M5, and `bert`'s T1 twice, without a licence and with one. Each hemisphere's pial surface and the openness of its Desikan-Killiany parcel vertices were saved from the page. The reference is `cortical_openness` on the same vertices and triangles (trimesh on embree, as the build runs it).

| | Criterion | Result |
| :--- | :--- | :--- |
| O1 | Each pial hemisphere of the three folders, of a T1 fitted by TopoFit and of a T1 meshed from the labels, as the page built it, against the reference: r of 0.99 or more, and at most 1% of vertices differ by more than 0.05 | Holds on the ten hemispheres: r 0.99997 or more, and 0 to 3 vertices of 134,840 to 245,762 differ by more than 0.05. The median difference is 6 × 10⁻⁹ |
| O2 | In the tissue colours at 2×, from the left and from above: the coefficient of variation of the brain's pixel luminance on `bert`'s folder is at least 75% of CDMD's in the same view, and the brain's mean luminance falls by at least 5% | Holds from above: 96% of CDMD's (before: 55%), the mean 5.7% lower. From the left the contrast holds, at 91% (before: 80%), and the mean fell by 4.6%, short of 5% |
| O3 | A subject folder opens at most 3 s later than before, a fitted T1 at most 6 s later, and its registration ends at most 10% later | Holds for the folders: 9.6 to 10.7 s over eight openings (before: 8.0 to 8.5 s), each 1.2 to 2.7 s later. Fails for a fitted T1 cast before its first view, so that view is left unshaded: it opened in 14.8 to 15.8 s (before: 14.9 s), and its atlases were shown 294 s after the file was chosen (before: 286 s) |
| O4 | Two casts of one surface give the same bytes, whatever the number of workers | Holds: two openings of `bert`'s folder, and casts of its surfaces on 1, 3, 8 and 10 workers in the page (14.7, 5.8, 3.3 and 3.2 s) |
| O5 | The entry stays under 1,373,000 bytes; no page error on any route; the published anatomies' tests pass | Holds: the entry is 1,367,592 bytes, as before |

The fitted T1 failed O3 in six openings interleaved with six unshaded ones. Cast as each hemisphere was fitted, the scan opened in 19.3 to 27.0 s, against 14.8 to 15.8 s unshaded: 4.2 to 12.2 s later, a median of 6.1 s. TopoFit's surface has 1.8 times the vertices of FreeSurfer's and each costs 1.5 times as much, and the cast shares the processor with the build. A fitted scan is therefore cast at its rebuild, which O1 measured: its first view has every vertex fully open.

A T1 meshed from the labels was not in O3. It opened in 6.8 to 6.9 s, against 4.5 to 4.6 s unshaded, in three interleaved pairs. Its mean openness is 0.62, against 0.46 on the same person's FreeSurfer surfaces and 0.47 to 0.48 on TopoFit's: the labels' sulci are shallower.

Each timing is one run unless a range is given. Nothing was retuned. The scripts and the results are in `data/cache/your-scan-remesh/render-2026-12-08/` (`occlusion-check.mjs`, `openness_verify.py`, `determinism.mjs`, `shots.mjs`, `luminance.py`, `results.json`).

### Cerebellar fissures not opened

The published lobules leave out the voxels their T1 reads as mostly fluid and open to the outside, which shows the wider [fissures](internal-anatomy.md). Five criteria were written before the same was tried on a scan's cerebellar cortex (`gate-fissures.json`). The second fails, so a scan's cerebellum is drawn whole.

`open_fissures` reads `brain.mgz`, which `recon-all` has corrected for the bias field and normalised. A scan supplies its T1 as acquired. On the three subject folders, with aseg's cerebellar cortex as the lobules, the voxels opened from `orig.mgz` were compared with those opened from `brain.mgz`. The criterion was a Dice of 0.80 on each. It is 0.82 on `bert` and 0.86 on `ds117`, and 0.62 on AOMIC, where the raw T1 opens 6.9% of the cerebellar cortex and the normalised one 3.1%. The other four criteria were not measured (`fissures_reference.py`, `f2-*.json`).

### Agreement with FreeSurfer on two held-out scans

The registration route's [two test scans](#the-registration-routes-test-scans) were opened as readers' scans in Chromium 156 on WebGPU, on an Apple M5: AOMIC-PIOP1 `sub-0022`'s T1 as published (`sub-0022_T1w.nii.gz`) and FreeSurfer's `bert` as `rawavg.mgz`, which `recon-all` writes with the voxels and grid of its input. The reference is FreeSurfer 8.2 `recon-all` on the same T1, kept outside the repository under `data/cache/second-subject-gate`. The 32 structures and the two tissues were compared with its `aseg.mgz`, and the 68 Desikan-Killiany labels with its `aparc+aseg.mgz`, voxel for voxel on the conformed grid. On both scans the page's labels and those of Brainchop 1.1.7's command-line tool on the same file agree on 98.9% of the voxels either labels.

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

### Cortical thickness on the two test scans

Each region's mean thickness was compared with FreeSurfer 8.2's on the same two scans. The reference is the mean of `recon-all`'s `?h.thickness` over each region of its own annotation. The route's thickness was measured as above on natively fitted TopoFit surfaces, with each atlas carried through the route's registration. FastSurfer 2.6's thickness, under its own registration, was scored against the same reference. Two criteria were set before any thickness was measured: a correlation across regions of at least 0.9 times FastSurfer's, and a median absolute difference of at most 0.20 mm. Each pair of values is AOMIC, then `bert`.

| Atlas | Regions | Route, r | FastSurfer, r | Route, median absolute difference (mm) | FastSurfer (mm) | Route, mean difference (mm) |
| :--- | ---: | ---: | ---: | ---: | ---: | ---: |
| Desikan-Killiany | 68 | 0.976, 0.972 | 0.980, 0.975 | 0.056, 0.062 | 0.041, 0.032 | +0.019, −0.021 |
| Destrieux | 148 | 0.879, 0.912 | 0.877, 0.931 | 0.080, 0.083 | 0.073, 0.051 | +0.040, −0.010 |
| HCP-MMP | 360 | 0.956, 0.951 | 0.986, 0.983 | 0.080, 0.077 | 0.042, 0.034 | −0.005, −0.040 |
| Julich-Brain | 291, 292 | 0.919, 0.929 | 0.966, 0.951 | 0.081, 0.081 | 0.047, 0.033 | +0.008, −0.049 |
| Schaefer | 400 | 0.965, 0.951 | 0.986, 0.985 | 0.079, 0.088 | 0.044, 0.039 | −0.002, −0.053 |

Every atlas meets both criteria on both scans. The largest difference in one region is +1.62 mm, in the right subcallosal gyrus of Destrieux on AOMIC, and at most 0.77 mm in any other cortical region. Julich-Brain's count includes its annotation's brain-stem mask, which is no cortical area (+1.56 mm on AOMIC).

A scan first opens on Desikan-Killiany from MindSnap's labels, before the registration ends. Its regional means were scored in the same way, with the page's own code (`fittedCortex`, `meanThickness`) run under Node: r is 0.973 and 0.971 (FastSurfer 0.988 and 0.978), the median absolute difference 0.063 and 0.069 mm, and the mean difference +0.026 and −0.008 mm.

These figures were measured before the thickness stopped at 5 mm and before a region measured on fewer than half of its vertices was given no mean. They have not been measured again. CDMD `sub_013`'s T1 was opened in headless Chromium before and after the two rules: 429 of 463,877 measured vertices were over 5 mm before, up to 6.55 mm, and none after, and the hemisphere means moved from 2.477 and 2.466 mm to 2.476 and 2.465 mm. Registered, HCP-MMP's hippocampus (`H`) was unmeasured on 99.2% and 94.2% of its vertices, left and right. The share of pial surface without a parcel was recorded as 5.94% and 6.06% before and after the registration; read from the registered regions, as the sheet did before, it was 5.85% and 6.05%, `fsaverage`'s medial wall. No criterion was set beforehand.

TopoFit was trained to reproduce FreeSurfer's surfaces, so these figures measure that reproduction, not the thickness of the cortex.

### Global volumes and GrayVol

Four criteria were written before any of Planum's volumes was computed (`gate.json`). The reference is FreeSurfer 8.2 `recon-all` on the three test scans, AOMIC `sub-0022`, `bert` and ds000117 `sub-01`: the header of `stats/aseg.stats` and the `GrayVol` column of `stats/?h.aparc.stats` and `stats/?h.aparc.a2009s.stats`. Each subject folder was opened once in headless Chromium on the M5, without a licence. Each T1 was opened once under the licence, and saved at its first opening, on MindSnap's Desikan-Killiany before the registration. `statistics.json` and the sheet's CSV were saved from the page. For this run a scan gave every measure but the intracranial volume, and every region's `GrayVol`. Before the gate, `aparc+aseg.mgz` read as aseg's codes was found equal to `aseg.mgz` at every voxel of the three folders.

| | Criterion | Result |
| :--- | :--- | :--- |
| A1 | A subject folder gives every measure and the intracranial volume, equal to `aseg.stats`: voxel counts exactly, the cortex and `TotalGrayVol` within 0.01 mm³, the intracranial volume within 0.5 mm³ (FreeSurfer's determinant is single precision) | Holds on three: voxel counts exact, the cortex within 0.0011 mm³, the intracranial volume +0.017 to +0.064 mm³ |
| A2 | Every region of `?h.aparc.stats` (34 a side) and `?h.aparc.a2009s.stats` (74 a side) has a `GrayVol` within 0.51 mm³ of the table's, which rounds to the whole mm³ | Holds on three: at most 0.50 mm³, no region missing |
| B1 | On a T1 segmented and fitted here, each measure within 5% of FreeSurfer's on each head; a hemisphere's two sides only together | Holds for `BrainSegVolNotVent`, the cortex, the cerebral white matter, their sides, and `TotalGrayVol`. Fails for `BrainSegVol`, `SupraTentorialVol` and `SubCortGrayVol` |
| B2 | On the same scans, a median absolute difference of the 68 Desikan-Killiany regions' `GrayVol` of at most 10% on each head | Fails: 7.1% on AOMIC, 10.2% on `bert`, 6.8% on ds000117 |

The 5% of B1 is the largest difference the sheet already shows on these heads: each hemisphere's pial area is 3 to 5% below FreeSurfer's. The 10% of B2 is the median absolute difference of the regional pial areas the sheet already lists, 8.4 to 9.7%, to the next whole 5%. A measure that failed is not given for a scan, and neither is a region's `GrayVol`; nothing was changed after the figures were read. Each figure below is Planum's difference from FreeSurfer's, in percent. FastSurfer 2.6 on the same scans is shown beside it, AOMIC, `bert` and ds000117, without a criterion.

| Measure | AOMIC | `bert` | ds000117 | FastSurfer |
| :--- | ---: | ---: | ---: | ---: |
| `BrainSegVol` | −23.0 | −19.8 | −22.6 | −19.6, −17.6, −19.0 |
| `BrainSegVolNotVent` | −1.5 | +0.9 | −1.6 | +2.7, +3.6, +3.0 |
| `lhCortexVol` | −2.2 | −3.2 | −1.1 | +1.3, −0.1, +1.1 |
| `rhCortexVol` | −3.9 | −2.7 | −1.5 | 0.0, +0.1, +0.5 |
| `CortexVol` | −3.1 | −2.9 | −1.3 | +0.7, 0.0, +0.8 |
| `lhCerebralWhiteMatterVol` | +1.1 | +1.2 | −1.0 | +1.6, +2.5, +3.0 |
| `rhCerebralWhiteMatterVol` | −0.5 | +2.2 | −0.8 | +1.1, +2.3, +3.1 |
| `CerebralWhiteMatterVol` | +0.3 | +1.7 | −0.9 | +1.3, +2.4, +3.1 |
| `SubCortGrayVol` | −4.4 | −6.6 | −11.2 | −0.9, −2.6, −2.1 |
| `TotalGrayVol` | −4.4 | −4.0 | −4.8 | +0.8, +1.2, +0.6 |
| `SupraTentorialVol` | −25.1 | −21.5 | −24.2 | −21.9, −20.1, −21.4 |

FreeSurfer 8.2 labels the CSF outside the brain as CSF (24), 309,447 to 339,451 mm³ on these heads, and counts it in `BrainSegVol` and `SupraTentorialVol`. MindSnap and FastSurfer label almost none of it (FastSurfer 861 to 1,207 mm³), so both fall short by about a fifth. `BrainSegVolNotVent` leaves that CSF out.

The regional `GrayVol` correlates with FreeSurfer's at r 0.988, 0.988 and 0.990 across the 68 regions, and is a median 4.1, 5.9 and 4.3% lower. The largest differences are −29% in the right pars orbitalis on AOMIC, +34% in the right banks of the superior temporal sulcus on `bert` and −43% in the right frontal pole on ds000117. FastSurfer's median absolute difference is 2.6, 2.2 and 1.8% (r 0.998 to 0.999).

Three heads are few. A bound met on three healthy adults says little about a fourth scan, and `bert`'s `GrayVol` failed by 0.2 points. The folders opened in 9.8 to 9.9 s, and the T1s in 15.8 to 17.5 s to their first opening. The scripts, the per-head figures and the results are in `data/cache/your-scan-improve/measures/` (`measure.mjs`, `check.py`, `results.json`).

### Curvature and the other `aparc.stats` columns

Nine criteria were written before any column computed by Planum was compared with FreeSurfer's or any timing of the change was taken (`gate.json`). The definitions followed are those of FreeSurfer v8.2.0's source: `mris_anatomical_stats.cpp`, `MRIScomputeSecondFundamentalForm` and `MRIScomputeCurvatureIndices` in `utils/mrisurf_metricProperties.cpp`, and `MatrixSVDInverse` in `utils/matrix.cpp`. The reference is FreeSurfer 8.2 `recon-all` on the three test scans, AOMIC `sub-0022`, `bert` and ds000117 `sub-01`. Each subject folder was opened once in headless Chromium on the M5, without a licence, and `statistics.json` and the sheet's CSV were saved from the page. Each T1 was opened once under the licence and saved at its first opening, on MindSnap's Desikan-Killiany before the registration; for this run a scan gave every column.

| | Criterion | Result |
| :--- | :--- | :--- |
| F1 | On each folder, every region of `?h.aparc.stats` (34 a side) and `?h.aparc.a2009s.stats` (74 a side) gives each column within half the table's last printed digit plus 10⁻⁴ of its value, `NumVert` exactly; `ThickAvg` and `ThickStd` within 0.002 mm | Holds for `NumVert`, `SurfArea`, `MeanCurv`, `GausCurv`, `FoldInd` and `CurvInd` on three: 216 regions each, the largest difference 0.87 to 0.999 of the bound. Fails for `ThickStd` and `ThickAvg` on AOMIC and `bert` |
| V1 | At 99.9% of the vertices of each folder's `?h.white` or more, H and K within 10⁻⁵ plus 10⁻³ of the value written by `mris_curvature -w`, run natively on the same surface | Holds: 99.995 to 100% of vertices, r ≥ 0.99999994 |
| V2 | H averaged ten times over each vertex's neighbours, as `mris_place_surface --curv-map` writes `?h.curv`, equals the folder's `?h.curv` to the same bound | Holds: every vertex, r = 1.0000 |
| R1 | `mris_anatomical_stats` run natively once on `bert`'s left hemisphere reproduces the folder's `lh.aparc.stats` | Holds: all 34 rows equal |
| X1 | Control: the pial surface in place of the white one fails F1 | Fails F1 on every column but `NumVert`, as expected |
| X2 | Control: `?h.curv` without its ten averages fails V2 | Fails: 0.07 to 0.11% of vertices within the bound, as expected |
| B | On a T1 segmented and fitted here, a column's median absolute difference over the 68 Desikan-Killiany regions at most 10% on each head | Holds for `SurfArea` alone |
| C1 | On each folder and each T1, the CSV begins with every row the base build wrote, byte for byte and in order | Holds on six: each folder's 5,040 to 5,043 rows and each T1's 254 kept |
| W1 | At 390 × 844 px on `bert`'s folder, the sheet does not scroll sideways and every column of the regional table can be read | Holds: the table scrolls on its own (484 px in 358), the names stay in view; at 560 px it fits |
| T1 | Each folder opens within 1.0 s of the base build's time, each T1 within 2.0 s, runs interleaved, load average recorded | Holds for the folders (−2.5 to +0.7 s). Fails for two T1s, `bert` +2.6 s and AOMIC +7.6 s; ds000117 +1.0 s. Every run was under another process's load, load averages 14 to 32 |
| E1 | The entry stays under 1,373,000 bytes (BUILD-15) | Holds: 1,368,192 bytes, as on the base |

The 10% of B is the median absolute difference of the regional pial areas the sheet already lists, 8.4 to 9.7%. Its result per column, median absolute difference in percent on AOMIC, `bert` and ds000117:

| Column | AOMIC | `bert` | ds000117 | Expected before the figures were read |
| :--- | ---: | ---: | ---: | :--- |
| `NumVert` | 83.0 | 80.8 | 77.5 | Fails: TopoFit's mesh holds 245,762 vertices a hemisphere, FreeSurfer's about 135,000 |
| `SurfArea` | 8.3 | 9.6 | 8.4 | Borderline, 7 to 12% |
| `MeanCurv` | 45.7 | 45.4 | 45.2 | Fails: each vertex's area is about 0.55 of FreeSurfer's |
| `GausCurv` | 48.5 | 50.4 | 53.7 | Fails, as `MeanCurv` |
| `FoldInd` | 16.7 | 14.8 | 14.3 | Fails, direction unknown: the two-edge neighbourhood is smaller on the denser mesh |
| `CurvInd` | 9.0 | 12.8 | 15.4 | Fails, as `FoldInd` |
| `ThickStd` | 9.1 | 9.9 | 7.7 | Uncertain, likely to fail |

The regional `SurfArea` correlates with FreeSurfer's at r 0.99 on each head, `FoldInd` at 0.96 to 0.98 and `MeanCurv` at 0.45 to 0.57. A column that failed is not given for a scan; nothing was changed after the figures were read. `ThickStd` passed B but failed F1. The regional thickness left out vertices of thickness 0, and FreeSurfer counts them: two vertices of AOMIC's left temporal pole (Destrieux, 0.795 against 0.802 mm), two of its left fusiform gyrus (Desikan-Killiany, 0.621 against 0.623 mm) and one of `bert`'s left subcallosal gyrus (Destrieux, 0.972 against 0.976 mm). The mean differed by up to 0.003 mm there. A subject folder's own regions now count them ([below](#thickness-by-freesurfers-rule-on-a-subject-folder)).

T1's failure was measured with the curvature computed on a scan's surfaces and discarded. A scan's white surface now gives its vertices' areas alone, which took 0.07 to 0.19 s a hemisphere under Node at a load average of 34, against 0.67 to 1.01 s for the curvature. T1 was not run again. A folder's curvature took 0.39 to 2.73 s a hemisphere of about 135,000 vertices at that load. Three heads are few. The scripts, the per-head figures and the results are in `data/cache/your-scan-improve/curvature/` (`gate.json`, `measure.mjs`, `prepare.py`, `vertex.mjs`, `check.py`, `results.json`).

### Thickness by FreeSurfer's rule on a subject folder

F1 found that the regional thickness of a folder left out its vertices of 0, which `mris_anatomical_stats` counts (FreeSurfer v8.2.0, `mris_anatomical_stats.cpp`). Its `ThickAvg` is the mean of `?h.thickness` over every vertex of a region, and its `ThickStd` the standard deviation over their count. recon-all's call leaves no vertex out. Six criteria were written before the change was made (`gate.json` › `thickness_addendum`). Each folder and T1 was opened once before and once after it, in headless Chromium.

On the three folders 8,562 to 9,513 vertices a hemisphere have a thickness of 0. All but 0 to 2 of them lie outside every region of `aparc` and `aparc.a2009s`, on the medial wall. A region of an atlas carried from `fsaverage` that borders the medial wall holds those vertices, so the change applies to the folder's own annotations alone. A fitted scan's thickness is 0 where the vertex finds no parcel of MindSnap's, Planum's mark for an unmeasured vertex, so a scan keeps its mean over measured vertices and gives no `ThickStd` on the sheet.

| | Criterion | Result |
| :--- | :--- | :--- |
| A | F1 holds for `ThickAvg` and `ThickStd` on every region of `?h.aparc.stats` and `?h.aparc.a2009s.stats` of the three folders | Holds: 216 regions each |
| B | On each folder, only the thickness rows of own-annotation regions that hold a vertex of 0 change; every other row, and each T1's CSV and `statistics.json`, are unchanged | Holds: 12 rows of six regions changed, below; the T1s are unchanged |
| C | The hemisphere means are unchanged | Holds |
| D | The thickness figures on browser scans are measured again only if a T1's figures moved | Not measured again: none moved |
| E | With the vertices of 0 left out again on a folder, a test fails | Holds: `subject.test.ts` fails |
| F | The entry stays under 1,373,000 bytes | Holds: 1,368,192 bytes, unchanged |

| Folder | Atlas | Region | Mean before, after (mm) | SD before, after (mm) |
| :--- | :--- | :--- | ---: | ---: |
| AOMIC | Desikan-Killiany | left fusiform | 2.752, 2.751 | 0.621, 0.623 |
| AOMIC | Destrieux | left `Pole_temporal` | 3.197, 3.194 | 0.795, 0.802 |
| `bert` | Desikan-Killiany | left insula | 3.048, 3.047 | 0.736, 0.737 |
| `bert` | Destrieux | left `G_subcallosal` | 2.568, 2.565 | 0.972, 0.976 |
| ds000117 | Desikan-Killiany | left isthmus cingulate | 2.271, 2.270 | 0.831, 0.832 |
| ds000117 | Destrieux | left `S_pericallosal` | 1.659, 1.658 | 0.614, 0.615 |

A hemisphere's mean is over its vertices above 0. `aparc.stats`' `MeanThickness` is over the vertices of `?h.cortex.label` that carry a parcel, 0 included, and FreeSurfer's tables give no whole-cortex mean. The two differ by 0.0001 to 0.0007 mm on the six hemispheres, below the sheet's last digit. The results are in `data/cache/your-scan-improve/curvature/thick/` (`thick-check.py`, `results.json`).

### Quality measures against FreeSurfer

The criteria were written before any measure was computed on a test head (`gate.json`). The references are FreeSurfer 8.2's own files and tools on the three test heads, AOMIC `sub-0022`, `bert` and ds000117 `sub-01`: `?h.w-g.pct.mgh` and `?h.w-g.pct.stats`, `mri_cnr -l`, `wm-anat-snr`, `mris_euler_number` on each `?h.orig.nofix`, and the defects `recon-all.log` reports. Each subject folder was opened once in headless Chromium without a licence, and each T1 once under the licence. F1 ran the page's functions under Node on the folder's own files.

| | Criterion | Result |
| :--- | :--- | :--- |
| F1 | The contrast computed from `rawavg.mgz`, `?h.white` and `?h.thickness` within 0.01 points of `?h.w-g.pct.mgh` at 99.9% of the vertices of `?h.cortex.label`, and 0 off it | Holds on three: every vertex within 0.0041 points, none off the label other than 0 |
| F2 | Each region's mean and SD within 0.00006 of `?h.w-g.pct.stats`, all 34 regions a side, and each hemisphere within 0.0005 of its regions' vertex-weighted mean | Holds on three: at most 0.00005, no region missing |
| F3 | The SNR, mean and SD within 0.00006 of `wm-anat-snr`, the voxel count equal | Holds on three: at most 0.000045; 36,997, 51,816 and 51,604 voxels |
| F4 | Each hemisphere's two CNRs within a relative 0.0001 of `mri_cnr` | Holds on three: at most 0.0000006 |
| F5 | The Euler number equal to `mris_euler_number`'s, the defects to `recon-all.log`'s | Holds on three: Euler numbers −18 and −22, −30 and −32, −20 and −36; defects 13 and 12, 23 and 23, 16 and 24 |
| T1 | On a T1 processed here, each hemisphere's contrast within 3.0 points of FreeSurfer's | Holds: +0.6 to +1.5 points |
| T2 | Over the 68 regions, a median absolute difference of at most 3.0 points and r at least 0.7 | Holds: 0.74, 0.52 and 1.01 points; r 0.964, 0.967 and 0.941 |
| T3 | Each CNR within 20% of `mri_cnr` on the folder | Fails: grey/white +11 to +18%, grey/CSF +13 to +31%, over 20% on AOMIC and ds000117 |
| T4 | The SNR within 20% of `wm-anat-snr` | Fails: +17% on AOMIC, +28% on `bert`, −30% on ds000117 |
| S1 | On copies of `bert`'s T1 with noise and with blur, two strengths each, each measure moves the expected way by at least 2% on the weak copy and 10% on the strong one, and further on the strong | Holds for every measure |
| B1 | F1 with grey matter read at 0.5 of the thickness fails on every folder | Fails as it must: under 0.1% of the vertices within 0.01 points |
| B2 | F2 and F4 with the hemispheres swapped fail on every folder | Fail as they must: region means 2.0 to 5.6 points off, CNRs 2 to 19% |

The noise was Gaussian, its SD 4% and 12% of `bert`'s median in FreeSurfer's cerebral white matter, with a fixed seed; the blur was Gaussian of FWHM 1.5 and 3.0 mm. The contrast fell by 15% and 34% with the blur. The CNRs fell by 6 to 10% and 25 to 36% with the noise, and the SNR by 31% and 70%. The SNR rose by 10% and 17% with the blur.

A measure that failed is not given for a scan processed here; nothing was changed after the figures were read. On a scan processed here the CNR and the SNR are read on the conformed T1, not on FreeSurfer's `orig.mgz` and `norm.mgz`, with MindSnap's labels and TopoFit's surfaces. The contrast reads the file as acquired, as `pctsurfcon` reads `rawavg.mgz`; its largest regional differences were +4.1 points in the right insula on AOMIC, +2.5 in the right temporal pole on `bert` and +6.7 in the left entorhinal cortex on ds000117. The folders opened in a median 15.9 to 18.1 s and `bert`'s T1 in 28.4 s, against 19.3 to 19.8 s and 29.9 s on the commit before, three openings each run back to back on one port. The load average was 14 to 48 on ten cores, so these timings cannot resolve a second. Apart from the page, under Node at a load average of 13 to 14, the added work took 0.9 to 1.3 s on a folder and 0.2 s for a T1's contrast. The scripts, the references and the results are in `data/cache/your-scan-improve/quality/` (`port-check.mjs`, `measure.mjs`, `reference.sh`, `score_folder.py`, `score_t1.py`, `make_copies.py`, `results.json`).

### The same scan on another grid

To exercise the resampling, the same T1 was resampled by trilinear interpolation onto a tilted grid in RAS order: 160 × 224 × 224 voxels of 1.2 × 1.1 × 1.1 mm, turned 6° about the left–right axis and 4° about the inferior–superior axis, its centre moved by (3, −4, 5) mm, stored as 32-bit floats with an sform and no qform. Opened as a scan in the same browser, it passed the three checks, and the labels and both hemispheres' surfaces lay on the anatomy in the dialog's three planes.

| Measure | Copy on the tilted grid, relative to the conformed volume |
| :--- | :--- |
| Volume of the 32 structures | median difference +0.3%, median absolute difference 2.1%, largest +8.0% (right cerebellar white matter) |
| White surface area | −3.3% left, −3.1% right |
| Pial surface area | −4.4% left, −4.7% right |

The copy is interpolated twice, onto the tilted grid and back to 1 mm, so it is smoother than a scan acquired on that grid would be. The comparison shows that a scan on another grid, in another axis order and data type, is placed and labelled; it does not say what a scan acquired at 1.2 mm would measure.

### Coarser voxels

The scan as acquired was averaged in blocks into two coarser copies: voxels of 2 mm (88 × 110 × 110) and slices of 5 mm (176 × 220 × 44 voxels of 1 × 1 × 5 mm). An average of blocks has neither the contrast nor the noise of a scan acquired at that resolution, so the copies show the direction of the change, not what such scans measure.

The centre of the 2 mm copy lies half a millimetre from the scan's on each axis, so its conformed grid lies half a voxel from FreeSurfer's. There the script counts a pair of voxels as in both labels by the volume the two share. A control has that position alone: the 1 mm scan with one slice of zeros added after the last voxel of each axis, which moves the conformed grid by half a voxel and leaves the head in place.

| Input | 32 structures, median Dice (range) | Desikan-Killiany, median Dice (range) | Pial area relative to FreeSurfer, left / right | White and pial area relative to the 1 mm scan, left and right |
| :--- | :--- | :--- | :--- | :--- |
| 1 mm, as acquired | 0.861 (0.637–0.943) | 0.803 (0.648–0.905) | −3.1% / −3.2% | |
| 1 mm, conformed grid half a voxel away | 0.823 (0.539–0.914) | 0.704 (0.584–0.798) | −6.5% / −6.7% | white −2.4%, −2.3%; pial −3.6%, −3.6% |
| 2 mm | 0.815 (0.514–0.911) | 0.689 (0.574–0.787) | −11.1% / −11.1% | white −6.1%, −6.2%; pial −8.3%, −8.2% |
| 1 × 1 × 5 mm | 0.812 (0.417–0.932) | 0.697 (0.538–0.825) | −9.5% / −10.7% | white −11.1%, −11.3%; pial −6.6%, −7.7% |

The grid's position cost more agreement than the 2 mm voxels added to it. On the control each conformed voxel is interpolated midway between the scan's voxels, and two grids half a voxel apart cannot label a boundary alike. With the slice of zeros before the first voxel of each axis instead, the control gave 0.823 and 0.705. The small structures lost most: the inferior lateral ventricles fell from 0.749 and 0.637 to 0.607 and 0.539 on the control, 0.566 and 0.514 at 2 mm, and 0.458 and 0.417 with 5 mm slices. The surfaces lost area on every copy.

All three copies were segmented, fitted and opened. For the two coarse ones the **Statistics** sheet says that a voxel side is over 1.5 mm. That bound lies between the tilted copy at 1.2 mm above and these two; it is not derived. Nothing is said of a 1 mm scan that lies off the grid.

### The exported files in other software

The archive of CDMD `sub_013` as acquired was downloaded from the **Statistics** sheet in headless Chromium, once as the scan opened and once after its atlases were shown, and read by other software:

| Check | Result |
| :--- | :--- |
| `unzip -t` | 10 files before the registration and 18 after, no error |
| Labels, nibabel 5.5.0 and `mri_info` | 256³ 16-bit integers, LIA, 103 codes; the affine equals that of FreeSurfer's `orig.mgz` |
| Surfaces, `mris_info` and `mris_euler_number` | Each of the four: 245,762 vertices, 491,520 faces, no hole, a valid volume geometry whose `c_ras` equals `orig.mgz`'s; faces wound as FreeSurfer's own |
| Surface areas | 70,189 and 69,915 mm² (white), 82,976 and 82,708 mm² (pial): the areas the sheet lists for the scan |
| White vertices on the exported labels | 95.7% (left) and 95.5% (right) lie in a voxel of their own hemisphere's white matter or cortex. Each vertex reaches the same voxel through surface RAS and through `c_ras` and the sform |
| Distance to FreeSurfer's surfaces of the same head | Median 0.36 mm (white) and 0.37 mm (pial) from each exported vertex to the nearest vertex of FreeSurfer's |
| Annotations, nibabel 5.5.0 | Each of the ten holds 245,762 vertices, and its names and colour table equal those of `fsaverage`'s annotation of the same name |
| Annotations against FreeSurfer's own of the same head, at the nearest white vertex | Same region at 93.2% and 91.9% of vertices (`aparc`, left and right), 83.7% and 81.5% (`aparc.a2009s`), 89.6% and 84.4% (`HCPMMP1`), 90.4% and 85.7% (`JulichBrain3.1`), 89.6% and 84.7% (Schaefer). MindSnap's `aparc`, before the registration: 89.0% and 87.3% |
| Thickness, nibabel | A value per vertex, 231,957 and 231,934 above 0; mean 2.477 and 2.466 mm (FreeSurfer 2.477 and 2.457 mm) |
| Thickness by `aparc` region against FreeSurfer's | r 0.977 and 0.985 over 34 regions a hemisphere, median absolute difference 0.049 and 0.036 mm |
| The folder as a FreeSurfer subject | `mri_segstats --annot <subject> lh aparc --i surf/lh.thickness` lists 35 rows, and `mri_annotation2label` writes the 181 labels of `rh.HCPMMP1.annot` |

`mris_convert --to-scanner` writes the surfaces in scanner RAS from the stated geometry. The annotations are compared at the nearest vertex of another surface, which is a coarse comparison; the [test scans](#the-registration-routes-test-scans) score each atlas by region. That archive was saved before it held `orig.mgz`, `sphere.reg`, `cortex.label` and `provenance.json`.

### An archive read back

Nine criteria were written before an archive of the present format was saved, read by FreeSurfer or opened in the page (`gate.json`). The AOMIC scan was fitted and registered once in headless Chromium on the M5, and `bert`'s FreeSurfer 8.2 folder was opened with no licence. Each one's archive was downloaded from the **Statistics** sheet, and each criterion was measured once.

| | Criterion | Result |
| :--- | :--- | :--- |
| A1 | `mris_info` reads each `?h.sphere.reg` with the vertex and face counts of `?h.white`; `mri_info` reads `orig.mgz` as 256³ unsigned bytes of 1 mm in LIA order, its matrix within 0.001 mm of the labels' sform | Holds: 245,762 vertices and 491,520 faces in each file; `UCHAR`, LIA, at most 0.000005 mm apart |
| A2 | `mri_surf2surf --mapmethod nnf` carries HCP-MMP, Julich-Brain and Schaefer from `fsaverage` onto the archive through its `sphere.reg`, and at least 99.0% of vertices name the region the archive's annotation names, per hemisphere and atlas | Holds: 100% of vertices in each of the six |
| A3 | nibabel reads `?h.cortex.label`: its vertices are those of Desikan-Killiany's cortical regions in `?h.aparc.annot`, at `?h.white`'s position within 0.001 mm; `mri_label2label` maps it onto `fsaverage` | Holds: 232,147 and 231,862 vertices, each the expected one, within 0.0005 mm; `mri_label2label` exits 0 |
| B1 | The registered archive's `.zip`, opened with no licence, builds every file of the anatomy byte for byte as the scan it was saved from. `manifest.json` and `statistics.json` are equal but for the archive's name and the building time, and the CSV equals the archive's | Holds: 68 files, none differing; the CSV identical |
| B2 | The same for `bert`'s archive | Holds: 68 files, none differing; the CSV identical |
| B3 | `bert`'s archive unpacked and chosen as a folder, and zipped again by Info-ZIP's `zip -r`, build the files of B2 but for the building time | Holds on both |
| C | Each reopening of B1 and B2 shows the scan within 30 s of the choice, with no request for the MindSnap model, TopoFit's graphs, a FreeSurfer tool or dcm2niix | Holds: 18.6 and 16.5 s; the folder and the zipped-again archive 15.3 and 17.6 s |
| D | The archive of a fitted scan and of a subject folder saved by the code before this change, and an archive of a cortex meshed from the labels, are each refused with a message of their own and no scan opens | Holds: the first two "saved by an earlier Planum", the third "holds no surfaces" |
| E | The first-visit entry stays under BUILD-15's 1,373,000 bytes | Holds: 1,368,337 bytes |

The fitted scan opened in 36 s, and its registration ended 378 s after the file was chosen. Its archive holds 27 files in 58,983,243 bytes; `bert`'s, 36,006,662 bytes. On each reopening the dev server served two modules whose names match the model's, the code tables of `mindsnap.ts` and Brainchop's `package.json` for its version, and no `.bin`, `.onnx` or `.wasm` file but `fsaverage`'s. `mris_anatomical_stats` with `cortex.label` stops for want of `mri/transforms/talairach.xfm`, which the archive does not hold; it was run and reported, not scored. A1 was first scored on `mri_info`'s file type, `MGH`, which it prints before the voxel type; the scorer was corrected to read the voxel type. `data/fsaverage` holds no white surface, which `mri_label2label` needs, so the checks read FreeSurfer 8.2's own `fsaverage` surfaces, whose `sphere.reg` is byte for byte `data/fsaverage`'s. A ZIP64 or encrypted archive, an archive of a fitted scan saved before its registration ended, and a FastSurfer folder's archive were not tested. The scripts and results are in `data/cache/your-scan-improve/export/` (`measure.mjs`, `fs_checks.py`, `compare.py`, `results.json`).

### FreeSurfer volumes

The conformed T1 of the first comparison was written by nibabel 5.5.0 as `orig.mgz` (unsigned 8-bit, gzipped, LIA orientation) and as an uncompressed `.mgh` of 32-bit floats. For both, `mghToNifti` followed by `readNifti` gave the 256³ values and the voxel-to-world matrix of the NIfTI file, each compared exactly in the page; the conversion took 54 ms and 112 ms. Opened as a scan in the same browser, `orig.mgz` gave the 32 volumes and the four surface areas of the tables above, to the last digit shown.

Four volumes written by FreeSurfer 8.2 `recon-all` were then converted by `mghToNifti` in Node: the `orig.mgz` of AOMIC `sub-0022` and of `bert` (unsigned 8-bit, conformed) and their `rawavg.mgz` (unsigned 8-bit for AOMIC, 32-bit float for `bert`). Each took 32 to 155 ms and gave exactly the values and voxel-to-world matrix that nibabel reads and that `mri_convert` writes to NIfTI. Their footers, 582 to 5,454 bytes, hold `recon-all`'s tags and command lines. `bert`'s `rawavg.mgz` is the file opened in the [held-out comparison](#agreement-with-freesurfer-on-two-held-out-scans). `mgh.test.ts` reads three more of the repository's volumes on every run, CDMD's `orig.mgz` and `aseg.mgz` and fsaverage's `orig.mgz`, against nibabel's shape, matrix and values.

### Agreement with FreeSurfer on the MNI template

The T1 that Planum's [MNI template](mni-template.md) was reconstructed from, `tpl-MNI152NLin2009cAsym_res-01_T1w_scale-0.90.nii.gz` (193 × 229 × 193 voxels of 0.9 mm, RAS, 16-bit integers), was opened in the same way and compared with that anatomy's FreeSurfer 8.2 reconstruction.

| Measure | MindSnap and TopoFit against FreeSurfer 8.2 |
| :--- | :--- |
| 32 structures, median Dice (range) | 0.873 (0.578–0.951): lowest the right inferior lateral ventricle (0.578) and the central corpus callosum (0.638), highest the brainstem |
| Volumes of the 32 | MindSnap's smaller for 22; median difference −5.2% |
| Cerebral white matter, left / right | 230,355 / 230,768 mm³ against 248,676 / 247,699; Dice 0.933 / 0.931 |
| Cerebral cortex, left / right | 247,958 / 248,586 mm³ against 222,635 / 223,701; Dice 0.899 / 0.895 |
| Desikan-Killiany, median Dice (range) | 0.822 (0.594–0.895): lowest the left pericalcarine, highest the left insula |
| Pial area, left / right | 95,076 / 95,843 mm² against 96,363 / 97,810: −1.3% / −2.0% |
| Pial area per Desikan-Killiany region | median −0.7%, median absolute 4.8%; −22% (right frontal pole) to +19% (right temporal pole) |

The template is the average of 152 heads, smoother in contrast and shallower in its folds than any one scan, so neither method sees the kind of image it was made for. MindSnap gives it 7% less cerebral white matter and 11% more cortex than FreeSurfer. The volumes are in the scaled template's millimetres.

### Files that are not a scan of a head

Nine files that are not a T1-weighted scan of a whole head were opened in the same way. The classes are those of MindSnap's 103 that the labels hold, and the share without a parcel is that of [Cortical surfaces](#cortical-surfaces), in each hemisphere.

| File | Classes | Without a parcel, left / right | What the reader is told |
| :--- | ---: | :--- | :--- |
| A synthetic statistical map (z-values, 2 mm) | | | Refused: not a T1-weighted scan of a head |
| Noise: the voxels of the scan as acquired, shuffled | | | Refused, as above |
| A uniform ball, 140 mm across | 56 | 67.5% / 66.1% | Opened; the sheet says the surfaces and labels disagree |
| The scan as acquired, its contrast inverted inside the head | 103 | 28.1% / 37.0% | Opened; as above |
| FreeSurfer's `aseg.mgz`, label codes as intensities | 103 | 72.0% / 26.2% | Opened; as above |
| FreeSurfer's `ribbon.mgz`, a mask of the cortex | 98 | 69.8% / 17.6% | Opened; as above |
| The left half of the scan, the right set to 0 | 91 | 6.7% / 100% | Opened; as above |
| The scan above an axial plane 10 mm above the origin of surface RAS, the rest set to 0 | 102 | 6.9% / 8.2% | Opened; nothing said |
| The same subject's fractional anisotropy map, 1 mm | 103 | 7.7% / 7.8% | Opened; nothing said |

The page keeps no labels of a file it refuses. On the two refused files Brainchop 1.1.7's command-line tool labelled none of the classes and 5 of them.

The checks stop a volume that is not a head and say where the fitted surfaces do not match the labels. The fractional anisotropy map was segmented and fitted as if it were a T1, and the [contrast check](#contrast) passes it too: its 32 structures agreed with FreeSurfer's at a median Dice of 0.725 (0.236–0.853) and its pial areas were 7 to 10% below FreeSurfer's. The upper part of the head opened in the same way, with most of its cerebellum, brainstem and hippocampi below the cut. Only the reader knows what the file holds.

The left half was also opened without a licence, with its cortex meshed from the labels. MindSnap labels parts of that half as the right hemisphere, and the two surfaces hold 179 points in common. The AOMIC scan's two surfaces hold none.

### Contrast

The sheet cautions where the [white-to-cortex ratio](#segmentation) is below 1.15. The bound and the criterion were written before the measure was coded or run on any file: every T1-weighted file at or above 1.15, and every file of another contrast that opens below it. An earlier hand measurement had given 1.40 to 1.68 on T1-weighted scans and 0.96 on the inverted copy, and 1.15 lies about halfway between them on a log scale. Each file was opened once in headless Chromium without a licence, and the ratio read from the scan's statistics.

| Files | Number | White-to-cortex ratio | Cautioned |
| :--- | ---: | :--- | :--- |
| T1-weighted scans as acquired or as FreeSurfer keeps them: CDMD `sub_013` (as acquired, published, `orig.mgz`, `brain.mgz`), AOMIC, `bert`, `ds000117` `sub-01` | 7 | 1.31–1.76 | None |
| The MNI template | 1 | 1.26 | No |
| Copies of the CDMD scan: 2 mm voxels, 5 mm slices, moved by half a voxel | 3 | 1.46–1.52 | None |
| Synthetic T1 of five heads (SuperSynth) | 5 | 1.40–1.60 | None |
| Synthetic T2 of the same five heads (SuperSynth) | 5 | 0.99–1.11 | All |
| Synthetic FLAIR of the same five heads (SuperSynth) | 5 | 1.03–1.08 | All |
| The CDMD scan with its contrast inverted inside the head | 1 | 0.95 | Yes |
| A single subject's b0 image, skull-stripped (JHU) | 1 | 1.01 | Yes |

The criterion is met on all 28 files, and no ratio lies between 1.11 and 1.26. The other contrasts read near 1 and not well below it. MindSnap labels by intensity, so on a T2 or FLAIR image it calls much of the brighter tissue white matter, and the ratio measured on its labels moves toward 1. The margin to the bound is therefore small on both sides.

The check is narrow. The fractional anisotropy map reads 2.44, since its white matter is bright, and is not cautioned. The files of another contrast are synthetic but for the b0 image; no T2-weighted or FLAIR scan of a whole head, as a scanner acquires it, was tested. A uniform ball and FreeSurfer's cortex mask read 1.00 and are cautioned; FreeSurfer's `aseg.mgz` reads 1.71 and the upper part of the head 1.53, and neither is.

### Time and the surface fit on two laptops

On a laptop with an integrated AMD GPU (RDNA 2 architecture), in Chromium 156 on Windows 11, 16 consecutive runs of the same scan took 53 to 64 s each from the file to the open anatomy: 8 to 10 s to read and segment, 36 to 46 s to fit the surfaces and about 6 s to build the files. All 16 fitted both hemispheres, and each gave the areas of the table above. Before each GPU submission was held to one dispatch, about one run in four on this laptop lost its graphics device during the right hemisphere's fit (`DXGI_ERROR_DEVICE_HUNG`) and opened with the cortex meshed from the labels. Within one fit of 50 s, the alignment model ran for 5 s and the surface model for 22 s on the left hemisphere and 17 s on the right; creating each of the three sessions took 1 to 1.5 s, and the preprocessing under 1 s.

On an Apple M5 laptop (Metal 3), in Chromium 156 on macOS, 10 runs of CDMD `sub_013`'s published T1 (`sub_013_t1w.nii.gz`, not the conformed volume) took 11.0 to 11.7 s each: about 1.6 s to read and segment, 7.3 to 8.1 s to fit the surfaces and 1.9 to 2.0 s to build the files. Every run fitted both hemispheres with the same areas. Five runs with one dispatch per submission and five without took a median of 7.80 and 7.74 s to fit, so the limit costs no measurable time on this device. The alignment ran for 1.2 to 1.3 s and the left hemisphere for 3.1 to 3.4 s, 2.4 to 2.7 times the alignment, where the progress figure assumes 2.5. The alignment took about 0.8 times the reading and segmentation, as the figure assumes. These runs did not register the cortex, which adds four to five minutes on this laptop (298 s for AOMIC `sub-0022`, 225 s for `bert`).

The files that `scripts/scan-agreement.mjs` opened ran on the M5 in Playwright's build of Chromium 156, headless, while FreeSurfer reconstructed another scan beside it. The 30 runs of a file that could be fitted took 13 to 24 s each from the file to the open anatomy, and each fitted both hemispheres.

### Brainchop's own evaluation

Brainchop's authors report, in the [`brainchop-core` README](https://github.com/neuroneural/brainchop-core), a mean Dice of 0.826 against manual labels on the 11 structures MindSnap shares with Mindboggle-101, 0.790 across six cohorts with manual labels, and a scan–rescan absolute volume difference of 2.26% on OASIS-TRT-20. They report lower agreement on thick slices (0.729 at 5 mm). Planum has not reproduced these figures, and MindSnap had no published paper when this page was written.

### The registration route's test scans

`scripts/prepare_scan_statistics.py` writes `statistics-reference.json` from two scans, AOMIC-PIOP1 `sub-0022` and FreeSurfer's `bert`: per atlas, the median Dice of its regions against FreeSurfer 8.2 `recon-all` on the same T1, for the route and for FastSurfer 2.6. Their source data are kept outside the repository, under `data/cache/second-subject-gate`. The **Statistics** sheet shows these values where the registration ran. The registration mesh's 0.9 mm edge length was chosen on these two scans; the segmentation, the surface model and the registration settings were not. The script stops where an atlas falls below 90% of FastSurfer's vertex agreement or median Dice on either scan.

| Atlas | Route, median Dice | FastSurfer, median Dice |
| :--- | ---: | ---: |
| Desikan-Killiany | 0.918, 0.921 | 0.933, 0.925 |
| Destrieux | 0.820, 0.827 | 0.834, 0.827 |
| HCP-MMP | 0.888, 0.887 | 0.935, 0.944 |
| Julich-Brain | 0.873, 0.873 | 0.927, 0.930 |
| Schaefer | 0.900, 0.901 | 0.943, 0.949 |

### A scan that chose no part of the route

The registration mesh's edge length was chosen on AOMIC and `bert`, so the route was scored on a third scan that chose nothing. OpenNeuro `ds000117` `sub-01` ([Wakeman & Henson, 2015](https://doi.org/10.1038/sdata.2015.1), PMID 25977808; CC0; Siemens TrioTim 3 T, MPRAGE, 1 mm voxels) was named, and the criteria of the two test scans were fixed for it, before its file was downloaded. The route ran once: Brainchop 1.1.7's command-line MindSnap, TopoFit run natively, and the page's registration chain (`runChain`) with the WebAssembly tools under Node. Nothing was changed after the scores were read. The reference is FreeSurfer 8.2 `recon-all` on the same T1 and the comparison FastSurfer 2.6, as for the test scans. `recon-all`'s SynthSeg step stalled on the GPU for this scan and was run on the CPU with the same arguments.

| Atlas | Route, vertex agreement | FastSurfer | Route, median Dice | FastSurfer |
| :--- | ---: | ---: | ---: | ---: |
| Desikan-Killiany | 0.923 | 0.927 | 0.924 | 0.928 |
| Destrieux | 0.825 | 0.833 | 0.823 | 0.821 |
| HCP-MMP | 0.891 | 0.936 | 0.898 | 0.943 |
| Julich-Brain | 0.906 | 0.943 | 0.891 | 0.932 |
| Schaefer | 0.901 | 0.940 | 0.907 | 0.949 |

Every atlas is at or above 90% of FastSurfer's vertex agreement and median Dice, as required. The mean distance between the route's surfaces and FreeSurfer's, taken both ways, is 0.16 to 0.18 mm (FastSurfer 0.11 to 0.13 mm; criterion 0.5 mm). The registration's distance error is 18.55% (left) and 19.03% (right), inside the test scans' range.

Regional thickness met both [thickness criteria](#cortical-thickness-on-the-two-test-scans) on every atlas:

| Atlas | Regions | Route, r | FastSurfer, r | Route, median absolute difference (mm) | FastSurfer (mm) |
| :--- | ---: | ---: | ---: | ---: | ---: |
| Desikan-Killiany | 68 | 0.967 | 0.956 | 0.047 | 0.041 |
| Destrieux | 148 | 0.894 | 0.899 | 0.080 | 0.051 |
| HCP-MMP | 360 | 0.963 | 0.975 | 0.060 | 0.030 |
| Julich-Brain | 292 | 0.962 | 0.941 | 0.066 | 0.035 |
| Schaefer | 400 | 0.964 | 0.979 | 0.064 | 0.032 |

On MindSnap's Desikan-Killiany labels, before the registration, r is 0.968 and the median absolute difference 0.053 mm. The largest regional difference is +1.08 mm, in the left subcallosal gyrus of Destrieux. This is a third healthy adult.

### Tests

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `mesh.test.ts` | Taubin smoothing and the pull-back equal `filter_taubin` and `smooth_display` on a fixture written by the Python build (`web/test/fixtures/user-scan/make-mesh.py`); every voxel centre stays on its own side of the surface; the smoothing settings are `config/model.yaml`'s | pass |
| `mindsnap.test.ts` | Every MindSnap class is described, named and coloured as CDMD describes the region of the same FreeSurfer name, and covers every aseg structure and Desikan-Killiany parcel CDMD draws | pass |
| `mgh.test.ts` | Five MGH volumes written by nibabel 5.5.0 (`web/test/fixtures/user-scan/make-mgh.py`), one of each type, on a tilted grid, gzipped or not, read through `mghToNifti` and `readNifti` with the shape, the affine and the values nibabel reads; the NIfTI holds each type as itself, with an sform alone; a sixth volume, whose header states no grid, is refused, as are a file that is not MGH, a series, another type, a volume over the limit, a truncated file and a damaged gzip, also where the damage follows the values; a footer is not kept. Three volumes FreeSurfer wrote, CDMD's `orig.mgz` and `aseg.mgz` and fsaverage's `orig.mgz`, give nibabel's shape, matrix and values, compared by SHA-256, without their footers | pass |
| `conform.test.ts` | The resampling reads the source at each target voxel centre in world millimetres, whatever the two grids' orientations; the white-matter median becomes 144 | pass |
| `scan.test.ts` | The white-to-cortex ratio is the median of the cerebral white matter over the median of the cortex, other labels left out, and fails without one of the two tissues; labels centred off the scan are refused; labels without white matter or cortex in a hemisphere, or with fewer than half of MindSnap's classes, are refused, and a head that lacks structures passes down to half of the classes; areas of millimetre surfaces are in mm² | pass |
| `topofit/preprocess.test.ts`, `topofit/topology.test.ts` | The 0.99-quantile rule, the 2 mm RAS sampling, each hemisphere's affine from its own 12 points and the crop equal the reference port's; the template grows to 245,762 vertices, closed at every level, with `deepsurfer`'s graph tables | pass |
| `volumes.test.ts` | Each global measure counts FreeSurfer 8.2's codes on a labelled grid, aparc+aseg's parcels as cortex, the brainstem, the optic chiasm, the substantia nigra and codes outside the LUT left out; hypointensities take the side of their MNI305 x, and without a transform no side is given; the volume inside a closed surface wound outward is exact and negative wound inward, and the cortex is the pial surface's less the white one's; a vertex's `GrayVol` share is a third of its triangles' mean corner thickness times their mean area on the two surfaces; `talairach.xfm`'s affine is read and a file without one refused; eTIV is 1948.106 cm³ over its determinant; a scan gives only the measures that passed, the surface ones where it was fitted | pass |
| `thickness.test.ts` | Between two sheets 2.5 mm apart, a vertex whose own pial position lies 3.9 mm away reads 2.5 mm, and the mean of the two directions where they differ; a region's mean and standard deviation are over its measured vertices, or over every vertex, 0 included, where asked, the SD over the count, and a region mostly at 0 has none either way; a byte is 0 for an unmeasured vertex alone; the key spans the 1st to 99th percentile, out to the half millimetre | pass |
| `tables.test.ts` | A connectivity table without one of its areas keeps each remaining pair's value; an F-TRACT delay takes the distance between the scan's centroids, none within an area or to a parcel without a region, and a placed area without a centroid fails; a term's rows are counted again on the regions kept, and a term that reaches none is left out; a table none of whose regions the scan draws is left out | pass |
| `anatomy.test.ts` | A vertex takes the first parcel of its side from white to pial and reads the scan at mid-depth; a vertex has a thickness where it has a parcel; no more than three parcels meet at a vertex, also where two vertices would hand a triangle back and forth, and at a point both hemispheres' label-meshed surfaces hold | pass |
| `files.test.ts` | The built anatomy loads through the viewer's model as a published one does, every region drawn where it lies; a fitted scan carries a thickness byte per vertex of each atlas and a mean for every cortical region and none for the medial wall, and the model attaches them; a cortex meshed from the labels carries none; a fitted scan with `fsaverage`'s atlases carries a 17-network byte and a language byte per vertex of each atlas, each region's 17-network counts, the language figures and its cut, with the medial wall at 0, a body-map code per vertex of each atlas on the strip alone, each hemisphere from its own bytes, and the model reads and attaches them; a scan without those atlases carries none of the maps; a scan without a registration carries the stimulated structures and its parcels' layers alone, and a registered one all nine group tables, which the model accepts and which keep the published values of the areas drawn; each volume is the one its record names | pass |
| `files.test.ts` (scan's space), `partition.test.ts`, `user-map-scan.test.ts` | A fitted scan publishes one space, the scanner's, moved by the grid centre's place on the scan and bounded by the labelled voxels widened by 4 mm, and a cortex meshed from the labels publishes none; each atlas lists the surface vertex of every parcel vertex, at that vertex's position, and a map of scanner x read through the published space gives each one the value at the middle of its depths; the viewer draws a map on a scan from the listed vertices with no field, and refuses a list that is too short and a vertex that is not the parcel's | pass |
| `OverlayPopover.svelte.test.ts`, `CoordinatePopover.svelte.test.ts`, `CoordinateReport.svelte.test.ts`, `key.test.ts` | On a scan, **Overlay** and **Coordinate** show no template list and say the scan's space; a coordinate beyond the brain is said; the report and its CSV name scanner millimetres and the scan's space; a saved image's caption says the scan's own space | pass |
| `space-wording.test.ts`, `OverlayPopover.svelte.test.ts`, `key.test.ts` (subject folder) | On a subject folder with its warp, both popovers list the scan's own space first and chosen, then MNI152NLin2009cAsym; a map read in it is said to come through the folder's registration, and its caption names the template; a refused warp is said after the scan's own intro; a registration the viewer cannot invert is named in the reader's language | pass |
| `files.test.ts` (sulcal depth), `subject.test.ts`, `fsaverage/read.test.ts`, `register/chain.test.ts` | A cortex with a depth publishes its span, and the viewer's model decodes each parcel vertex's depth to the value at its surface vertex; a cortex meshed from the labels, and a fitted one before its registration, carry the neutral value, no span and no exported depth; a depth that one hemisphere lacks, that is not one per vertex, not finite or flat is refused; a subject's `?h.sulc` is published as the folder holds it, and one of another size is refused; a value is carried to a point from its closest point on a surface, as the sphere is; the chain measures the depth on a 0.75 mm mesh on files of its own, and the registration keeps its 0.9 mm mesh and that mesh's depth; the archive holds `?h.sulc` once the scan is registered | pass |
| `occlusion.test.ts`, `occlusion.svelte.test.ts`, `files.test.ts` (openness), `subject.test.ts` | The directions are a Fibonacci lattice; a normal weights each face by its angle; a convex solid is fully open; a ray stopped at distance d counts d over the radius, weighted by its cosine, by either face and only within the triangle's three edges, the value an independent calculation gives; a fold past the radius shuts nothing; a triangle is tested for each ray that reaches it, whichever vertex was cast before; every n-th vertex cast alone gives the whole cast's values, as do 1, 3 and 8 workers and real workers in the browser; a worker's error, an answer for other vertices and a worker that fails before it has its job fail the cast, and its workers are ended; a cast has started once every worker has its job; the anatomy casts each pial surface with the appearance's occlusion and writes each parcel vertex's value from its surface vertex, on a label mesh and on a subject folder; an openness of the wrong length or outside 0 to 1 is refused; a cortex not cast is fully open | pass |
| `annotation.test.ts` | An annotation holds each vertex's entry as its colour, 0 without one, then the numbered colour table, byte for byte; a label outside the table is refused; each atlas's table is fsaverage's and no two of its entries share a colour; a curvature file holds the counts and a big-endian float32 per vertex; both are read back, and an annotation without its table, cut short or naming a vertex it does not hold is refused, as is a curvature file of another kind; a label file lists each vertex with its white position to 0.001 mm, as `recon-all` writes `cortex.label` | pass |
| `group-maps.test.ts` | A Schaefer parcel's 17-network is the third field of its 17-network name, numbered from 1, and the medial wall has none; another order's name and an unpublished network are refused; a region's counts list its assigned vertices most first, ties in the published order; a vertex's area is a third of its triangles' midway between the surfaces; the language figures are shares of cortex area at each floor, the maximum and the left share of the summed value; the central strip is one hemisphere's cortex vertices under Destrieux's strip labels, and a missing label is refused; a vertex keeps its movement on the strip and none off it; the body figures are the strip's area, its assigned share, each movement's area and its share off the strip, and a strip one movement does not win is refused | pass |
| `subject.test.ts` | A subject is the folder above `surf/lh.white`; several are refused, and a missing file is named; `?h.pial.T2`, `?h.pial.FLAIR` or `?h.pial.T1` stands in for a missing `?h.pial`; the labels keep the codes the anatomy draws; an annotation entry is matched by name and an unknown name stops the build; a synthetic subject builds into an anatomy the viewer's model loads, with its own two annotations, the three carried atlases, the three group maps through its `sphere.reg`, the body map on the strip its own Destrieux annotation labels, FreeSurfer's thickness and no stage but the building timed, its global volumes, its eTIV from `talairach.xfm`, read where the folder holds it, a `GrayVol` for each region with a thickness, the CNR and SNR computed and the file named for each quality measure it lacks; its export holds the subject's files as the scan shows them and every atlas, and a FastSurfer folder's records Desikan-Killiany alone as its own; volumes off the conformed grid, `norm.mgz` among them, and files that differ in their vertices are refused; an archive is the folder of its README and CSV, as a `.zip` or unpacked, and one without `provenance.json` or without surfaces is refused; the archives of a subject and of a fitted scan, registered and not, reopen with every built file identical but `manifest.json` and `statistics.json`, which differ by the archive's name and the building time alone, the T1's bytes not scaled again and the grid the provenance's; a file an archive lacks is named | pass |
| `files.test.ts` (export), `zip.test.ts`, `provenance.test.ts`, `register/surface-file.test.ts` | The exported labels, read back by the viewer's NIfTI reader, are the scan's on the whole 256³ grid with the labels' matrix, as 16-bit integers with an sform alone; `orig.mgz` holds the scan's bytes on the same grid, with the field of view in its footer; each exported surface and `sphere.reg` holds the fitted vertices bit for bit and the fit's faces, and states the grid's centre and `../mri/orig.mgz`; the exported thickness is the fit's at each vertex, the depth the registration's, and each exported annotation names at each vertex the region the fixture placed there, for the five atlases; `cortex.label` lists the vertices of Desikan-Killiany's cortical regions at their white positions; before the registration the archive holds `aparc` alone, MindSnap's parcel at each vertex, and no `sphere.reg` or depth; a scan without fitted surfaces exports its T1, labels, provenance and CSV; the anatomy keeps each surface vertex for vertex and its provenance; the volume geometry is written as FreeSurfer writes it and the surface still reads; the archive's entries, read from its central directory, inflate to the files with their CRC-32, UTF-8 names and the time given; `unzip` reads its own archives and stored and deflated entries with extra fields, folders and a comment, and refuses an encrypted, bzip2, damaged, truncated, split or ZIP64 archive and one with a wrong CRC-32; the provenance reads back without the export's stamp, and one of another version, of a cortex meshed from the labels or contradicting itself is refused | pass |
| `dicom.svelte.test.ts` | dcm2niix, as the page loads it, lists two written series whose files share names, each with its own folder's files, and converts the chosen one with every voxel at the position the series gave it; a series spread over two folders is one series and converts whole; a tree of more than 64 folders is listed as one; a listing keeps the series with an image matrix and marks the one guessed `T1w`; files without a DICOM image are refused; cancelling stops the worker | pass |
| `dropped-files.test.ts` | A dropped folder gives every file under it, at any depth, each with its path; a folder that cannot be read fails | pass |
| `kept-scan.svelte.test.ts` | The kept files are read back byte for byte as the page's anatomy; the staged build is the one kept; keeping another scan leaves none of the first one's files; a removed scan is gone; a scan whose files the browser cleared is forgotten | pass |
| `view.test.ts`, `progress.test.ts` | Each plane shows the voxels its edge letters name; a surface draws one segment where a triangle crosses a plane; the progress figure runs once from 0 to 1 and never back; a step that says nothing counts evenly to 80% over its expected time, then ever more slowly, and never reads whole | pass |
| `user-scan.svelte.test.ts`, `ScanDialog.svelte.test.ts`, `statistics.svelte.test.ts` | Each stage runs once with its time; cancelling leaves nothing running; a scan being registered opens first, its atlases are staged and shown on request, a failed registration keeps the open scan, and cancelling after it opened keeps it; a failed fit, a missing WebGPU and a missing licence are said; a licence FreeSurfer accepts is kept in the browser and the next scan runs under it, and one it refuses or could not check is not kept; without a licence the scan runs no FreeSurfer stage; leaving the page asks first while a scan runs; a file dropped anywhere on the page is read while the dialog is open, and not while a scan runs; DICOM files of one series are converted and read, a folder's several series are listed with the one guessed T1-weighted offered and the reader's choice converted, files without a DICOM image and a series of several volumes are said in their own words, cancelling or closing stops dcm2niix, and files dropped meanwhile are left alone; a FreeSurfer volume that cannot be read is told why; the sheet shows only what was measured and names the file; it says where the white-to-cortex ratio is below 1.15, where a hemisphere's pial area without a parcel is over 15% and where a voxel side is over 1.5 mm, before the measurements, and not at any of the bounds; the global volumes are listed under the measurements, and a subject folder's say they are FreeSurfer's computation on its files; the CSV holds every measurement and is named after the file; the archive control saves the open scan's files under the file's name and reads **Download labels and surfaces (ZIP)** on a fitted scan and a subject folder; a scan read back from an archive is said above the sheet; the file chooser takes `.zip`; a kept scan is saved again with its atlases when its registration ends, and a newly opened scan is not the kept one | pass |
| `DataBar.svelte.test.ts` | The **Subject** list names the open file and says a cortex meshed from the labels; a dialog opened from the lists closes them; an open scan still being registered holds no other subject; the open scan is kept and removed at the reader's word, the control waits while the browser writes, and a scan the browser did not save is said | pass |
| `curvature.test.ts` | On an exact quadratic patch the principal curvatures are the eigenvalues of twice its form, larger in magnitude first, with FreeSurfer's sign on a bowl and a dome, also where the normal needs the tangent frame's fallback; an ill-conditioned fit takes the extreme height ratios; every vertex of a sphere has H < 0 and K > 0; a vertex's area is a third of its triangles'; a face naming no vertex is refused; a region's six columns follow `mris_anatomical_stats`, the folding term below zero where |k2| exceeds |k1|, and areas alone give `NumVert` and `SurfArea`; a scan keeps `SurfArea` alone, and a subject region without a column is refused | pass |
| `statistics.test.ts`, `panels/statistics.test.ts` | A registration is outside the test scans' range only past 0.5 points over their highest distance error, or with more folds; the CSV adds the global volumes in FreeSurfer's order under its terms, then each region's `GrayVol`, then its other `aparc.stats` columns under FreeSurfer's units, after the rows it had, and a kept scan without them adds none; the sheet lists the global volumes in that order, a hemisphere's sides only where both are given, a `GrayVol` column only where the scan gives one, a subject region's vertex count, white area and `MeanCurv` with its note, `ThickStd` on its own annotations, and of a scan the white area alone | pass |
| `quality.test.ts`, `statistics.test.ts`, `panels/statistics.test.ts` | A vertex normal sums its triangles' unit normals, whatever their area or angle, and a surface wound inward is refused; the volume is read trilinearly, held within half a voxel of its edge and 0 beyond; surface RAS reaches the voxels of a scan as read through both headers; the contrast reads white matter 1 mm inside and grey matter 0.3 of the thickness outside along the normal, 0 off the cortex; the SD is FreeSurfer's single-precision one over n − 1; the CNRs are the analytic ones of two nested surfaces; white matter is eroded three times over the 26-neighbourhood; the Euler number counts each edge once; a region's contrast counts its zeros and the medial wall counts in no region; a folder names each missing file and gives no value in its place, and defect labels of another surface are refused; a scan processed here gives the contrast alone, and a cortex meshed from the labels no measure of its surfaces; the sheet names FreeSurfer's file or tool under each measure and says once why the measures of one reason are absent; the CSV gives the rows under FreeSurfer's names, the regions' after the hemispheres' | pass |
| `subject.test.ts` (thickness) | A subject folder's own regions count their vertices of 0 in their mean and SD, and a carried atlas's leave them out | pass |
| `files.test.ts` (volumes), `anatomy.test.ts`, `subject.test.ts` (columns) | A fitted scan gives no region's `GrayVol`, and of the other columns `SurfArea` alone, the white surface's area; a scan's white surface gives its areas and a subject's its curvature; a subject folder gives every column to each region, its Desikan-Killiany vertex counts summing to the hemisphere's without the medial wall | pass |
| `web/build/brainchop-glue.test.ts` | The page's bundle carries Brainchop's glue without its Node-only top-level `await`, so the first visit keeps its size (BUILD-15) | pass |

## Limitations

The result is a research method's, on a device nobody has checked. It is not for diagnosis, treatment or any other clinical decision.

MindSnap is one model, trained with FreeSurfer-convention labels, and Planum has measured it on three healthy adults' scans and on the MNI template. Its agreement with FreeSurfer there says nothing about a child's, an older adult's or a patient's brain, a lesion, an implant, contrast agent, a field strength other than 3 T or a sequence other than a T1-weighted one. Brainchop reports lower agreement on thick slices and on strongly tilted heads. A scan is resampled to 1 mm, so detail finer than that is lost and coarser slices are interpolated. On copies of one scan, a grid half a voxel off lowered the pial area by 4%, and voxels of 2 mm or slices of 5 mm by 7 to 8%. No check tests the contrast: a fractional anisotropy map of the same head was segmented and fitted as a T1.

Structure volumes are voxel counts at 1 mm³, without partial-volume correction, so they differ from the structure rows of FreeSurfer's `aseg.stats`. The global volumes follow FreeSurfer 8.2's definitions, which use none. A scan segmented here gives those that came within 5% of FreeSurfer's on three heads, which are few. It gives no `BrainSegVol`, `SupraTentorialVol`, `SubCortGrayVol` or regional `GrayVol`, and no intracranial volume, since it has no affine to MNI305. No volume is compared with a norm.

TopoFit's surfaces are not `recon-all`'s. They have no topology correction step of their own because the template's topology is kept. Their mesh is about twice as dense as FreeSurfer's, so a region's vertex count and curvature columns differ by 45 to 83% from FreeSurfer's, and a scan gives its white area alone among them. Their sulcal depth is FreeSurfer's measure on a remeshed copy, not `recon-all`'s on its own surface. Thickness is measured between their nearest vertices. On the two test scans a region's mean differed from FreeSurfer's by a median of 0.06 to 0.09 mm, and by up to 1.62 mm in one region. On the three scans their pial area is 3 to 5% below FreeSurfer's, on the MNI template 1 to 2%, and FreeSurfer's vertices lie a median of 0.10 to 0.15 mm from them, with a 95th percentile of up to 3.85 mm in the insula. The Desikan-Killiany parcels on them are MindSnap's volume labels read along each vertex's white-to-pial segment, not FreeSurfer's surface parcellation, and a small region's area differed from FreeSurfer's by up to 73%.

The fold shading is cast on each hemisphere's own pial surface, so neither the other hemisphere nor the cerebellum shades it, as on a published anatomy. A scan whose registration fails stays unshaded. The cerebellum is one surface a side, without the fissures the published lobules open.

The surface fit and the registration run only under the reader's own FreeSurfer licence. The registration needs fitted surfaces. It adds four to five minutes on an Apple M5, and each hemisphere's tools hold up to about 610 MiB of memory while they run. Destrieux, HCP-MMP, Julich-Brain and Schaefer are group atlases carried through a registration of the folding pattern, not boundaries found in the scan. The group tables describe each area in other people, and sit where that registration puts the area. All five came within 90% of FastSurfer's agreement with FreeSurfer on the two test scans, which set the registration mesh's edge length, and on CDMD `sub_013`, on which the rest of the route was chosen. No scan that set neither has been measured.

The cortex meshed from the labels, used where the fit cannot run, follows the 1 mm voxels and carries no measurement. Its sulci are shallower than a fitted surface's, so it is shaded less. The fit needs WebGPU and can fail on integrated graphics; the scan then opens with the label mesh and says so.

A DICOM series opens if dcm2niix converts it to one 3-D volume. Planum checked classic single-frame MR series, two written for the test and those of one Siemens session. Enhanced multi-frame files, other vendors' files and compressed transfer syntaxes were not opened. Every file given is read before the series are listed, which took 36 s for one session of 3 GB and about four minutes on a first read from a USB drive. The scan is then named by the series number and description, as the scanner's operator set them.

A FreeSurfer subject folder is drawn as it stands: Planum checks that its files describe the same vertices and the conformed grid, not that the reconstruction is good. A subject run with `-hires` is not read. The folders opened were written by FreeSurfer 8.2 and FastSurfer; one from an earlier FreeSurfer was not tried. A FastSurfer folder without `--fsaparc` shows FastSurfer's DKT labels under Desikan-Killiany's name, and its Destrieux is the group atlas, which differed from the subject's own annotation at about one vertex in six on three folders. Its structure volumes are voxel counts of `aparc+aseg.mgz`, so they differ from `aseg.stats`' structure rows, and codes the anatomy does not draw are left out. Its global volumes are counted on `aparc+aseg.mgz` read as aseg's codes, which equals `aseg.mgz` on the three FreeSurfer 8.2 folders. They, `GrayVol` and the curvature columns follow FreeSurfer 8.2's definitions, so a folder of another version may differ from its own stats files. On the atlases carried from `fsaverage`, a region's thickness leaves out the medial wall's vertices of 0, which `mris_anatomical_stats` would count. A hemisphere's mean thickness is over its vertices above 0, not over `?h.cortex.label` as `aparc.stats`' `MeanThickness` is. A folder without `talairach.xfm` gives no intracranial volume. HCP-MMP, Julich-Brain and Schaefer are group atlases carried through the subject's `sphere.reg`. A phone's browser may offer no folder to choose.

Yeo's 17 networks, the language network and the body map are group maps: where a group's resting-state networks, 804 other people's language areas and 486 other people's movements fall once this cortex is aligned by its folds, not this person's networks, language areas or movements. The language map is the same group's on any brain, so it does not say which hemisphere holds this person's language. The body map is drawn on the central strip only and does not separate motor from sensory cortex, as on a [published anatomy](body-map.md). The checks the build runs on a published anatomy's language map and body map are not run on a scan in the browser, and a scan carries no visual field map.

A map or a coordinate on a scan is read where its header or its numbers place it. Planum cannot tell a map in a template, or from a session not aligned to this T1, from a map of the scan's space. Such a map is drawn in the wrong place, or refused where it misses the brain. A map of the same session is placed as well as the two acquisitions agree: no registration corrects movement between them or the distortion of an echo-planar image. The check maps were synthetic or the scan's own T1, and no functional map of a session was opened.

MNI152NLin2009cAsym on a subject folder is FreeSurfer 8.2's SynthMorph registration as the folder holds it. Planum did not run it, and checks its file, its folds and its hemispheres, not how well it fits this brain. Only FreeSurfer 8.2's `recon-all` writes the warp, so a folder from an earlier FreeSurfer or from FastSurfer offers the scan's own space alone. The registration was measured on three healthy adults, against one template. A coordinate is placed through 1.5 mm nodes, which put it a 95th percentile of 0.14 mm from where the warp itself puts it at the template's voxel centres, more than the 0.1 mm the gate set. A map in MNI152NLin2009cAsym is read through that field inverted node by node. A node whose seed or path reaches a node without a displacement has no value, as on a published anatomy, and at the brain's edge such a node can lie where the folder's own inverse warp has a point (see [validation](#inverting-the-folders-field)). A landing is the template's location carried onto this brain, not this person's own peak.

The quality measures are FreeSurfer's definitions, checked against FreeSurfer's own output on three folders. On a scan processed here only the grey–white contrast is given, and it came within 1.5 points of FreeSurfer's on three heads, which are few. None of the measures says whether a scan or a reconstruction is good enough for a purpose; Planum sets no bound on them.

A scan that is not kept exists for the life of the page. A kept scan stays in one browser on one device, and the browser can clear it. Neither is shared by a link. An archive saved by an earlier Planum, without `provenance.json`, is not read back, nor is one of a cortex meshed from the labels. A file edited after the export is read as it stands, and the archive's provenance then no longer describes it.

## Code availability

Code
: [`web/src/lib/core/user-scan/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-scan) (`open.ts`, `mgh.ts`, `dicom.ts`, `scan-worker.ts`, `scan.ts`, `conform.ts`, `mindsnap.ts`, `mesh.ts`, `anatomy.ts`, `files.ts`, `mni.ts`, `tables.ts`, `statistics.ts`, `thickness.ts`, `volumes.ts`, `quality.ts`, `group-maps.ts`, `export.ts`, `provenance.ts`, `subject.ts`, `annotation.ts`, `zip.ts`, `view.ts`, `progress.ts`; `topofit/`, `fsaverage/`, `register/`), [`web/src/lib/state/user-scan.svelte.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/user-scan.svelte.ts), [`web/src/features/scan/ScanDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/scan/ScanDialog.svelte), [`web/src/features/statistics/StatisticsDialog.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/statistics/StatisticsDialog.svelte), [`web/src/lib/ui/dropped-files.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/ui/dropped-files.ts), [`web/src/lib/core/assets/local-anatomy.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/assets/local-anatomy.ts), [`web/src/lib/state/kept-scan.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/state/kept-scan.ts), [`web/build/brainchop-glue.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/build/brainchop-glue.ts), [`scripts/prepare_scan_topofit.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_topofit.py), [`scripts/prepare_scan_statistics.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_statistics.py), [`scripts/prepare_scan_fsaverage.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/prepare_scan_fsaverage.py), [`scripts/scan-tools/`](https://github.com/JoshuaDuq/planumatlas/tree/main/scripts/scan-tools) (`Makefile`, `fs-wasm.patch`, `notice.py`, `stamp.mjs`)

Tools
: [`public/scan-tools/`](https://github.com/JoshuaDuq/planumatlas/tree/main/public/scan-tools), with [`NOTICE.txt`](https://github.com/JoshuaDuq/planumatlas/blob/main/public/scan-tools/NOTICE.txt)

Configuration
: [`web/package.json`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/package.json) pins `@brainchop/core` 1.1.7, `onnxruntime-web` 1.31.1 and `@niivue/dcm2niix` 1.4.20261029. `SCAN_TOOLS` in [`web/vite.config.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/vite.config.ts) is where the site serves the registration tools; tests leave it unset and do not register. The smoothing settings are `structures.smoothing` of [`config/model.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/model.yaml).

Tests
: `web/src/lib/core/user-scan/*.test.ts` and its `topofit/`, `fsaverage/` and `register/` folders, `web/src/lib/state/user-scan.svelte.test.ts`, `web/src/lib/state/kept-scan.svelte.test.ts`, `web/src/lib/ui/dropped-files.test.ts`, `web/src/features/scan/ScanDialog.svelte.test.ts`, `web/src/features/statistics/statistics.svelte.test.ts`, `web/src/features/masthead/DataBar.svelte.test.ts`, `web/src/lib/core/panels/statistics.test.ts`, `web/build/brainchop-glue.test.ts`

```bash
npm test --prefix web -- src/lib/core/user-scan build/brainchop-glue.test.ts
npm run test:browser --prefix web -- src/features/scan src/features/statistics src/features/masthead/DataBar.svelte.test.ts src/lib/state/user-scan.svelte.test.ts src/lib/state/kept-scan.svelte.test.ts
```

Validation
: [`scripts/scan-agreement.mjs`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/scan-agreement.mjs) opens a file as a scan in a development server's page and compares it with the published FreeSurfer reconstruction of the same head. It printed the figures of [The scan as acquired](#the-scan-as-acquired), [Coarser voxels](#coarser-voxels), [the MNI template](#agreement-with-freesurfer-on-the-mni-template) and [Files that are not a scan of a head](#files-that-are-not-a-scan-of-a-head). It needs a computer with WebGPU, and a FreeSurfer licence to fit the surfaces:

```bash
npm run dev --prefix web
node scripts/scan-agreement.mjs data/cdmd/input/sub_013_t1w.nii.gz --licence ~/.freesurfer/license.txt
node scripts/scan-agreement.mjs data/mni152/input/tpl-MNI152NLin2009cAsym_res-01_T1w_scale-0.90.nii.gz mni152 --licence ~/.freesurfer/license.txt
```
