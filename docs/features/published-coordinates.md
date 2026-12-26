# Published coordinates

A coordinate reported in a named Montreal Neurological Institute (MNI) template is carried onto one brain, subject `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD), through that template's registration and marked with a sphere of 5 mm radius (Fig. 1a). Two templates, MNI152NLin2009cAsym and SPM12's tissue probability maps, were registered to this brain with SynthMorph (FreeSurfer 8.2; Hoffmann et al. 2024, [doi:10.1162/imag_a_00197](https://doi.org/10.1162/imag_a_00197)), and each inverse warp is published as a displacement field on a 1.5 mm grid. After registration, 14 deep structures overlap this brain's own at a Dice overlap coefficient (Dice) of 0.80–0.92 and the cerebral cortex at 0.72–0.74, and a point carried to this brain and back returns within 0.06 mm at the median. The report gives each region's share of the sphere, never a single cortical parcel, because a single-parcel lookup from template space agreed with this brain's own parcellation at only 47% of points in template cortex. The landing is a template location on one brain, not that person's activation. On the [MNI template](mni-template.md), which is MNI152NLin2009cAsym itself, a coordinate in that space is placed by the template's scale alone, with no field, and positions are shown in that space's millimetres. The report then lists Julich-Brain's probabilities at the coordinate itself, read from its MNI152NLin2009cAsym maps.

```{figure} figures/published-coordinates-1-light.webp
:alt: Three panels. a, an oblique view of the left side of a brain coloured by Destrieux regions with a small dashed ring and centre dot on the inferior frontal gyrus. b, a coronal cut seen from the front with the same ring on the left hemisphere's cut face. c, the report panel listing the entered coordinate, its landing, the region with the largest share of the sphere in each of five cortical atlases, and two Julich-Brain areas with their probabilities.
:name: fig-published-coordinates-1

**A coordinate of MNI152NLin2009cAsym placed on one brain and reported as shares of a sphere.** The coordinate is (−42, 22, 6) mm, placed on CDMD `sub_013` with the Destrieux atlas, each region in its own colour. **a**, [The coordinate](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&coord=-42,22,6&space=mni152nlin2009casym) in the default oblique view, from the left, above and in front. The ring marks the sphere of 5 mm radius and the dot its centre, on the triangular part of the left inferior frontal gyrus. **b**, [Coronal cut at y = 23.4 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&coord=-42,22,6&space=mni152nlin2009casym&cut=coronal&pos=23.4&view=anterior) through the landing, seen from the front (the left hemisphere on the image's right). The cut faces carry the Destrieux labels the sphere is measured against. **c**, The report. The coordinate lands at (−33.4, +23.4, +38.2) mm surface RAS, in cortex. Of the sphere, 36% is in no cortical region. Each atlas's row names its largest region: the triangular part of the inferior frontal gyrus in Destrieux (37%) and Desikan-Killiany (40%), area 45 in HCP-MMP (34%), area Op9 in Julich-Brain (35%) and ventral prefrontal cortex 4 of default mode B in Schaefer (38%). At the coordinate itself, Julich-Brain gives a probability of 54% for area Op8 and 23% for area Op9. The rest of the report is not shown. Scale bars in **a** and **b** are valid at the depth of the camera's target.
```

## Data

| Input | Version / source | Use |
| :--- | :--- | :--- |
| MNI152NLin2009cAsym T1-weighted image (T1) and brain mask, 1 mm | TemplateFlow, SHA-256 pinned in `config/coordinate-spaces.yaml` ([Fonov et al.](../reference/references.md#group-data-and-templates)) | Published space |
| SPM12 tissue probability maps (TPM; `tpm/TPM.nii`), 1.5 mm | SPM12 r7771, pinned commit ([Ashburner and Friston 2005](../reference/references.md#group-data-and-templates)) | Published space |
| MNI152NLin6Asym, MNI152Lin, 1 mm | TemplateFlow, pinned | Measured only, no field published |
| CDMD `brain.mgz`, `aseg.mgz` (FreeSurfer's automatic segmentation volume, aseg), Schaefer-400 7-network annotations | FreeSurfer 8.2 reconstruction | Registration target and scoring |
| Julich-Brain 3.1 probability maps (207 maps in each hemisphere: 200 areas and 7 gap maps) and maximum-probability maps, MNI152NLin2009cAsym 1 mm | EBRAINS, [doi:10.25493/KNSN-XB4](https://doi.org/10.25493/KNSN-XB4) ([Amunts et al. 2020](../reference/references.md#cortical-and-subcortical-atlases)); both folders' tree digests pinned in `config/julich-probabilities.yaml` | Probabilities at the coordinate |

The registration script writes each published space's field as the NIfTI `data/<anatomy>/coordinates/<space>-field.nii.gz` and the measurements of all four templates as one report, `data/<anatomy>/coordinate-registration.json`; both are committed. The build writes the field the viewer reads, `public/models/<anatomy>/coordinates-<space>.field`. That file holds gzipped `int16` displacements in hundredths of a millimetre, with `−32768` at nodes outside the brain. In `manifest.json`, `coordinate_spaces` carries `radius_mm`, each field record, the checks, the citation and licence of each space, and the measured offsets of the alternatives.

| Space | Field grid (nodes) | Spacing, origin (template mm) | Decoded (bytes) / gzipped |
| :--- | :--- | :--- | ---: |
| MNI152NLin2009cAsym | $103 \times 128 \times 110$ | 1.5 mm, (−76.5, −112.5, −76.5) | 8,701,440 / 3.29 MB |
| SPM12 (TPM) | $100 \times 126 \times 112$ | 1.5 mm, (−73.5, −109.5, −76.5) | 8,467,200 / 3.22 MB |

The site serves each field in a smaller layout, made at build time (`web/build/coordinate-files.ts`). Each displacement is stored as its difference from the value predicted by its lower neighbours on the three grid axes, one byte plane at a time, then gzip-compressed. This takes CDMD's two fields from 3.29 and 3.22 to 1.14 and 1.12 MB. The build decodes every file again and stops unless it gives back the published displacements byte for byte. The viewer decodes them in a worker and checks them against the manifest's `decoded_sha256`.

`scripts/fetch_julich_probabilities.py` writes the Julich-Brain probabilities once, for every anatomy, to `public/models/mni152nlin2009casym/`. `julich-probabilities.json` (54 KB) is the area table. `julich-probabilities.field` holds 4,016,522 values in a $147 \times 184 \times 138$ voxel crop: 15,782,190 bytes decoded, 4.44 MB gzipped. In `manifest.json`, `julich_probabilities` names the table and its checksum.

## Method

### Template images

Each template's files were downloaded and checked against their SHA-256 checksums. For a T1 template, the brain-masked T1 was the moving image. SPM12 normalises to tissue probability maps, not to a T1, so a T1-like image was built as $0.55\,g + 1.0\,w + 0.15\,f$ from the grey ($g$), white ($w$) and fluid ($f$) classes, with brain where $g + w + f > 0.5$.

### Registration

`mri_synthmorph register -m joint` (FreeSurfer 8.2; joint affine and deformable registration, with forward and inverse warps) registered each skull-stripped template to CDMD `brain.mgz`. The script stops unless the FreeSurfer build stamp equals the anatomy's `freesurfer_build`. SynthMorph ran on the central processing unit (CPU). Its outputs are recorded by checksum and are not expected to reproduce bit for bit.

### Scoring

`mri_synthseg --parc --robust` labelled each template, and `mri_synthmorph apply -m nearest` carried the labels onto aseg's grid. The script then measured four quantities, the first three against CDMD's aseg. Hemisphere agreement is the share of lateralised tissue that lies on its own side. Dice was computed for 14 structures: thalamus, caudate, putamen, pallidum, hippocampus, amygdala and lateral ventricle on each side. Cortex Dice compares the carried cortex with aseg's. The round-trip distance, template → brain → template, was taken at every template brain voxel. It tests that the forward and inverse warps agree with each other, not that either aligns the template with this brain; the Dice values measure the alignment. An empty structure raises an error rather than scoring not-a-number (NaN), which would pass every limit.

The acceptance limits were set after a pilot on CDMD, made on 2026-10-31, had registered MNI152NLin2009cAsym and MNI152NLin6Asym, so they were not chosen blind for those two templates. The pilot's own criteria were set before it ran. One was missed: a point carried through the field took the label the carried image has there at 95.6% of points, under the 99% required, and 99.99% of the misses had that label within one voxel. The check was dropped because both readings round to 1 mm grids. Its measurements are stored in no published file.

### Field sampling

Nodes were laid on a 1.5 mm grid over the template's brain bounding box plus 4 mm. A node is valid within 4 mm (Euclidean, k-d tree) of a brain voxel. The inverse warp was evaluated at the nodes, converted from scanner coordinates to surface RAS (right, anterior, superior), and stored at each valid node as a displacement in units of 0.01 mm. Grid error was measured on 20,000 brain points (random voxels jittered by ±0.5 voxel, seed 0) against the full warp. A 2 mm grid reproduced SPM12's full field with a 95th-percentile (p95) error of 0.1008 mm, above the 0.1 mm limit, a measurement that `config/coordinate-spaces.yaml` records.

### Unstated template

MNI152NLin6Asym and MNI152Lin were registered and scored the same way. The same numbers read in each were compared with the MNI152NLin2009cAsym reading at that template's cortex and deep grey (offset median, p95, max). At 2,000 points sampled from that cortex (seed 0), the two readings were also compared by the overlap of the Schaefer-400 parcel shares of their 5 mm spheres. The parcels are this brain's own, given to each ribbon voxel from the nearest pial or white-surface vertex. The registration report records the same comparison against the SPM12 reading, to which no limit is applied. An unstated "MNI" reads as MNI152NLin2009cAsym.

SPM12, a published space, was compared with MNI152NLin2009cAsym in the same way on both brains (`published_offsets`). The two readings pass through the published fields, or on the MNI template through its own scale, at the cortex and deep grey of the template's FreeSurfer reconstruction. On the MNI template the distances are in the template's own millimetres.

### Placement

A point $\mathbf{p}$ in template millimetres is mapped to node units through the diagonal node affine. It is refused when its cell lies off the grid or any of its eight nodes is `outside`; otherwise

$$\mathbf{p}' = \mathbf{p} + 0.01\,\text{mm}\sum_{n=1}^{8} w_n\,\mathbf{d}_n,$$

with trilinear weights $w_n$ and stored displacements $\mathbf{d}_n$, in the same corner order as the build's `map_points`. The landing is marked by the [lesion](lesion-report.md) sphere at $r = 5$ mm and measured against the same label volumes. Each region's share is of the sphere's volume, and the remainder is reported as "In none of these regions". Network shares gather Schaefer parcels into Yeo 7 networks.

### On the MNI template

The template publishes one affine in place of a field (`coordinate_spaces.native_space`): a point $\mathbf{p}$ in MNI152NLin2009cAsym millimetres lands at $0.9\,\mathbf{p} + (-0.45,\ +15.75,\ -16.65)$ mm in the template's surface RAS (`placeNative`). A landing outside aseg's brain widened by 4 mm, the box from (−71, −87, −91) to (70, 89, 66) mm, is refused. A point in SPM12's space goes through a field registered onto the template as onto CDMD ([MNI template](mni-template.md#its-own-coordinate-space)). The sphere and its shares are then measured on the template's own label volumes. The sphere keeps its 5 mm radius at the drawn size, which is 5.6 mm in the template's own millimetres.

Every position shown on the template is read back through the same affine, $(\mathbf{q} - \mathbf{t})/0.9$ (`readoutOf`), so a coordinate typed in MNI152NLin2009cAsym lands at the numbers typed. The scene, its geometry and its links stay in surface RAS.

### On a subject folder

A FreeSurfer 8.2 subject folder opened as [Your scan](your-scan.md#mni152nlin2009casym-on-a-subject-folder) publishes MNI152NLin2009cAsym in the same format, built in the browser from the SynthMorph warp `recon-all` left in the folder. Its nodes are kept where they land within 4 mm of the voxels the folder's `aparc+aseg.mgz` labels, so a point is refused beyond the folder's brain rather than the template's. A point is placed as above. The scan's own space, scanner millimetres, comes first, and a folder offers neither SPM12 nor an unstated MNI. **Overlay** reads a map in it through the field inverted ([overlays](overlays.md#field-inversion)).

### Julich-Brain probabilities

Julich-Brain 3.1 publishes 207 probability maps for each hemisphere, 200 areas and 7 gap maps, on TemplateFlow's MNI152NLin2009cAsym 1 mm grid. A map's value at a voxel expresses in how many of its post-mortem brains the area covered that voxel after registration to the template. The data descriptor says each brain's map was smoothed (Gaussian, 3 mm full width at half maximum) and normalised before the maps were superimposed, so the value is not an exact share of brains. The published table (`julich-probabilities.json`) records 10 brains for each area and 25 for each gap map. A gap map marks cortex Julich-Brain has not yet assigned to an area.

The script stores every value of at least 1/255, rounded to 1/255. For each voxel of the crop, x fastest, the field holds the number of values stored there (`uint8`). Every stored value's map index (`uint16`, little-endian) follows, then the value (`uint8`), voxel by voxel and in map order. A coordinate reads the voxel nearest to it, each voxel index rounded half up. The areas with a probability of at least 0.1 are listed. A coordinate in MNI152NLin2009cAsym, or an unstated MNI read as it, is read. A coordinate in SPM12's space is not.

## Display

**Coordinate**, under **Add** in the stage dock, takes three numbers and a **Template**. The numbers are read in any common print form: "−42, 22, 6", "(−42 22 6)", "[−42;22;6]" or tab-separated, with true minus signs accepted. The templates offered are MNI152NLin2009cAsym, SPM12 (TPM) and **MNI, template not stated**. Talairach is not accepted. The MNI template offers the same three. Only SPM12 downloads a field there, and the report states that the landing is a location on an average brain. On a subject folder with its SynthMorph warp, **Space** offers the scan's own space, chosen first, and MNI152NLin2009cAsym, and the report says the landing comes from the folder's own registration, which Planum reads and does not run. Julich-Brain's probabilities are not listed on a scan.

A field is downloaded once, on first use, and verified by its compressed and decoded SHA-256 checksums. On placement the cut crosshair moves to the landing. The active cut is moved through it or, with none, a coronal cut opens there, and the camera faces the cut (Fig. 1b). Most landings lie in sulci, the insula, the medial wall or beneath the cortex, which the outside of the brain does not show.

The report opens with the entry, the landing in surface RAS (in MNI152NLin2009cAsym millimetres on the MNI template) and the tissue at the landing. The sphere's shares follow, a row per atlas whose closed line names the region with the largest share: each cortical atlas (Fig. 1c) and selected aseg structures (deep grey, brainstem and cerebellar cortex). **Also within 5 mm**, at the end of the report, gives the same rows for the Yeo 7 networks and arterial territories. A peak placed from an overlay's cluster table is headed **Peak in** and the map's title. After **Count *n* bundles** is pressed, the report adds the streamlines with a point within 5 mm of the landing, counted in the bundles on the sides the sphere reaches. A deep-grey structure is named only when the landing lies in it. For an unstated template the report names the template the coordinate was read as and lists each alternative's measured cortical offset (median and 95th percentile). No function, deficit or clinical finding is attached. **Download CSV** exports the entry, the placement and every share as comma-separated values (CSV).

Under **At the coordinate itself**, after the sphere's sections, **Julich-Brain probabilities** lists each area at least 10% probable at the entered coordinate. The most probable comes first, with its side. A gap map's row reads "not yet mapped". The values are the same on CDMD and the MNI template. The table and field are downloaded with the first coordinate that needs them and verified by their checksums. A coordinate in SPM12's space shows a note in place of the list. **Download CSV** adds each listed probability and the maps' version, dataset, licence and floor.

Placing a coordinate replaces a lesion, which can be restored until the sphere changes. A shared link stores `coord=<x>,<y>,<z>` as entered (each value within ±512) and `space=<id>`. The landing is recomputed on restore, and the link's own cut and camera are kept ([sharing and snapshots](sharing-and-snapshots.md)).

### A table of published peaks

**Add → Coordinate → Table of peaks** accepts up to 100 peaks from a study that reports **MNI152NLin2009cAsym** coordinates. Confirm that space before looking up a table. Use the single-coordinate tool for an unspecified MNI template or SPM12. Planum samples the existing [Julich-Brain 3.1 maps](https://doi.org/10.25493/KNSN-XB4) directly at the nearest voxel. The table is identical on both anatomies. It does not use a registration field or assign a single anatomical label to a peak.

Paste one x, y, z triplet per line, in millimetres. The optional header `id,x,y,z` allows a short identifier in the first column. Use the same separator for the header and every labelled row. Tabs and semicolons also allow decimal commas. Blank lines retain their place in line numbering. Planum names malformed lines and waits for correction before sampling. A DOI or PMID is an optional attribution supplied by the reader and is not looked up.

Each line shows all maps meeting the same display threshold as the single-point report. **Multiple maps** includes overlaps with gap maps. These are separate readings and cannot be summed as a partition. **Shared voxel** identifies every row sampling the same voxel as another, including distinct input points that round to it. **No listed map** distinguishes a point outside the template grid, a voxel outside the stored crop and a voxel with no map at the threshold. None of these is a measured probability of zero.

**Open peak** sends the original triplet to the single-coordinate tool, which applies its usual placement limits and opens a section through the landing. Reopen the table to return to the results. They stay in memory only until the page reloads. **Download all (CSV)** keeps every input line regardless of the active filter, one record per listed map or one blank estimate with a reason. It includes the sampled voxel centre in millimetres, the stored numerator and denominator, the map sources and the CC BY-NC-SA 4.0 reuse conditions.

## Validation

| Test | Criterion | MNI152NLin2009cAsym | SPM12 (TPM) |
| :--- | :--- | ---: | ---: |
| Lateralised tissue on its own side | ≥ 98% | 99.8% | 99.8% |
| Deep grey and lateral ventricle Dice, range / median | each ≥ 0.70 / median ≥ 0.80 | 0.877–0.924 / 0.888 | 0.804–0.902 / 0.868 |
| Cerebral cortex Dice | ≥ 0.65 | 0.74 | 0.72 |
| Round trip (the two warps' agreement), median / p95 | ≤ 0.5 / ≤ 1 mm | 0.06 / 0.23 mm | 0.05 / 0.18 mm |
| Published grid against full warp, p95 | ≤ 0.1 mm | 0.057 mm | 0.004 mm |

SPM12's 1.5 mm nodes coincide with the TPM voxel lattice, so its grid error is rounding only.

| Test | Criterion | MNI152NLin6Asym | MNI152Lin | SPM12 (TPM) | SPM12 on the MNI template |
| :--- | :--- | ---: | ---: | ---: | ---: |
| Cortex offset from 2009cAsym reading, median / p95 | ≤ 2 / ≤ 5 mm | 1.56 / 3.20 mm | 1.70 / 3.19 mm | 2.32 / 4.21 mm | 2.53 / 4.54 mm |
| 5 mm sphere Schaefer-parcel overlap, median | ≥ 0.8 | 0.90 | 0.89 | 0.87 | 0.89 |
| Hemisphere agreement, cortex Dice | as above | 99.8%, 0.74 | 99.8%, 0.71 | 99.8%, 0.72 | 99.9%, 0.75 |

The values of both tables are those of `data/cdmd/coordinate-registration.json`, and of `data/mni152/coordinate-registration.json` in the last column. `coordinate_spaces` in each `manifest.json` repeats them. SPM12's offset is above the 2 mm limit for an unstated template, so it is a separate space, and the limits do not apply to it. `coordinate_spaces.validate` (run by `brain_model.validate`) re-applies the limits to the committed report and decodes each published field to the committed NIfTI.

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `published-data.test.ts` | Viewer mapping equals `map_points` on 44 points per space | agrees within $10^{-6}$ mm |
| `published-data.test.ts` | Points off the grid or beyond the dilated brain are refused | passes |
| `tests/test_coordinate_spaces.py` | Malformed definitions, failed checks and unsafe fields are refused | passes |
| `tests/test_coordinate_spaces.py`, template; `spaces.test.ts`, template | The MNI template is placed by its scale alone | passes |
| `readout.test.ts` | On the MNI template a typed position comes back as typed on every plane, and a landing reads as the coordinate entered; on a person the surface RAS values are unchanged | passes |
| `parse.test.ts`, `field.test.ts`, `spaces.test.ts`, `report.test.ts` | Parsing, refusal, checksums and shares | passes |

The points of `published-data.test.ts` include (0, 0, 0), (−42, 22, 6), (38, −22, 56) and (−24, −4, −20). The viewer refuses 3 points off each grid and 2 beyond the dilated brain.

`tests/test_coordinate_spaces.py` covers the build side. A misparsed or repeated space is refused. A mirrored template fails the checks, and so does a drifting round trip. An empty structure is refused, a distant alternative is not covered by an unstated "MNI", and an `int16` overflow is refused. The grid keeps its margin past the image edge.

For the MNI template, the same file and `spaces.test.ts` check five things. The template's space has 0.9 on its diagonal and no field. MNI (0, 0, 0) lands in an aseg structure within 5 mm of the midline. Every aseg voxel lies inside the bounds. A scale other than the template's own is refused. A coordinate is placed by the scale alone, downloading nothing.

The remaining viewer tests check that the print forms are parsed and anything but three numbers is refused, that one `outside` component refuses a point, that checksums are verified before and after inflation, and that the shares are shares of the sphere.

The Julich-Brain probabilities passed a gate fixed on 2026-12-03, before any map was read. The sample is 2,000 Neurosynth v7 peaks from studies in MNI space (seed 0), read as MNI152NLin2009cAsym. A peak is confident when its top probability is at least 0.5 and its top area is not a gap map. The side and maximum-probability results are recorded in `validation.json` (`julich_probabilities`) and recomputed at each validation. The gate's other results (landmarks, peaks, payload) were written to `data/cache/julich-pm/gate-2026-12-03`, which is outside the repository; they are reported here from that run and are stored in no published file.

| Test | Criterion | Result |
| :--- | :--- | :--- |
| Source | Licence as shipped; 207 areas, two maps each; each map on the template grid; values in [0, 1] | passes |
| Side | Each map's probability-weighted centroid lies on its own side, for ≥ 95% of 414 maps | 100% |
| Maximum-probability map | The argmax over one side's 207 maps equals the published map at ≥ 85% of its labelled voxels | 90.1% left, 90.6% right |
| Landmarks on the template | Median distance from a map's core to its expected Destrieux or aseg label ≤ 3 mm, for ≥ 20 of 22 | 20 of 22 |
| Cortical peaks | A confident cortical peak's top area has voxels among the sphere's Julich-Brain shares, for ≥ 90% | 94.8% template (213 peaks), 94.3% CDMD (228) |
| Largest share | The same peaks' top area is the sphere's largest Julich-Brain share (reported only) | 66% template, 66% CDMD |
| Deep peaks | A confident subcortical peak's sphere reaches a parent aseg structure, for ≥ 90% | 100% template (48 peaks), 100% CDMD (49) |

A map's core is its voxels at 90% of its maximum or more. Area 4a fails the landmark test: its core lies a median 8.5 mm (left) and 5.7 mm (right) from the precentral gyrus and central sulcus. The gate's payload check kept each voxel's four largest values and failed: 5.5 MB, and a dropped value of 0.1 or more at 0.44% of voxels. The published field keeps every value instead.

`scripts/fetch_julich_probabilities.py` repeats the source, side and maximum-probability checks and stops below either bar. `brain_model.validate` decodes the published field against its table and records the same checks. It also checks that the table's cortical areas are this brain's Julich-Brain parcels by name: 264 maps match. The two piriform areas, PirT and PirTB, have no surface parcel. The surface atlas spells right MFG5 "(MFG,IFG)".

| Test | Criterion | Result |
| :--- | :--- | :--- |
| `julich-probabilities.test.ts` | The viewer reads the published field's values at 11 points written from the source maps, among them a half-voxel point, a grid corner beyond the crop and a point off the grid | agree exactly |
| `tests/test_julich_probabilities.py` | Lossless round trip; half-up voxel rule; side and maximum-probability checks fail on a misplaced map or mislabelled map; altered bytes and unlisted areas refused; surface names | passes |

## Limitations

An unstated "MNI" is read as MNI152NLin2009cAsym. Read in SPM12's space, the same numbers land a median of 2.32 mm away at the cortex of CDMD (95th percentile 4.21 mm). Read as MNI152NLin6Asym or MNI152Lin, they land 1.56 or 1.70 mm away (3.20 and 3.19 mm). SPM12's offsets were measured at the cortex of the template's FreeSurfer reconstruction, the other two at its SynthSeg cortex.

MNI152NLin6Asym's field is not published. When it was made, TemplateFlow stated no licence for this template. Since version 2.0 (December 2026) it states FSL's, which allows non-commercial use only.

A single Schaefer parcel from an MNI-space lookup agreed with this brain's projection at 47% of points in template cortex. The point landed outside this brain's cortical ribbon at 27%; where it landed in a parcel, 65% agreed. Over all the points that missed, the landing lay a median of 1.6 mm (90th percentile 5.4 mm) from the nearest voxel of the parcel named. The median was 2.3 mm (6.1 mm) where it landed in another parcel and 1.2 mm (4.2 mm) outside the ribbon. These figures were measured on CDMD on 2026-12-21, at every 1 mm voxel of the template's Schaefer parcellation. `config/coordinate-spaces.yaml` records them; no published file or test repeats them.

The landing is a template location carried onto one brain. It is not where this person's peak would be and not what this brain does there. The registrations were measured on CDMD and, for SPM12, on the MNI template. A subject folder's is FreeSurfer's own, checked on three folders ([Your scan](your-scan.md#mni152nlin2009casym-from-the-folders-warp)).

On the MNI template the landing of a coordinate in its own space is exact, but it lies on an average brain. The template's smoothed folds are nobody's. SPM12's space reaches it through a registration, and coordinates in any other template are not placed on it.

NextBrain fine nuclei were not checked against the carried reading; aseg-level structures were. A separate benchmark carries the template's own NextBrain structures through the MNI152NLin2009cAsym field ([registration landing](registration-landing.md)). The SPM12 field has no such measurement.

Coordinates beyond the template's brain dilated by 4 mm are refused, not extrapolated. SPM12's maps end at z −72 mm with the medulla still in them. Down to −76 mm there, a coordinate takes the displacement at −72 mm, carried straight down: 750 of the field's 655,600 nodes inside the margin, under the medulla (counted on 2026-12-25 and stored in no file).

The licences differ by space. MNI152NLin2009cAsym is under the MNI template licence. SPM12 is under GPL-2.0 or later, and its maps derive from IXI (CC BY-SA 3.0) ([licences](../reference/references.md#mni-template-licence-and-gpl-20-published-coordinates)).

Julich-Brain's probabilities belong to MNI152NLin2009cAsym, not to this brain. The sphere's Julich-Brain shares count the atlas's surface map on this brain, made from the same brains another way. For a third of confident cortical peaks, the most probable area is not the sphere's largest share.

Gap maps overlap mapped areas. At (−24, −4, −20) the Frontal-to-Temporal-II gap map reads 0.99 and amygdala LB 0.63, and Julich-Brain's maximum-probability map labels the voxel LB. Over all voxels where a gap map is most probable and a mapped area has any probability, that map labels the gap at 92% (left) and 90% (right) of them, by the gate's count.

## Code availability

Code
: [`scripts/register_coordinate_spaces.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/register_coordinate_spaces.py), [`brain_model/layers/coordinate_spaces.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/coordinate_spaces.py); [`web/src/lib/core/coordinates/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/coordinates), [`web/src/lib/controller/coordinates.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/controller/coordinates.ts), [`web/src/features/lesion/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/lesion) (`CoordinatePopover.svelte`, `CoordinateReport.svelte`)

Julich-Brain probabilities
: [`scripts/fetch_julich_probabilities.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/fetch_julich_probabilities.py), [`brain_model/layers/julich_probabilities.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/brain_model/layers/julich_probabilities.py), [`web/src/lib/core/coordinates/julich-probabilities.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/coordinates/julich-probabilities.ts), [`web/src/features/lesion/JulichProbabilities.svelte`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/features/lesion/JulichProbabilities.svelte)

Configuration
: [`config/coordinate-spaces.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/coordinate-spaces.yaml): `radius_mm`, `grid_spacing_mm`, `mask_margin_mm`, `acceptance`; [`config/julich-probabilities.yaml`](https://github.com/JoshuaDuq/planumatlas/blob/main/config/julich-probabilities.yaml): pinned folders, `display_floor`, `checks`, `not_on_surface`

Tests
: `tests/test_coordinate_spaces.py`, `tests/test_julich_probabilities.py`; `coordinate_spaces.validate` and `julich_probabilities.validate`, run by `brain_model/validate.py`; `web/src/lib/core/coordinates/*.test.ts`

```bash
# Registers four templates; needs FreeSurfer 8.2 and a licence (--freesurfer, --threads)
uv run python scripts/register_coordinate_spaces.py --anatomy cdmd --record
uv run python -m brain_model.build --anatomy cdmd
uv run python -m brain_model.validate --anatomy cdmd
uv run pytest tests/test_coordinate_spaces.py
# Downloads the Julich-Brain maps (about 40 MB) into data/cache/julich-brain
uv run python scripts/fetch_julich_probabilities.py --record
uv run python -m brain_model.build --anatomy cdmd --only julich_probabilities
uv run pytest tests/test_julich_probabilities.py
npm test --prefix web -- coordinates
```

