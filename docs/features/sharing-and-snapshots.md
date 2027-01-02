---
search_title: Share, embed and save a view of the 3D brain
---

# Sharing and snapshots

A view in Planum can be shared as a link, embedded in a course page or saved as an annotated image (Fig. 1). The address of the page records the displayed anatomy, colours, section and camera, and opening it restores the same view. A link contains settings only. It does not contain a user's own scan or map files. An embedded view shows the 3D model without the panels and loads about 8 to 20 MB once the visitor starts it. A saved image is the visible stage redrawn at two or three times its size on screen, with a caption, orientation letters and a scale bar. The model is drawn in perspective, and the scale bar is therefore exact at one depth only.

```{figure} figures/sharing-and-snapshots-1-light.webp
:alt: A saved PNG of a coronal section of a brain coloured by region on a black ground, with a three-line caption at the top left, orientation letters at the four edges and a 20 mm scale bar at the bottom right.
:name: fig-sharing-and-snapshots-1

**An image saved with Save image (PNG).** [A coronal cut at y = −20 mm](https://planumatlas.com/#anatomy=cdmd&lang=en&atlas=destrieux&detail=learning&cut=coronal&pos=-20&view=anterior), saved with **Save at 2×** from a stage of 1,200 × 820 pixels as a file of 2,400 × 1,640 pixels, reproduced unaltered. The caption gives the subject (`sub_013` of the MGH Connectome Diffusion Microstructure Dataset, CDMD), then the atlas, colouring and level of internal anatomy, then the plane and its position. The section is seen from the front (the right hemisphere on the image's left). The scale bar, 20 mm, is exact at the depth of the camera's target.
```

## Method

### Links

The state of the view is written after the `#` of the address as `parameter=value` pairs joined by `&`. A setting at its default value is omitted, except the subject, atlas, internal anatomy and language, which are always written. **Share this view** › **Copy link to this view** copies the address.

A link restores the displayed anatomy and colours, the section, the camera, the open function, deficit, circuit or map, a simulated lesion, a published coordinate, the open [brainstem section](donor-tissue.md) and maps from [NeuroVault](overlays.md#from-neurovault). It omits:

- a [user's scan](your-scan.md) and [maps](overlays.md) opened from a file;
- the measurements of a lesion, which are computed again when the link is opened;
- the layers and serial sections displayed in [Linked MRI](linked-mri.md);
- the cortical surface chosen in **Display**;
- functional connectivity and disorder effects painted on the brain;
- the minimum length of tracts and the open tract profile;
- the other [donor sections](donor-tissue.md);
- the undo history.

Table 1 lists the parameters for writing a link by hand. Region identifiers have the form `learning:left:putamen` and are listed with the other published identifiers in `public/models/<anatomy>/manifest.json`. The simplest way to find one is to select the item in the viewer and read the address.

**Table 1 | Link parameters.** Switches are `1` or `0`. Distances are in mm and positions in surface RAS (right, anterior, superior) coordinates, on the MNI template as well.

| Parameter | Setting | Values |
| :--- | :--- | :--- |
| `anatomy` | Subject | `cdmd` (default), `mni152` |
| `atlas` | Cortical atlas | `destrieux` (default), `desikan`, `hcp-mmp`, `julich`, `schaefer` |
| `borders` | Borders of a second atlas on the cortex | An atlas other than the one displayed |
| `detail` | Internal anatomy | `learning` (teaching set, default), `aseg`, `nextbrain` |
| `colors` | **Colour** | `atlas` (default), `tissue`, `mri`, `lobe`, `lobe-regions`, `network`, `network-17`, `cab-np`, `territory`, `striatal`, `cerebellar`, `thickness`, `sulc` |
| `region`, `isolate`, `hidden` | Selected region, region shown alone, hidden regions | Identifier; for `hidden`, one or more separated by commas |
| `focus`, `keepcortex` | **Focus** on the selected region; cortex stays opaque under **Focus** | Switches; `focus` needs `region`, `keepcortex` needs `focus` |
| `system` | Group of internal structures shown alone | English name of the group, such as `Brainstem` or `Spinal+cord` |
| `hemi` | Hemisphere | `both` (default), `left`, `right` |
| `cortex`, `internal`, `cord` | Cortex, internal anatomy, spinal cord | Switches |
| `opacity` | Opacity of the cortex | 0–1 |
| `explode`, `names` | [Exploded view](dissection-and-display.md#exploded-view), [names on the brain](dissection-and-display.md#names-on-the-brain) | Switches |
| `mark` | [Highlights](dissection-and-display.md#highlights) | `region:colour` pairs separated by commas, up to 12; `blue`, `raspberry`, `green`, `amber`, `violet`, `pink` |
| `cut` | Section | `sagittal`, `coronal`, `axial`, `oblique` |
| `pos` | Position of the section along its normal | −512 to 512 |
| `tilt`, `az`, `rev` | Tilt and azimuth of an oblique section; reversed side | 0–90° (default 30); −180 to 180° (default 30); switch |
| `view` | View direction | `oblique` (default), `left`, `right`, `anterior`, `posterior`, `superior`, `inferior` |
| `cam` | Camera | Position and target, `x,y,z,x,y,z`, optionally followed by an up vector |
| `mri` | Display window of the T1-weighted scan | `level,width`; level 0–255, width 1–256 |
| `tab` | Panel | `anatomy`, `functions`, `deficits`, `circuits`, `diffusion` (**Tracts**) |
| `function`, `deficit` | Function or deficit | Identifier, with the matching `tab` |
| `zmin` | **Display threshold** of the function | Above 3 and up to 100, in steps of 0.5 |
| `circuit`, `step`, `route` | Circuit, landmark, whole route | Identifier, identifier, switch; with `tab=circuits`. A number in `step` is the landmark's place in the tour, from 1 |
| `map`, `dot` | Map of the **Circuits** tab; dot of the visual field map | `visual-field`, `body-map`, `language-network`; `x,y,radius` in degrees from fixation |
| `tracts`, `keeptracts` | Displayed bundles; display on other tabs | Identifiers separated by commas; switch. `tracts` needs `tab=diffusion` or `keeptracts=1` |
| `lesion` | [Simulated lesion](lesion-report.md) | `x,y,z,radius`; radius 3–30 |
| `lesionmode`, `lesiontract` | Colouring of the lesion; one tract that it reaches | `lesion` (default), `functions`, `deficits`; identifier |
| `coord`, `space` | [Published coordinate](published-coordinates.md) and its template | `x,y,z` in the template's mm; `mni152nlin2009casym`, `spm12`, `unstated`. Both are needed |
| `cases` | [Stroke cases](stroke-cases.md) | One or two case numbers separated by a comma, such as `M2295,M2294`; needs `region` |
| `brainstem` | [Brainstem section](donor-tissue.md) open in the region sheet, and the structure marked on it | `level` or `level:structure`, such as `open-medulla:hypoglossal`; needs `region` |
| `neurovault` | [NeuroVault maps](overlays.md#from-neurovault) | One or two of `image:threshold:max:space:colours:opacity:voxels`; trailing parts can be omitted, such as `3155:10`. Without a threshold and a maximum, the map takes [NeuroVault's display range](overlays.md#neurovault-range) |
| `lang` | Language | `en`, `fr`; ignored if the visitor has already chosen one |
| `embed` | Embedded view | Switch |

A section with no `view` or `cam` is seen face on. Some parameters exclude one another: `map` cannot be combined with `circuit`, nor `coord` with `lesion`. When a value cannot be read, or an identifier is not published for the subject, the viewer lists the setting in a notice and applies the rest of the link. If one identifier in a list of highlights, hidden regions or tracts is not published, the whole list is dropped and the notice names up to five of the identifiers that were not found, and counts the rest. A misspelt parameter name is ignored without a notice.

When a file that the link needs cannot be downloaded, the notice names the part that did not load and offers **Retry**, which applies the link again.

### Embedded views

**Share this view** › **Copy embed code** gives the HTML for a course page. The same code can be written by hand by adding `embed=1` to a link:

```html
<iframe src="https://planumatlas.com/#anatomy=cdmd&amp;atlas=destrieux&amp;cut=coronal&amp;pos=-20&amp;embed=1"
  title="Coronal section in Planum" width="800" height="600" loading="lazy"
  allow="fullscreen" style="border: 0; max-width: 100%"></iframe>
```

The frame shows the 3D model and one line of text with the subject, the displayed item, the statement "Not clinical anatomy" and **Open in Planum**, which opens the same view in the full viewer. For each displayed NeuroVault map, it also gives the image number as a link to its record, and "template not stated" when neither the record nor the link gives the MNI template of the map. Visitors can rotate and zoom the model, identify regions and cut the brain with **Section**, on the sagittal, coronal or axial plane. They can also move, reverse or close a section that the link opened. **Open in Planum** keeps the section. The frame has no panels and no other tools. The profile of a function, deficit or circuit and the report of a lesion are therefore not shown.

When part of the link cannot be used or downloaded, the line shows the notice in place of the subject and the displayed item. The link to a NeuroVault record stays. After a failed download, **Open in Planum** opens the link as it was given to the frame, which requests the file again.

The anatomy is downloaded only after the visitor chooses **Load the 3D brain**. Until then the frame shows a still picture: the anatomy in grey, seen from the left, when the link names a NeuroVault map, and Planum's preview picture for any other view. The control states an approximate download size. We measured it with the Destrieux atlas and the teaching set, as compressed files (1 MB = $2^{20}$ bytes):

| Anatomy | Without a map | With a NeuroVault map |
| --- | --- | --- |
| MGH CDMD | 13.1 MB | 16.2 MB |
| MNI template | 14.3 MB | 16.7 MB |

The map's own file comes from NeuroVault and is not counted. The first section opened in a frame downloads a further 14 MB. Other views load about 8 MB (Desikan-Killiany with FreeSurfer's aseg) to 19 MB (Schaefer with NextBrain), and up to 20 MB on the MNI template. The frame does not install the offline copy of the viewer that the full page keeps. The [privacy page](../reference/privacy.md) lists what a frame sends before and after this choice.

(linking-from-neurovault)=
### Linking from NeuroVault

A link opens a public [NeuroVault](https://neurovault.org/) image from its number:

```text
https://planumatlas.com/#anatomy=mni152&view=left&neurovault=3142
```

`anatomy=mni152` displays the map on the MNI template. Without it, the map is displayed on the MGH CDMD subject through a [registration of the template](overlays.md#field-inversion). The value of `neurovault` is a list of parts separated by colons, in this order. Only the image is required, and a part left empty takes its default, as in `3142:3.1::spm12`. Links written in this form will keep working in later versions of Planum.

| Part | Meaning | Values | When omitted |
| --- | --- | --- | --- |
| `image` | Number of the image in its NeuroVault address | Whole number of up to nine digits | Required |
| `threshold` | Threshold $\tau$; the map is displayed where $\lvert v\rvert > \tau$ | 0 or more | [NeuroVault's display range](overlays.md#neurovault-range) if `max` is omitted too, 0.5 for a mask. With `max` alone, the map stays hidden until the visitor gives a threshold |
| `max` | Magnitude at the end of the colour scale | Above `threshold` | Largest magnitude in the map, rounded up to three significant digits |
| `space` | MNI template in which the map is read | `mni152nlin2009casym`, `spm12`, `unstated` | Template given by the record or the file name |
| `colours` | Colour scale | `red-yellow`, `green-magenta` | `red-yellow`, then `green-magenta` for a second map |
| `opacity` | Opacity of the map | Above 0 and up to 1 | 1 |
| `voxels` | Minimum cluster size, in voxels | Whole number, 0 or more | 0 |

Two images can be given, separated by a comma, with the second drawn over the first. If a part cannot be read, no map is opened and a notice says so.

NeuroVault's display range depends only on the largest value of the map. Its lower limit is not a significance threshold and can lie below 1.96 in a *z* map. A series, or a map with no positive value, has no such range and stays hidden until the visitor gives a threshold. A page that knows the threshold of a map should give it in the link.

These images are not displayed, and a notice gives the reason:

- images recorded as *P* maps, parcellations or atlases;
- images recorded as not in MNI space, or in a template other than generic MNI and MNI152NLin2009cAsym;
- images without a NIfTI volume, or in a [format that **Overlay** does not read](overlays.md#data);
- images that are private or do not exist. NeuroVault's reply does not let a browser tell these from a lost connection, so the notice names all three.

To embed the map, add `embed=1` and write each `&` as `&amp;`:

```html
<iframe src="https://planumatlas.com/#anatomy=mni152&amp;view=left&amp;neurovault=3142&amp;embed=1"
  title="NeuroVault image 3142 in Planum" width="800" height="600" loading="lazy"
  allow="fullscreen" style="border: 0; max-width: 100%"></iframe>
```

[Embedded views](#embedded-views) describes the frame. The visitor's browser requests the record and the file from NeuroVault, and neither passes through Planum.

### Saved images

**Save image (PNG)** draws the visible stage again at 2 or 3 image pixels per screen pixel. Side panels are not included. The caption, orientation letters, labels, colour keys and scale bar are drawn over the rendered image, which is not resampled.

The caption describes the view. It names the atlas only while its cortex is drawn, and the level of internal anatomy only while its structures are. With the cortex hidden, a colouring of the cortex alone reads **Tissue**, the colour of the structures that remain. The line of the view or section adds **Exploded view**, in which the distances between pieces are not anatomical, the number of hidden parts, and the spinal cord, which is the PAM50 template and not the subject's own. Besides the lines in Fig. 1, the caption lists an open circuit and its landmarks, displayed tracts, a published coordinate with its template, the centre and radius of a simulated lesion, the selected region, and the title and scale of a user's map. Highlights are marked as the user's own and not data.

### Scale bar

The scale bar applies at the depth of the camera's target, the point around which the view rotates. For a vertical field of view $\theta$, a distance $d$ from the camera to its target and a stage height of $h$ pixels, one pixel at that depth spans

$$s = \frac{2\,d\,\tan(\theta/2)}{h}\ \text{mm}.$$

The length of the bar is the longest in the series 0.1, 0.2, 0.5, 1, 2, 5, … 1,000 mm that spans 60–150 pixels on screen.

## Display

**Provenance** › **References for this view** lists the works behind the displayed brain, atlas, colouring, internal anatomy, tracts and maps, and behind the open function, deficit, circuit or disorder. A published coordinate and an overlay are cited by the template in which they are read, and a coordinate also by Julich-Brain while the report lists its probabilities. For an overlay from NeuroVault, the study behind the image is not listed. The list can be copied as text or downloaded for a reference manager (`.bib`, `.ris`). It also cites Planum with its DOI, version, commit and the date of access. The sources given within the sheet of a region are not included.

## Limitations

A link refers to one published build. If a later build renames or removes a region, atlas or map, that part of the link is no longer applied.

The camera is recorded to 0.1 mm and the position of a section to 0.01 mm. A position entered as a whole millimetre of MNI space can therefore reopen up to 0.011 mm away.

The scale bar is not exact at other depths. Anatomy closer to the camera than its target is drawn larger than the bar indicates, and more distant anatomy smaller. When the camera faces a section, its target is the centre of the brain, and the section itself usually lies nearer or farther. For measurements in a plane, the images saved from [Linked MRI](linked-mri.md#display) have a uniform scale of two pixels per millimetre of the displayed brain.

Saved images carry no statement that they are not clinical anatomy. Very large images can exceed the limits of a device, in which case none is saved and a smaller size has to be chosen.

## Code availability

Code
: Links: [`web/src/lib/core/state/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/lib/core/state) (`url-state.ts`, `link-check.ts`), [`web/src/lib/controller/links.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/controller/links.ts)
: Embedded views: [`web/src/lib/core/embed.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/core/embed.ts), [`web/src/features/embed/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/embed)
: Images and scale bar: [`web/src/features/snapshot/`](https://github.com/JoshuaDuq/planumatlas/tree/main/web/src/features/snapshot), [`web/src/lib/engine/render/scale-bar.ts`](https://github.com/JoshuaDuq/planumatlas/blob/main/web/src/lib/engine/render/scale-bar.ts)

Tests
: `web/src/lib/core/state/*.test.ts`, `web/src/lib/controller/links.test.ts`, `web/src/lib/core/embed.test.ts`, `web/src/app/embed.svelte.test.ts`, `web/src/features/snapshot/*.test.ts`, `web/src/lib/engine/render/scale-bar.test.ts`
