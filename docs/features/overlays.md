---
search_title: View a NIfTI statistical map on a 3D brain
---

# Overlays

A user's own statistical map or mask can be displayed on the subject's cortex, deep structures and cut faces. The map, in a Montreal Neurological Institute (MNI) template and stored as one NIfTI-1 volume or a series, is resampled to `sub_013` of the MGH Connectome Diffusion Microstructure Dataset (CDMD) through the registration used for [published coordinates](published-coordinates.md), which we inverted numerically. Points mapped through the inverse and then the forward field returned with an error of at most 0.1 mm at the 95th percentile. Clusters and peaks are found on the map's own grid and equalled those of nilearn 0.12.1 in 12 test tables. The file is read in the browser and never uploaded. An overlay shows where a template-space map falls on one person's folds and contains no measurement of that person.

```{figure} figures/overlays-1-light.webp
:alt: Three panels. a, a grey brain seen from the left with a red-to-yellow patch on the inferior frontal gyrus, a small red patch on the posterior temporal cortex and a blue patch on the parietal cortex, above a key of the two colour ramps. b, a coronal cut seen from the front with a large red-to-yellow region on the left frontal cut face. c, the Overlay tool with the file summary, threshold 3.1, colours up to 6.9, and three clusters with their peaks and volumes.
:name: fig-overlays-1

**A synthetic *z* map in MNI152NLin2009cAsym, resampled to the subject.** **a**, [The brain from the left](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&view=left), pial surface. Each vertex shows the mean of 10 samples between its pial and white positions. **b**, [Coronal cut at y = 23.4 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=23.4&view=anterior), surface RAS, seen from the front (left hemisphere on the image's right). The cut face includes the white matter, which the cortical samples do not cover. **c**, The **Overlay** tool, with a threshold of 3.1, a colour scale ending at 6.9 and the cluster table in template millimetres. The peaks are *z* = 6.897, 6.46 and −5.47, and the volumes 7,728, 6,912 and 6,240 mm³. Red–yellow codes *z* from 3.1 to 6.9 and blue–cyan from −3.1 to −6.9. The map has $97 \times 115 \times 97$ voxels of 2 mm and contains Gaussian blobs ($\sigma$ = 10 mm) of *z* = +7 at (−42, 22, 6), +6 at (−48, −60, −8) and −6 at (−38, −68, 42) mm, over smoothed Gaussian noise ($\sigma$ = 4 mm, s.d. 0.5). The links open each view without the map. All panels show CDMD `sub_013`. Scale bars are valid at the depth of the camera's target.
```

## Data

**Table 1 | Inputs.**

| Input | Requirements or source |
| :--- | :--- |
| A user's map (`.nii`, `.nii.gz`) | NIfTI-1 with an sform or a qform, stored as 8-, 16- or 32-bit integers, int64, float32 or float64. At most $32 \times 2^{20}$ voxels a volume and $64 \times 2^{20}$ values in all, about 60 volumes at 2 mm |
| A public [NeuroVault](https://neurovault.org/) image | Its record and file, downloaded when it is opened (CC0 1.0; [Gorgolewski et al. 2015](../reference/references.md#reference-datasets-and-tools)) |
| Template registration | The fields of MNI152NLin2009cAsym and SPM12's tissue probability maps ([published coordinates](published-coordinates.md#data)) |
| Subject surfaces | Pial and white surfaces, and the parcels of five [cortical atlases](cortical-atlases.md) |

## Method

### Reading the file

The affine is the sform when its code is set and the qform otherwise, as in nibabel. Coordinates in metres or micrometres are converted to millimetres, and unspecified units are read as millimetres. The stored scaling is applied and non-finite values become missing. An int64 file is refused if it holds an integer that a float64 cannot represent exactly. When the header's code names scanner or Talairach space, **Overlay** reports this but still reads the map in the chosen template, because some software writes these codes for maps in template space. On a user's scan, the notice appears when the header names Talairach or MNI152 space, or the file name a group template.

A BIDS file name can give the space in its `space` entity. A map named `space-MNI152NLin2009cAsym` is read in that template unless the user has chosen another. For any other space, such as `T1w`, `MNI152NLin6Asym` or `IXI549Space` (the space of SPM12's tissue probability maps), the template stays as chosen, and **Overlay** reports the space in the name when the map is read in a different one.

Zero marks a voxel without a value ([Sampling](#sampling)), but a map stored as integers with an intercept may hold no exact zero. nibabel writes such a file when a floating-point map is saved with the header of an integer image, and the empty background then reads as one small constant. For integer types with a non-zero intercept, a value of magnitude below half a stored step, $\lvert v\rvert < \lvert\text{slope}\rvert / 2$, is therefore read as zero, because the file cannot distinguish the two. nibabel and nilearn keep the small value. Other files are read exactly as nibabel reads them.

Other formats are refused, with the format named for CIFTI, GIFTI, FreeSurfer (MGH, MGZ) and NIfTI-2 files. Maps stored on a surface cannot be opened, because **Overlay** reads volumes.

A map of *P* values is refused, because a threshold would display its weakest values. It is recognized by the NIfTI-1 intent code for *P* values (22) or by `stat-p` in a BIDS file name. Maps of 1 − *P* or −log *P* are read, because their largest values are the strongest. fslmaths keeps the intent code of its input, so a map with code 22 is read when its name marks it as 1 − *P* (`corrp` or `1minusP`).

(from-neurovault)=
### NeuroVault maps

**Open from NeuroVault** takes an image number or address. NeuroVault's record sets the title, the template and, for a T, Z or F map, the statistic. An image is refused when its record gives another template, marks it as not in MNI space, or describes it as a parcellation, an atlas or a *P* map. An image recorded as generic MNI is read in MNI152NLin2009cAsym when its file name gives that space, and otherwise opens as **MNI, template not stated**. If the name gives another space, a notice reports it together with the template in which the map is read. NeuroVault's estimate of whether a map is thresholded is not used. When a file cannot be downloaded, the message states whether NeuroVault answered the request. [Linking from NeuroVault](sharing-and-snapshots.md#linking-from-neurovault) describes the links that open an image.

### Field inversion

The published field $F$ maps template millimetres to the subject's surface RAS (right, anterior, superior) coordinates, and resampling needs the reverse. For each node $\mathbf{q}$ of a 1.5 mm grid in surface RAS, we solve $F(\mathbf{p}) = \mathbf{q}$ by Newton's method, starting from an affine fit of $F$, to within 0.001 mm. A node that has not converged after 20 iterations is solved again from its starting point, with each step halved until the residual falls. A node whose solution would lie beyond the field, which extends 4 mm outside the template's brain, has no value. If any other node stays unsolved, the map is refused. Template positions between nodes are interpolated trilinearly.

On the [MNI template](mni-template.md#its-own-coordinate-space) a map in MNI152NLin2009cAsym needs no registration, and an SPM12 map is read through the template's own SPM12 field. On a user's scan a map is read in the scan's own space, or in MNI152NLin2009cAsym if a FreeSurfer 8.2 subject folder contains that registration ([your scan](your-scan.md#maps-and-coordinates-on-a-scan)).

### Sampling

The map is read by trilinear interpolation over the voxels that have a value. Zero and missing voxels have none, because zero usually marks a voxel outside a mask or below a threshold. With trilinear weights $w_i$ and the sums taken over the voxels with a value, a point has the value

$$v = \frac{\sum w_i v_i}{\sum w_i} \quad \text{where} \quad \sum w_i \ge \tfrac{1}{2},$$

and no value elsewhere. The edge of a masked or thresholded map therefore lies halfway between voxel centres, and its values are not diluted by the zeros outside. Where every voxel has a value, this equals nilearn's interpolation. At an edge the two differ, because nilearn reads zeros as values and gives no value beside a missing voxel.

Each cortical vertex takes the mean of 10 samples evenly spaced from its pial to its white position, as in nilearn's `vol_to_surf` with an inner mesh. Samples without a value are excluded from the mean.

Cut faces, deep structures and [Linked MRI](linked-mri.md) show the map resampled to a 1 mm grid in surface RAS and interpolated again by the same rule.

### Colour scale

A value $v$ is displayed when $\lvert v\rvert > \tau$, where the threshold $\tau$ is chosen by the user. A statistical map has no default threshold and is not displayed until one is given, except when a link opens a NeuroVault image without one ([below](#neurovault-range)). A map that contains only 0 and 1 is treated as a mask and displayed at $\tau = 0.5$.

Colour runs linearly from $\tau$ to a maximum $m$, above which it is constant: red to yellow for positive values and blue to cyan for negative ones. The default $m$ is the largest $\lvert v\rvert$, rounded up to three significant digits. Below full opacity, colours are mixed with the tissue in linear light, which gives lighter colours than the mixing of sRGB values in matplotlib.

(neurovault-range)=
A link that names a NeuroVault image without a threshold or a maximum displays it over the range on which NeuroVault's viewer opens it, from 25% to 75% of the largest positive value $v_{\max}$ of the map. Both limits are rounded to whole numbers unless both are below 1, and they apply to negative values with the opposite sign. The key, the caption of a saved image and **Overlay** state that this is NeuroVault's display range and not a significance threshold. The statement is removed when the user changes either limit, and until then a copied link contains no limits. A map with no positive value stays hidden until a threshold is given.

This range follows from a single voxel, takes no account of the statistic or its degrees of freedom, and gives no information on significance. Among the T and Z maps we sampled, one from each of 58 collections, the lower limit was below 1.96 in 27. When $v_{\max}$ lies between 1.33 and 2 the lower limit rounds to 0, and every non-zero value is displayed.

The statistic (*z*, *t*, *F* or *r*) is taken from the header's intent code or, if that is unset, from SPM's description or the output file names of FSL and SPM.

### Clusters

Clusters are found on the file's grid, without resampling, by the algorithm of nilearn 0.12.1's two-sided `get_clusters_table`:

1. Voxels with $\lvert v\rvert > \tau$ are joined across shared faces, positive and negative values separately.
2. Peaks are the local maxima of $\lvert v\rvert$ within a cluster over 26 neighbours. A plateau counts once.
3. Each cluster lists its highest peak and at most three further peaks, in descending order, each more than 8 mm from the one listed before it.
4. The volume is the number of voxels multiplied by the voxel volume, truncated to whole mm³. The voxel volume comes from the affine that places the file and not from the header's `pixdim`.

A minimum cluster size $k$, in the file's voxels, removes clusters of fewer than $k$ voxels from the table and from the display, like nilearn's `cluster_threshold`. The table is descriptive and gives no *P* values.

### Series

The volumes of a series lie along the file's fourth dimension, or along the fifth in an AFNI file of several sub-bricks. A fifth dimension with an intent code is refused, because the NIfTI-1 standard reserves it for vectors, matrices and the parameters of a statistic. The volumes of a series share one threshold and one colour scale, set from the range of all volumes. Clusters are listed for the volume displayed. Volume times come from the header's offset and spacing when it gives a unit of time. Sub-bricks have no times. During playback, the frames between two volumes are linear interpolations.

### Two maps

Two maps can be displayed together, each with its own template, threshold and scale, but only one may be a series. The map added second uses a green (positive) and magenta (negative) scale. Where both maps exceed their thresholds, the upper one covers the lower or, below full opacity, mixes with it into a colour that is in neither key.

### Comparison with a function

When a [function](functions.md) and one map are displayed together, the map's values above $\tau$ are shown in one colour outside the function's areas and in another inside them. Negative values are omitted. The function's profile gives the share of the map's cortical area that lies in the function's areas, and the share of the function's cortical area that the map covers. Areas are measured on the mid-thickness surface and exclude the medial wall and deep structures.

### Region table

**Download region table** summarises the map over every parcel of the displayed cortical atlas and every displayed deep structure. **Map over time** plots the same means for a selected region of a series. A region's points are the whole-millimetre surface RAS positions inside its mesh, or for a parcel inside the solid between its pial and white surfaces. Each point is read as described under [Sampling](#sampling), before the threshold is applied.

A single volume gives the mean, standard deviation (divided by *n*) and median of the points with a value, and a series gives the mean at each volume. A true zero inside a mask is excluded like any other zero. Coverage is the share of a region's points that have a value, in a series for the volume with the fewest. The mean with zeros included is the mean multiplied by the coverage.

A structure under 100 mm³ has no value for a map that was registered to the anatomy, because the registration is not accurate enough at that size ([registration accuracy](registration-landing.md#the-small-structure-rule)). The table keeps its row and gives the reason in `withheld`. Maps in the anatomy's own space keep all rows.

## Display

**Overlay**, under **Add**, opens a map in MNI152NLin2009cAsym, in SPM12 (TPM), or as **MNI, template not stated**, which is read as MNI152NLin2009cAsym. The cortex can be drawn on the pial, mid-thickness or white surface with the same values. While a map is displayed, the brain is grey, and the only hues are the map's. When a link names a NeuroVault map that cannot be drawn, the brain is shown in tissue colours. Cut faces match the key exactly, whereas curved surfaces are shaded.

Choosing a peak places it as a [published coordinate](published-coordinates.md) and reports the regions around it. The cluster table is saved as CSV with coordinates in template millimetres, the threshold, the minimum cluster size and, for a series, the number of the volume. On a user's scan, a map in the scan's own space has scanner coordinates, and both tables give the name of the scan's file. The key gives the limits of the scale to four significant digits, or to more when they are close together. The rounding does not change which values are displayed. When no value on the cerebral cortex shown exceeds $\tau$, the key says so and gives the largest $\lvert v\rvert$ there. The map can still have such values in the cerebellum, in deep structures, in white matter or on a hidden part of the cortex. Cortex that faces away from the viewer, such as the medial surface in a lateral view, counts as shown. A saved image includes the key, and its caption gives the threshold and the scale unrounded. The file's name is the map's title until the user gives another. A new title replaces the file name in the key, in saved images and in both tables, whose `file` column is then empty. A NeuroVault image keeps its number there under any title. A [link](sharing-and-snapshots.md) restores NeuroVault maps with their template, threshold, colour scale, opacity and minimum cluster size, but not a changed title, statistic or cortical surface. It never contains a user's own file.

## Validation

**Table 2 | Comparison with reference software and with the forward field.**

| Quantity | Reference | Result |
| :--- | :--- | :--- |
| Cortical samples, 40 vertices of an oblique volume | nilearn 0.12.1 `vol_to_surf` | Equal within $10^{-4}$ |
| 12 cluster tables from 5 maps | nilearn 0.12.1 `get_clusters_table` | Equal; peak positions within $10^{-9}$ mm |
| Region tables, 392 rows on CDMD and 180 on FreeSurfer's `bert` | nibabel 5.5.0 and NumPy 2.5.5, at the same points | All counts equal; values within $10^{-5}$ of the map's range |
| Mean T1 signal of 32 aseg structures of `bert` | FreeSurfer `mri_segstats`, which counts labelled voxels | Means within 0.0005; point counts equal in 30 |
| 20,000 random points, inverse then forward field | Starting position | 95th percentile ≤ 0.1 mm; maximum < 1 mm |

The cluster tests included missing voxels, plateaus, ties, clusters that touch only at an edge or corner, and oblique and anisotropic grids. Eleven NIfTI files written by nibabel 5.5.0, covering all stored types, both byte orders and both transforms, were read as nibabel reads them, except for the zero voxels of the one integer map with an empty background and an intercept, which were read as zero.

A map that covers the whole template gave a value to at least 99.85% of the cortical vertices of each hemisphere, through either field. Gaussian blobs ($\sigma$ = 4 mm) centred on three MNI152NLin2009cAsym coordinates peaked within 0.9 mm of the positions at which **Coordinate** places them, the precision that a 1 mm grid allows.

## Limitations

No NIfTI header states which MNI template a map is in, and only MNI152NLin2009cAsym and SPM12 maps are placed correctly on a published anatomy. A map in FSL's MNI152 (MNI152NLin6Asym) is read as MNI152NLin2009cAsym, which displaces it by a median of 1.56 mm at the cortex (95th percentile, 3.20 mm). For an SPM12 map read as MNI152NLin2009cAsym the median is 2.32 mm (4.21 mm; [published coordinates](published-coordinates.md#unstated-template)). Maps in Talairach space or in a participant's own space are misplaced, and **Overlay** can report this only when the header or a BIDS file name states the space. The template and statistic of a NeuroVault image are those its uploader gave.

The position of a map is also limited by the registration, whose accuracy we measured for large structures ([published coordinates](published-coordinates.md#validation)) and fine ones ([registration accuracy](registration-landing.md)). The 100 mm³ rule was derived on CDMD. We apply it to registered maps on the MNI template and on subject folders, where we have not measured the accuracy of fine structures.

Masks and thresholded maps appear larger on the cortex than they are. A vertex takes the mean of only those samples that have a value, and one sample inside the map is enough to colour it. For spheres of 5 and 8 mm radius at 60 random points of the left cortex, in 2 mm voxels, the coloured area was about 1.2 times the area of mid-thickness cortex inside the sphere. The share of the cortex that a map covers and the shares of a function include this excess.

Because values are interpolated, a label atlas with more than two values is blended between labels, and the surface of a deep structure shows a mixture of the structure and its surroundings. In a coarse map, the mean of a small region includes voxels of its neighbours. A region's value is the mean of the map's statistic and is not itself a statistic of the region. For a thresholded map, it is the mean of the values that passed.

A preprocessed functional run usually exceeds the size limit, and its signal, in scanner units, needs a model before it can be read as activation. The interpolated frames of a series are not data. Between two single-trial maps in one test, the midpoint showed only 6–8% as many coloured pixels as either end, because uncorrelated values cancel.

The two colour scales cannot be told apart reliably with red–green colour blindness. Under simulated protan and deutan vision, green meets red–yellow and magenta meets blue–cyan, and none of the 13 candidate scales we measured avoided this. Under simulated tritan vision, green comes close to blue–cyan.

The shares of the comparison with a function describe overlap on one brain and are not a statistical test. They depend on the threshold, on the registration and on the function's areas, which are whole atlas areas.

## Code availability

Code
: [`web/src/lib/core/user-map/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/user-map) (reading, inversion, sampling, clusters and tables), [`web/src/lib/engine/user-map/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/engine/user-map) (display and region points)

Tests
: `web/src/lib/core/user-map/*.test.ts`, `web/src/lib/engine/user-map/*.test.ts`. The scripts in `web/src/lib/core/user-map/fixtures/` write the reference values with nibabel and nilearn.

```bash
cd web && npx vitest run --project unit src/lib/core/user-map src/lib/engine/user-map
uv run --no-project --with nilearn==0.12.1 python -I web/src/lib/core/user-map/fixtures/make-clusters.py
```

[`scripts/figure_plots.py`](https://github.com/JoshuaDuq/planumatlas/blob/main/scripts/figure_plots.py) writes the map of Fig. 1.
