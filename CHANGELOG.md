# Changelog

Notable changes to Planum, as a reader of [planumatlas.com](https://planumatlas.com/) would notice them.
The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The live site is
deployed from `main`, so it can run ahead of the latest numbered release.

## [Unreleased]

### Added

- The brainstem sections in **Donor tissue** outline 27 more nuclei and tracts, such as the medial
  longitudinal fasciculus, the pontine nuclei and the decussation of the superior cerebellar peduncles.
- Click an outline on a brainstem section to mark the structure and show its name.
- The Anatomy search finds the brainstem sections by level, such as "open medulla".
- **Practice**, in the **Anatomy** tab, asks where structures lie and what they are called, on deep structures,
  cortical gyri or your highlights. Structures missed in a round can be practised again.
- Definitions of cortical and deep regions link functions they name, such as working memory or
  face recognition, to their maps in the Functions tab. A function is linked where its map reaches
  the region, on the side shown.
- **Overlay** opens NIfTI files stored as 64-bit integers.
- Embedded views have the **Section** tool, which cuts the brain on the sagittal, coronal or axial plane.
  **Open in Planum** keeps the section.
- A connector draws Planum's structures and tracts inside a conversation with Claude.
- The **Anatomy** search finds structures by more textbook names, such as mammillary body, pineal gland
  and splenium, and arterial territories by the name of the artery.
- The **Anatomy** search finds brainstem nuclei labelled on the donor sections and opens the section with
  the nucleus marked.
- The search in **Circuits** finds circuits by other names, such as Papez circuit, spinothalamic tract
  and indirect pathway.
- **Overlay** opens AFNI files with several sub-bricks as a series.
- **Open your scan…** can suggest the outline of an old stroke, to be checked on the scan, or read it from a
  mask file. The lesion is a structure with its own volume, and the cortical surfaces are fitted to a scan in
  which it is filled. The outline comes from SynthStroke (Chalcroft et al., 2025).
- **Statistics…** and the region sheet do not give the volume of a caudate whose label lies mostly in
  cerebrospinal fluid on a T1 scan, as can happen beside an enlarged ventricle, and say why.
- A link keeps the open brainstem section and the structure marked on it.
- **Linked MRI** says, under **About this data**, that the pallidum and lateral thalamus are nearly the same
  grey as the internal capsule on the individual's scan, and that the MNI template shows their borders better.
- A privacy page lists what the viewer keeps in the browser and which other servers it contacts. The ⋯
  menu links to it.
- A [deficit catalogue](https://planumatlas.com/docs/deficits/index.html) in the documentation, with a page
  for each deficit that has at least two findings. The page gives the brain regions, the findings with their
  limitations, and the studies.
- In a browser without WebGL 2, the home page shows the description of Planum and the links to the methods
  with the message.

### Changed

- The zoom buttons of a brainstem section centre on the marked structure.
- The caption of a coronal donor section states that it is seen from behind.
- The brainstem sections use the French names "Substance noire" and "Olive inférieure, noyau principal", as in
  the rest of the atlas.
- The region table gives the brain, its source, and the source and licence of each label. A table of HCP-MMP
  areas includes the HCP acknowledgement.
- The region table names the network map its largest network comes from, and gives the 17-network name of each
  Schaefer parcel.
- The streamline lengths table names its brain, tract catalogue, source and licence. The file is named after
  the catalogue.
- The file name of a coordinate table includes the template.
- **References for this view** cites the template of a published coordinate or an overlay, and Julich-Brain
  while its probabilities are listed.
- In the lesion report, a lesion on one side lists deficits reported only after injury to both sides last,
  with a note. The report states that white-matter injury is not mapped.
- **Deficits** labels a finding "Bilateral" only when all its patients had injury on both sides. Findings
  from mixed groups read "Left, right or both".
- The definitions of hemiparesis, hemianopia, neglect and eleven other deficits state the affected side.
  Hemiparesis has a finding on weakness opposite a hemispheric or pontine stroke.
- The search in **Deficits** ignores a side when nothing matches, as in "left hemianopia", and finds
  quadrantanopia, gaze deviation and Wernicke's aphasia. The French search accepts classical names such
  as "scissure de Rolando".
- The colours of an open deficit stay when the chosen atlas has its regions, and return with that atlas.
- The tracts of the MNI template download about four times less data, so the **Tracts** tab opens faster
  on it. The streamlines are the same.
- Shortened region definitions and deficit summaries in English and French. Region sheets
  distinguish atlas boundaries from anatomical landmarks. Deficit profiles give examples
  that help distinguish similar symptoms.
- The README and the methods pages are rewritten and shortened, the methods pages by about half. Each
  methods page opens with a summary of its data, main result and limits.
- A cortical landmark of a circuit is shown in its colour on a grey cortex, as deep landmarks were.
- Pure alexia, colour anomia and other deficits of the underside of the cortex open with the internal
  anatomy hidden where the cerebellum and brainstem cover their regions. It is shown again after the
  deficit is closed or another atlas is chosen.
- A deficit opens from another side where this shows all its regions and more than twice as much of the
  least visible one.
- **Back** returns to the previous region after a link in a definition.
- On a phone, an open colour key takes at most half of the stage and scrolls, and a result chosen
  from a search opens at half height, below the brain.
- On a phone held upright, the brain is larger above an open region, function or deficit. A collapsed colour
  key sits beside **Section**, **Display** and **Add**, and the orientation gizmo stays collapsed while the
  sheet is at half height.
- On a phone held upright, the **Back** row replaces the tabs while a region, function or deficit is open.
- On a phone, the heading of a function's list of areas stays visible while the list scrolls.
- Region definitions give the position, main role or effect of damage where one was missing, name the
  species when the evidence comes from animals, and cite stronger sources.
- The search in **Circuits** also finds circuits by the heading they are listed under, such as "pain" or
  "touch".
- The searches in **Circuits** and **Deficits** treat hyphens as spaces in names. **Deficits** also finds
  global, anomic, receptive and expressive aphasia.
- Changing **Internal anatomy** keeps the selected structure when the new level has the same
  segmentation of it. When the level divides the structure, a notice gives the number of parts.
- After a change of **Subject**, a notice names the circuit, map or colour that the new subject lacks and
  the region that was deselected. The camera turns to the regions of an open deficit.
- A NeuroVault image recorded as generic MNI is read in MNI152NLin2009cAsym when its file name gives that
  space. When the name gives another one, a notice reports it.
- The colour key of an overlay gives its limits to four significant digits.
- When no value of an overlay on the visible cortex exceeds the threshold, the colour key says so and gives
  the largest value there.
- An embedded view that names a NeuroVault map opens on a still of its anatomy in grey. The stated download
  size is now that of the anatomy and the map's view.
- In an embedded view, the line under the model links to the NeuroVault record of the displayed map and says
  when its template is not stated.
- Screen readers announce the title and the range of a NeuroVault map that a link opens.
- A link that names a NeuroVault map opens in tissue colours, also when the map cannot be drawn.
- A link that names a NeuroVault map without a threshold draws it over the range of NeuroVault's own
  viewer. The colour key says that this range is not a significance threshold.
- An embedded view no longer downloads the rest of the viewer for offline use.
- CSV tables of published data end with the version and commit of Planum that exported them.
- The **Anatomy** search lists similar names under "Did you mean" when nothing matches, and Enter no longer
  opens the first one. A search without results states which structures are not drawn.
- **Overlay** refuses maps of *P* values opened from a file, identified by the intent code or by `stat-p`
  in the name.
- **Overlay** reads `space-MNI152NLin2009cAsym` from a BIDS file name, and reports any other space the name
  gives.
- The title given to an overlay replaces the file name in saved images and tables, and both tables have a
  `title` column.
- **Overlay** identifies CIFTI, GIFTI and FreeSurfer files and says what to open instead.
- The cluster table of an overlay gives the minimum cluster size and, for a series, the number of the volume,
  which is also in the file name. Both overlay tables give the name of the scan's file on **Your scan**.
- On a scan, **Overlay** reports a map whose header or file name gives a group template, since the map is read
  in the scan's own space.
- The option to keep a scan in the browser states that the MRI is stored.
- The WebGL 2 message mentions graphics acceleration.

### Fixed

- **Restore**, and leaving a circuit or map, draw the stroke cases again over the colours and cortex opacity
  chosen before them.
- On a slow connection, the atlas or internal anatomy chosen last no longer waits for the ones chosen before
  it.
- The caption of a saved image names only the atlas and the internal anatomy drawn. It also states an exploded
  view, hidden parts and the PAM50 spinal cord.
- CSV tables exported on the MNI template state the scale at which the template is drawn, in `drawn_scale` or,
  for a coordinate, `size_note`.
- On Android phones and tablets, the position and angle sliders of a section follow the finger. On slower
  devices, the slider and the cut jumped back and forth, and the brain alternated between sharp and blurred.
- A simulated lesion is removed when the **Subject** changes, with a notice. It was drawn at another place.
- A change of **Subject** names an overlay read from a file that it removes, and keeps the colour that was
  under the overlay.
- A link opened in a tab where disorder effects or connectivity are painted shows the colour it names, on the
  pial surface.
- **Practice** hides tracts kept on other tabs during a round. It is not offered once an overlay, a simulated
  lesion or a stroke case is drawn while a set is being chosen.
- When a script of the page cannot be downloaded, a message with **Reload** replaces the empty page.
- **Reload** and **Retry** keep the brains stored for offline use.
- A sign-in page of a public network is no longer stored in place of a file of the viewer.
- When a subject cannot be opened, the Planum mark in the masthead opens the default one.
- A panel that fails to load after an update is no longer requested repeatedly.
- The squares beside a deficit's findings are empty while its colours are not on the brain.
- In French, the explanation of the dorsal horn in the spinothalamic pathway matches the English, and the
  gyrus rectus is no longer confused with a right gyrus.
- The title of the browser tab is in French when nothing is selected.
- In Firefox on a Mac, opening a section no longer freezes the page, and a cut brain turns smoothly.
- Links from a definition to a deep structure, such as the thalamus, keep the cortex and show the
  structure through it.
- Small nuclei chosen by name in **By system**, such as the globus pallidus, are shown through the
  structures around them.
- Parts and tables that hide the cortex to show a region say so and offer to restore the view.
- The definitions of the upper posterior cingulate gyrus, the posterior insula and the occipital pole
  no longer state roles or effects that their sources do not support.
- Embedded views show errors in the line under the model.
- Closing a section in an embedded view shows the whole brain again.
- On a phone, **Section** names the uncut brain **Whole**, as screen readers do.
- On a phone, the colour key of an overlay shows its two scales side by side, and starts collapsed where it
  would leave the brain too little room.
- A link whose file cannot be downloaded names the part that did not load and offers **Retry**. A link
  with unknown regions or tracts lists the identifiers that were not found.
- When NeuroVault does not provide the file of an image, the message says so instead of naming the
  connection.
- Donor tissue and brainstem sections that fail to load show a message with **Retry**.
- Cortical groups such as the insula keep their names when NextBrain is selected.
- Screen readers announce a cleared selection together with "Anatomy loaded.", and keyboard focus returns
  to the masthead after a change of **Subject**.
- **Overlay** reads the empty background of integer maps saved with an intercept as zero. Their region means
  and cortical coverage counted it as data.
- **Linked MRI**, serial sections, landmark sections, donor sections and the network matrix are redrawn
  after the graphics process restarts, and **Save PNG** always includes the MRI.
- When the 3D view does not come back after a graphics reset, a message says to reload the page.
- Cuts work again after a failed download of their worker script.
- Planum opens when the browser's cache storage fails.
- When the browser refuses a WebGL shader, a message says so and offers **Retry**. The brain opened without
  its cortex.
- **Linked MRI** names the region the 3D view draws at the crosshair as soon as it opens. It could give the
  FreeSurfer label instead.
- With the teaching set, names on a cut no longer show **Hippocampus** twice, and a click on tissue the set
  does not draw no longer causes an error.
- On a scan with an outlined lesion, the **Lesion** tool counts the outlined lesion as its own tissue, not as
  a deep structure, and says how much of the sphere it fills. It gives no share for a caudate whose label
  lies mostly in cerebrospinal fluid.
- The caption of a saved image names the white or mid-thickness surface whenever the cortex is drawn on it,
  not only under an overlay.
- Screen readers announce the clusters that a new **Overlay** threshold or minimum size leaves.
- In Safari, Escape goes back to the list after a click in a region's sheet. It cleared the selection.
- Names on the brain no longer overlap when the browser increases text spacing.
- Deep white matter, such as the internal capsule and corona radiata, is named **Cerebral white matter**
  under the pointer on a cut. A click on it moves the crosshair of an open **Linked MRI**.
- On a scan with an outlined lesion, a region sheet mentions the lesion only where it touches the region.
  The sheet and the colour key say that no thickness is given within 10 mm of it.
- The colour key leaves the brain more room in a short, wide window, as on a phone held sideways or a
  laptop at 300% zoom.
- A section opened over the **Visual field map** shows both hemispheres in their anatomical position, with the
  correct side letters. Closing it restores the view of the map.
- The lesion report gives the whole volume of a simulated lesion near the surface of the brain. A sphere of
  30 mm radius over the left temporal lobe read 75 cm³ instead of 113 cm³. The tissue around a coordinate at
  the surface is corrected in the same way.
- The lesion report counts tracts of the other side that pass the midline into the lesion, such as the right
  corticospinal tract in the brainstem.
- **Statistics…** on a T1 scan warns when the top or bottom of the brain may lie outside the 256 mm that are
  segmented, and when a background left at 0 in a standardised scan may be read as tissue.
- A scan on which CerebNet fails for part of the cerebellum opens without lobules and says so. That part was
  left unlabelled without a message.
- On a scan with an outlined lesion, the note under **Brain volumes** no longer mentions TopoFit's surfaces.
- The colour key, **Provenance** and the description of the view no longer list tracts or a simulated lesion while
  the exploded view or the **Visual field map** hides them.
- Closing a section in which a region was isolated shows the whole brain. The view was empty. Hiding the cortex
  also ends the isolation of a cortical region.
- A link copied in **Tracts**, or with the tracts kept on other tabs, keeps the cortex opacity from before the
  tracts. The cortex stayed transparent after leaving **Tracts**.
- **Coordinate** refuses two values separated by a semicolon, such as `−42,5 ; 22`. It read the decimal comma
  as a third axis.
- A file opened in **Overlay** after a NeuroVault image is replaced or removed is no longer read in the
  template of that image.
- The README of a scan archive lists the lesion mask file and the TractSeg folder among the names it holds.
- A link to a landmark of a circuit names the landmark instead of its number, so it opens the same one when
  the tour changes. Links with a number still open.
- Dragging a section while an atlas loads fills every cut structure. Those of the new atlas stayed open until
  the section moved again.
- A section plane chosen while an atlas loads is kept when the hemisphere or another display setting changes
  in the meantime.
- Dragging the brain while the camera moves to a region no longer keeps the zoom limits of the previous view.
- **Research data** stays closed on the next region after the reader closes it. An open section inside it,
  such as **Receptor densities**, opened it again.
- A section closed before it has loaded no longer shows a message when its download fails.
- A table or comparison window left open when a link opens another view no longer opens by itself on the next
  visit.
- The line under an embedded view keeps updating when both overlays show the same NeuroVault image. It links
  the image once.
- **Cell density by layer** and the comparison of donor sections offer **Reload** when a new version of the
  site has replaced their file. **Retry** could not work.
- The message for a `.nii.gz` or `.mgz` file that cannot be decompressed says what to do with one compressed
  in several parts, as by bgzip. It called such a file truncated or damaged.
- With a scan open, changing the subject while tracts load no longer puts the address of the previous subject
  back.
- The manifest of each brain, linked from **Sources**, lists the current SHA-256 checksums of the donor and
  brainstem section files.

## [0.2.0] - 2026-12-26

Archived at [doi:10.5281/zenodo.25666790](https://doi.org/10.5281/zenodo.25666790).

### Added

- **Donor tissue** now covers the brainstem. The midbrain, pons and medulla, and the brainstem as a
  whole, show seven Luxol fast blue sections of one NextBrain donor, from the superior colliculus to
  the dorsal column nuclei. Cranial nerve nuclei, relay nuclei and tracts are outlined and numbered;
  pressing a name in the list marks its outline.
- Region sheets open with a short definition, in English and French, with links to the papers it rests
  on. The Destrieux and Desikan-Killiany atlases, the teaching set, the FreeSurfer segmentation, the
  arousal nuclei, the spinal cord and the arterial territories have one for every region. So do 131
  NextBrain structures, among them the nuclei of the thalamus, hypothalamus and amygdala. The note on
  the labels a structure combines is now under **Parts**.
- The definitions of most gyri, and of four deep structures, end with a connection to another region
  and its sources. Pressing the region's name opens it.
- A cortical region chosen by name is shown on the brain: in its colour on an opaque grey cortex, from
  a view that shows it. The present view stays if it shows the region well. For a region of the medial
  face the other hemisphere is hidden until **Focus** ends.
- With a section open, a region chosen by name is shown on it. A section that misses the region moves to
  it, and **Restore previous view** goes back.
- The search in **Anatomy** lists matches of the other atlases under each atlas's name when the shown
  one has none. Three numbers, such as `-42, 22, 6`, offer to place them as a coordinate.
- When no region has the name searched for, the search in **Anatomy** lists the regions whose
  definition contains it, with the sentence. "Wernicke's area" finds the planum temporale, and "premotor
  cortex" the precentral gyrus. A search for a cortex, such as "visual cortex", puts the region of the
  primary area first. Common abbreviations such as STN, LGN, GPi and NAcc find their
  structures.
- The search in **Deficits** finds deficits by the syndromes they define: Weber, Benedikt, Claude,
  Parinaud, Foville, Dejerine, Dejerine–Roussy, Gerstmann, Korsakoff, pure motor stroke and
  dysarthria–clumsy hand. Bálint and Wallenberg syndromes, which each found one deficit, now
  find three and five. "Weber's syndrome" and "Weber syndrome" both match.
- The search in **Tracts** finds tracts by abbreviation and other names: SLF, IFOF, ILF, CST and
  "pyramidal tract", and in French FLS, FFOI, FLI and « voie pyramidale ».
- In French, the searches link the names that sources use for one structure. « Ganglions de la base » and
  « noyaux gris centraux » find the same regions, deficits and circuits. So do « sous-thalamique » and
  « subthalamique », « mamillaire » and « mammillaire », and « noyau dentelé » and « noyau denté ».
- With **Cortical thickness** or **Sulcal depth** drawn, the key has a marked scale and the pointer's
  label gives the value under it.
- Saved images and embedded frames name the circuit, tracts, coordinate or simulated lesion they show.
  An embedded link to tracts draws them.
- The sections of a region's sheet link their sources.
- The Planum mark starts over.
- **Add** › **Overlay** has **Open from NeuroVault**: a public image's number or page address opens its
  map, with its title, statistic and template. The link carries the map, with its threshold, colours and
  opacity, so a published map can be shared on the brain (`#neurovault=3155:10`). Files opened from the
  computer are still not written into links.
- A region's sheet compares where it used to list. **Overlap with** another atlas has **Match whole
  parcels**: the set of that atlas's parcels that best reproduces the region, by Dice.
  **Measurements** has **Compare left and right**, with the selected pair first and the rest of the label
  set under it; the MNI template shows the selected pair alone. **Receptor densities** and
  **Donor tissue** each open two samples side by side, the donor sections at one scale.
- **Case–control differences** has **Explore both hemispheres · all estimates**: every ENIGMA
  estimate for a region, left and right on one axis, those that miss the 5% false-discovery
  threshold included. A study that pooled the hemispheres shows one value.
- Three colour keys on the stage lead to a table. **Arterial territories** finds the regions a
  territory supplies. **Cerebellar functions** lists each functional region by lobule. Yeo 7, Yeo 17
  and CAB-NP have **Compare network maps**, the shared pial area of two maps network by network.
- **Circuits** adds four tools. A tour has **Tour landmarks on MRI**, one T1 section per landmark at
  one scale. The basal ganglia motor loops have **Trace excitation and inhibition**, relay by relay
  along the direct and indirect branches. The visual field map has **Compare dot positions**, the
  cortex a dot activates along a line through fixation. The language network has **Language overlap
  by region**, each cortical region's share that reaches a chosen agreement.
- **Tracts** has **Find tracts by cortical region**: the bundles whose streamlines end in up to three
  chosen regions, drawn on the brain from the list.
- **Deficits** › **Aphasia** links to the **Stroke cases** of the left superior temporal gyrus. In every
  region's **Stroke cases**, a list gives how many of the people with each aphasia type have at least
  half of the region damaged. While a case is drawn, the deficit's colours no longer cover part of the
  lesion.
- **Deficits** has **Compare deficits**: the regions and publications two profiles share and those
  only one cites.
- **Add** › **Coordinate** has **Table of peaks**: up to 100 MNI coordinates pasted from a paper, each
  named by its Julich-Brain probabilities, with a CSV.
- **Display** has **Highlight sets**: build up to twelve highlights by search or a pasted list, choose
  their colours and apply them together. The list downloads as text and pastes back. The search ranks
  regions as the one in **Anatomy** does.
- **Theme** in the ⋯ menu has two more choices. **Grey** puts the panels on light grey, with less glare
  beside the black stage than white. **Black** gives the panels the stage's black, for a dark room.
  The brain and the controls on it look the same in every theme.
- **Open another scan…** adds a TractSeg output folder to the open scan. Planum reads the folder's
  `TOM_trackings` and `bundle_segmentations`, places the bundles on the scan by one rigid fit of the
  bundle masks to the scan's white-matter labels, and draws them in the **Tracts** tab, the linked
  MRI and the ZIP archive. The tab lists only the bundles the folder holds. The folder is not
  uploaded, no tractography runs in the browser, and Planum cannot tell a folder that belongs to
  another scan. A folder that holds more than one TractSeg output is refused.
- **Open another scan…** also adds a NextBrain folder, made by FreeSurfer 8.2's
  `mri_histo_atlas_segment_fireants` from the same T1. **Internal anatomy** then lists **NextBrain**, with
  its nuclei in 3D and most of its labels on cuts. Borders between nuclei come mostly from the atlas,
  so no volume is given, and the regions CSV marks the positions in a `position_basis` column. The
  fornix takes its shape from the folder's SuperSynth labels where they match NextBrain's, and a note
  marks the thin structures drawn in pieces. A folder whose deep structures overlap the scan's too
  little is refused. The ZIP archive leaves NextBrain out.
- **Subject** › **Open your scan…** opens a reader's T1-weighted scan as the subject: a NIfTI volume,
  a FreeSurfer `.mgz` or `.mgh`, or a DICOM series, which dcm2niix, compiled to WebAssembly, converts
  in the browser. Only a single series identified as T1-weighted opens automatically. The dialog
  asks the reader to confirm or select a series in all other cases. Brainchop's MindSnap labels
  68 Desikan-Killiany regions and 32 subcortical structures. Where the browser has WebGPU and a
  FreeSurfer licence is loaded, TopoFit fits the white and pial surfaces, and FreeSurfer 8.2's
  registration tools, compiled to WebAssembly, carry Destrieux, HCP-MMP, Julich-Brain and Schaefer onto
  them from `fsaverage`. Where the browser has WebGPU, CerebNet labels the cerebellar lobules under
  **Internal anatomy** › **CerebNet lobules**. A dialog shows the scan's planes, its labels and its
  surfaces as each step ends, with each step's time, and the scan opens before its registration ends.
  The 3D view refreshes as the lobules and the registration finish, after any open dialog closes.
  A registration that fails leaves the scan on Desikan-Killiany and says which tool, hemisphere or file
  stopped it, and **Try again** under **Atlas** runs it again. The file is not uploaded, and links do
  not carry it. The scan is gone when the page reloads unless **Subject** › **Keep in this browser**
  saves its built anatomy there. The browser asks before a reload or a closed tab loses a scan that is
  not kept. A kept scan that this Planum cannot open, or whose files the browser cleared, is removed
  with a notice that names it. A research method, not for diagnosis.
- **Open your scan…** also opens a finished FreeSurfer subject folder (`recon-all` or FastSurfer) in
  seconds, without WebGPU or a licence, with its own surfaces, labels and thickness: Desikan-Killiany
  and Destrieux from its annotations, HCP-MMP, Julich-Brain and Schaefer through its `sphere.reg`. A
  FastSurfer folder's CerebNet lobules are drawn too. The subjects of a `SUBJECTS_DIR` are measured
  one at a time into one table, and **Download CSV** saves it. Duplicate paths within a subject
  stop the import to prevent mixing files from different reconstructions. A partial CSV includes
  failed and cancelled subjects. The summary shows how many subjects were measured. Open raw
  volumes separately from subject folders.
- **Your scan** checks segmentation codes, intensity values, vertex contrast, the Talairach
  transform and archive metadata before computing measurements. The Subject menu flags quality
  warnings in **Statistics…**. Exported NIfTI segmentations use the label intent code.
- **Statistics…** identifies the reconstruction software, flags mapped DKT annotations and explains
  when missing cortex labels change the hemisphere means. The CSV records that method in
  `source_name`. A subject with a mapped annotation on only one side stops with an error.
- New **Your scan** archives include SHA-256 checksums for the MRI, labels and surfaces. Planum
  names a missing or changed input when reopening the archive. The ZIP download now shows
  progress and reports failures.
- **Subject** › **Statistics…** lists each structure's volume, FreeSurfer's global volumes under their
  `aseg.stats` names, each hemisphere's white and pial areas and mean thickness, and each region's
  areas and mean thickness. A T1's figures are estimates: the sheet gives the global volumes within 5%
  of FreeSurfer's on three test heads, and no CSV. A subject folder's are measured from its own files,
  with its intracranial volume from `talairach.xfm` and each region's `GrayVol` and other `aparc.stats`
  columns as FreeSurfer 8.2 computes them, and **Download CSV** saves them. **Quality measures** lists
  FreeSurfer's grey–white contrast (`pctsurfcon`) and, of a subject folder, `mri_cnr`'s
  contrast-to-noise ratios, `wm-anat-snr`'s white-matter SNR and the Euler number and defects of each
  `?h.orig.nofix`. The sheet flags weak white-to-cortex contrast and possible incomplete coverage.
  Check the sequence and coverage even when no warning appears.
- **Statistics…** › **Download labels and surfaces (ZIP)** saves the scan as a FreeSurfer subject
  folder: `orig.mgz`, the labels, the surfaces, `sphere.reg` once registered, the thickness, the sulcal
  depth, each atlas as an annotation, `cortex.label`, the lobules and a `provenance.json`, with the CSV
  of a subject folder. **Open your scan…** opens the archive again, as the `.zip` or its folder, in
  seconds and without WebGPU or a licence.
- The regions of a scan or a subject folder carry the group data of a published anatomy: CAB-NP
  networks, functional divisions, the term search, receptor fingerprints, stimulation responses,
  functional connectivity, the network matrix and cell densities by layer. A registered scan and a
  subject folder also carry **Colour** › **Yeo 17 networks** and **Sulcal depth**, and **Circuits** › **Maps** ›
  **Language network** and **Body map**. **Colour** › **Morphometry** › **Cortical thickness** colours
  a fitted cortex, and its sulci are shaded by the openness of its own pial surface. On a scan with
  surfaces, **Add** › **Overlay** and **Coordinate** read a map or a coordinate in the scan's own
  space, with no registration. On a FreeSurfer 8.2 subject folder they also take MNI152NLin2009cAsym,
  through the SynthMorph registration `recon-all` left in the folder.
- **Add** › **Overlay** has **Download region table**: a CSV of the map's mean, SD and median in every
  region of the shown atlas and every structure, or a series' mean in each volume with its repetition
  time. Each row gives its points and the share of them the map covers; a region outside the map has
  empty cells, not zeros.
- **Linked MRI** has a **Surface outlines** switch. It draws where the white and pial surfaces cross
  each plane, cut from their triangles, the white surface light and the pial dark, and **Save PNG**
  keeps them. It is on as a scan with fitted surfaces or a subject folder opens, and off on CDMD and
  the MNI template.
- A NextBrain region's **Research data** has a new section, **Donor tissue**: a Luxol fast blue section
  through that structure from one of NextBrain's five donor hemispheres, with the donor's own label
  outlined. The caption says first that the tissue is another person's brain. The plate zooms to 4× and
  moves by drag or arrow keys. 212 of NextBrain's labels have one, on CDMD and the MNI template; the
  others are labels the donors' protocol draws as another region.
- **Circuits** › **Maps** offers a **Language network**: each point of the cortex coloured by the share of
  804 people whose language areas include it, from the LanA atlas, red at 10% to yellow at 90%. The panel
  gives each hemisphere's cortex at 10, 25 and 50% of people and says the map is a group's, not this
  brain's. Opens with `map=language-network`, on CDMD and the MNI template.
- A published coordinate's report lists **Julich-Brain probabilities** at the coordinate itself, after
  the sphere's shares: each cytoarchitectonic area at least 10% probable there, from Julich-Brain 3.1's
  MNI152 probability maps, with its side. Gap maps read "not yet mapped". The values are the same on
  both brains. A coordinate given in SPM12's space has none. **Download CSV** includes them.
- **Colour** has a new option, **Regions by lobe**, for the Destrieux atlas. Each region keeps a colour
  of its own, in muted tones with one hue per lobe, and the teaching set and the arousal nuclei follow
  on the brain and on cut faces. The colours are Planum's, not the atlas's: **Regions** shows the
  published ones and stays the default. Neighbouring regions typically contrast less than in Regions.
  Links take `colors=lobe-regions`.
- **Colour** has a new option, **Yeo 17 networks**, on every cortical atlas of both brains. It colours
  the cortex and the cut faces by Yeo's 17-network solution, read through the same Schaefer parcels as
  the seven. The key names the 17 networks, the pointer names the network of a parcel that lies whole
  in one, the Schaefer atlas lists its parcels under them, and a region's **Functional networks**
  lists its shares of them beside its shares of the seven. The 17 are a second clustering of the same
  data, not the seven subdivided, and the key says so. Links take `colors=network-17`.
- **Circuits** has two new tours: the posterior inferior longitudinal fasciculus's input to left
  occipitotemporal reading cortex, whose second landmark draws the left inferior longitudinal fasciculus,
  and the projection between the primary auditory cortices across the corpus callosum.
- The masthead's GitHub link shows the repository's star count, read from GitHub at most once an hour.
  Its tooltip reads **Star Planum on GitHub**.
- Four more guided circuits draw a tract tracked in CDMD sub_013 at their landmarks: SLF III on the
  supramarginal-to-area 44 tour, the right uncinate fasciculus on the orbitofrontal-to-temporal pole tour,
  the left middle longitudinal fasciculus on the angular gyrus-to-superior temporal sulcus tour, and the
  fourth callosal segment on the tour between supplementary motor areas. On the MNI template the uncinate
  tour draws HCP1065's bundle. The template has no callosal segments, and its SLF III and middle
  longitudinal fasciculus do not join their tours' landmarks, so those tours draw none there.
- **Deficits** has 222 profiles, 597 findings and 1,621 references, up from 149, 271 and 472, among them
  upbeat, downbeat and seesaw nystagmus, tactile anomia, tactile apraxia, agraphesthesia, word-meaning
  deafness, dystypia, representational neglect, crossmodal extinction, optic aphasia, heautoscopy,
  autotopagnosia, symptomatic palatal tremor, ocular bobbing, Foix–Chavany–Marie syndrome, acquired
  central hypoventilation, internuclear ophthalmoplegia, conduction and transcortical aphasia, deep and
  neglect dyslexia, Capgras and Cotard syndromes, and post-stroke apathy, fatigue and psychosis.
- **Feedback** can include device details: the browser, graphics card, WebGL 2 limits and window size.
  They are shown in the form before sending, and sent only when ticked.
- Planum opens without a network after a first visit, with every view whose data was already
  downloaded. Browsers offer to install it as an app.
- A link to planumatlas.com/play/ shared on X plays the opening view in the post.
- **Provenance** has a **References for this view** link under its title that moves focus to those
  references. Their **Copy as text**, **Download .bib** and **Download .ris** buttons sit under the
  heading.
- The term search in **Functions** has 22 more Neurosynth terms, among them "value", "reaching",
  "sequence", "rule", "subsequent memory", "meaning" and "heart rate".
- The Anatomy search finds the tree's groups, such as “frontal lobe”, “spinal cord” and “limbic system”,
  and choosing one opens it in the tree. “Default mode network” finds that network's parcels. The
  **Circuits** maps also answer to “homunculus”, “retinotopy” and “language map”.
- A cortical region links to guided circuits and deficits recorded on another atlas, through the pial
  area the two regions share. **In guided circuits** adds the landmarks a region holds at least 30% of,
  or that hold at least half of the region, and each row gives the share. On HCP-MMP, Julich-Brain and
  Schaefer regions, **Linked deficits** lists the Destrieux regions with mapped deficits that hold at
  least 10% of the region. Desikan-Killiany has no published overlap and keeps its direct links alone.
- A deficit lists its **Guided circuits**, and a circuit's **Clinical context** row names its deficit.
  A function that no lesion study checks links to the deficits that match its name.

### Changed

- **Functions** no longer scores the cerebellar cortex or the brainstem. A map's z is measured against
  its mean over the whole brain. Most of each structure lies below that mean, so its average hid strong
  local peaks, such as the anterior cerebellum's for motor. Sixteen deep structures are scored.
- The **Functions** notes say what a map's z tests: whether studies using the term report activation in
  an area more often than on average over the brain. The z grows with the number of studies as well as
  with the difference.
- The function **Spelling** is now **Orthographic processing**. About two thirds of its abstracts also
  use "reading", and its profile says that the map is mostly that of reading words. Its lesion check is
  the retrieval of learned spellings.
- Lobe groups follow the Desikan-Killiany lobes. The white matter of the precentral gyrus is listed under
  **Frontal white matter** and that of the postcentral gyrus under **Parietal white matter**. In the
  NextBrain list, the entorhinal and parahippocampal cortex move to **Limbic**, and the paracentral
  lobule to a **Central** group.
- In the NextBrain list, the pineal gland is under **Epithalamus** and the septum pellucidum under
  **Ventricles and CSF**. In French, « Ventricules et LCS » is now « Ventricules et LCR », and
  NextBrain's « Rhinencéphale » is « Structures olfactives ».
- The sheet of a teaching-set pallidal segment names the FreeSurfer structure whose case–control
  differences it shows, the whole globus pallidus.
- The arousal nucleus **Pontis oralis** is now **Oral pontine reticular nucleus** (PnO). "Pontine
  reticular formation" no longer finds it, as the nucleus is one part of the formation.
- Destrieux's precentral, postcentral and Heschl's gyri are no longer found by "M1", "S1" and "A1". A
  primary area covers only part of its gyrus.
- On the MNI template, **Selected bundles** in **Tracts** says that lengths are at the drawn size, 0.9 of
  the template's own. The lengths CSV adds `drawn_scale`, 0.9 there and 1 on a person's brain.
- **Brain volumes** names `BrainSegVol` **Brain segmentation, with ventricles and CSF**, and
  `BrainSegVolNotVent` **Brain without ventricles or CSF**. FreeSurfer 8.2 labels the CSF outside the
  ventricles too: 281 cm³ on CDMD.
- Opening a tract in **Tracts** keeps the selected region. It stays outlined on the brain beside the
  tract, and selected in the other tabs.
- The **Overlay** CSVs of peaks and of regions replace the `template` column with `space`, the template
  chosen (`unstated` where it is not stated), and `read_as`, the one the map was read in. The region
  table adds `statistic`.
- **Selected bundles** stays in view during a search in **Tracts**, so every bundle drawn is named.
- The teaching set's **Nucleus accumbens core** is now **Nucleus accumbens**. NextBrain's label also covers
  the sides of the nucleus where the shell lies, and the sheets and the tour through it say so.
- **Segmentation limits** gives the published size of the optic chiasm, ventral pallidum, basal nucleus of
  Meynert and, on the MNI template, red nucleus, which NextBrain's labels cover only in part. On CDMD the
  size of the subthalamic nucleus is compared with a post-mortem measurement.
- The sheets of the callosal segments say that their volume is that of a slab about 5 mm thick.
- **Measurements** says that the CDMD brain is small for its dataset, and how **Mean thickness** was
  measured.
- The note on labels that differ between NextBrain's simplified and published atlases says that the name
  can mark another region.
- Region connections say that the inferior fronto-occipital fasciculus is debated, that the arcuate
  fasciculus is usually larger on the left, and that the occipital branch is only usually assigned to the
  inferior longitudinal fasciculus. The subcallosal gyrus cites the sham-controlled trial of deep brain
  stimulation for depression.
- **Arterial territory** says where anatomical studies differ from the atlas, on the regions concerned
  only: the straight gyrus and medial orbital cortex, the accumbens, the hippocampus, the dentate nucleus,
  the superior cerebellar peduncle and the medulla. A structure too small for shares lists the territories
  near it under "Near".
- **Overlap with lesion findings** in a function's profile gives the map's share of the whole cortex on the
  side of the findings, for comparison with the share of each region.
- The lesion report says that functions with small territories reach high shares more easily. **Stroke
  cases** says that its counts by aphasia type can reflect lesion size.
- The thalamus, pulvinar, amygdaloid and centromedian labels that hold what NextBrain's named nuclei leave
  over say that their volume is not that of the whole structure. **Segmentation limits** also covers the
  subthalamic and red nuclei on CDMD, the ventral tegmental area on the MNI template and area FEF.
- The middle cerebellar peduncle's sheet and the pontine motor tour say that its streamlines run between
  the cerebellar hemispheres and do not show where pontocerebellar fibres start.
- The batch statistics CSV gives each subject's reconstruction software and marks those to review.
- The profiles of **Colour perception**, **Scene processing** and **Mental imagery** say what their
  abstracts concern. A Destrieux or Desikan-Killiany region's closed **Functions** row gives names and
  a count; the shares are in the open list.
- Sheets state the limits of right hOc5 (V5/MT) and right PF on Julich-Brain, and of the fastigial
  nucleus. The fourth ventricle's definition says that its region includes the cerebral aqueduct.
- Region definitions are shorter and more precise. Each has at most 55 words in English, findings in
  animals name the species, and many small studies are replaced by reviews and larger ones. The
  definitions of the hypothalamic paraventricular nucleus, the medial septal nucleus and the
  Desikan-Killiany paracentral region are corrected.
- The **Circuits** list groups its 43 guided circuits under nine headings: vision; touch, pain and taste;
  descending motor pathways; basal ganglia; cerebellum; hippocampal formation; amygdala and mediodorsal
  thalamus; association pathways; and commissural pathways.
- The **Centroid** of a region is followed by "surface RAS", so a copied position names its space. The
  search and **Add** › **Coordinate** refuse such a position instead of reading it as an MNI coordinate.
- An abbreviation of up to three letters matches the start of a word, or any part of a name that has a
  number. "SMA" no longer finds the suprachiasmatic nucleus.
- The note on a region's segmentation is in a closed row of the sheet, **Segmentation limits**, instead
  of above the commands.
- The teaching set lists the claustrum under **Basal ganglia**, as the NextBrain level does.
- NextBrain draws each hippocampal field as one structure on each side: CA1, CA2–CA3, CA4 and the
  dentate gyrus. Many of their layers are thinner than the scan's voxels, and some broke into pieces
  when drawn alone. A cut and **Linked MRI** still show the layers, and a field's sheet lists them. The
  guided circuits through the hippocampus and the hippocampal finding of amnesia mark whole fields. A
  link to a layer opens its field when it has no cut.
- The fornix is drawn from SuperSynth's segmentation of the same scan, on both brains and in the
  NextBrain and teaching sets, because NextBrain's label broke into pieces.
- Other thin NextBrain structures that broke into pieces, such as the tail of the caudate, take the
  surface of the NextBrain atlas fitted to the brain. Volumes, centroids and the outlines in
  **Linked MRI** still come from NextBrain's labels, and a note in the region's sheet says how the
  structure was drawn.
- **Parts** in a region's sheet opens every part a cut can show, those without a surface included.
- On the MNI template, the subthalamic nucleus moves about 1 mm towards its place on the template's
  T2 image. Its three parts change in size, the medial one most.
- A cut and **Linked MRI** open midway between the thalami when no region is selected, and the cut's
  slider travels the anatomy instead of the empty space around it.
- A tract opened by name is drawn without the two tracts the tab opens with. Tracts the reader ticked
  stay.
- **Linked deficits** counts group studies and case reports in separate columns, and lists the deficits
  of overlapping Destrieux regions under each region on the other atlases.
- **Functions**, closed, names the functions whose map covers at least half of the region. A
  coordinate's report leads with the entry and where it lands, and each atlas's row names its largest
  region.
- **Next landmark** past a circuit's last landmark returns to the whole route, as does a **Whole
  route** button over the landmark list.
- A finding opened alone turns the brain to its regions when none of them is in sight.
- Tracts download in about half the data. The TrackVis files stay in the repository under
  `public/diffusion/`; the site no longer serves them.
- A file the reader asks for downloads ahead of those fetched in advance. Opening **Functions** fetches
  the atlas its maps are drawn on.
- Region borders are smooth, sharp lines. A border no longer zig-zags along the surface mesh or fades
  into the neighbouring region's colour, and a hairline separates neighbouring regions drawn in
  different colours. The outline of a selected region follows the same border, without steps on
  high-density screens. On a cut face, borders continue through the cortex from those on the surface.
  Regions on an opened scan keep the earlier borders.
- The brain is lit with more contrast between its crowns and its sulci. Its surface has one soft
  highlight, which no longer shines inside a sulcus. **Tissue** is pinker, with slightly warmer sulci;
  the colours of atlases, networks and maps are unchanged. A scan saved earlier keeps its look.
- **Take the tour** follows the region the reader chooses. They turn the brain and choose a region, then
  see it alone, among the functional networks, on a coronal cut through it, and with the function its
  detail lists first. The top bar has a step of its own, and **Start exploring** leaves the region open.
  The other stops are now four short topics, listed at the end of the tour and under **How to use
  Planum** in the ⋯ menu.
- On a phone held upright the stage offers **Take the tour**, and the tour's cards sit at the foot of the
  screen, clear of the brain and of the lists they describe.
- Every search names the other tabs that find the same words on one line under its field, with their
  counts. They stood after the results.
- A region's sheet says each thing once. The summary under the name is gone, and each closed section
  gives its own answer, such as the first functions and their count. Functions, linked deficits, the
  network and guided circuits come first, and the measurements and research data last.
- **Linked MRI** opens on the scan alone, with the selected region tinted and outlined; the 3D
  view's colours stay one choice away under **Overlay**. The planes are cropped to the scan, so they
  are drawn about 30% larger and every control fits on screen. The crosshair leaves a gap at its
  centre, and the readout leads with the structure's name.
- A deficit's findings are one row each, with the regions and the number of supporting studies.
  Opening a row shows that finding alone on the brain. A region's linked deficits are ordered by
  their number of supporting studies.
- A function's profile names the lesion findings that overlap it and opens each one in **Deficits**.
  The method, the sources and the secondary limits are under **About this data**. The slider is
  named **Display threshold**, and z is given to two decimals.
- A region's sheet sets its sections in two columns, and units stand in the column headings. An
  HCP-MMP area is titled **Area 4**, with its named region beside it. **Cell density by layer
  (BigBrain)** is under **Research data**. A circuit's landmark shows its lesson before the region's
  data, and the notes you open stay open at the next landmark.
- The top bar's data list fits a laptop screen without scrolling and leaves the brain and the colour
  key in view. Each option has one line of description. **Compare borders** replaces the **Borders**
  toggle of each atlas.
- In all five lists the search label is inside the field, and the counts and side keys share one
  edge. A circuit shows its route when the route matches the search. **Simulate a lesion** and
  **Find tracts by cortical region** are under the search field, and **Download table as CSV** is in
  **About this data**.
- Opening a search result focuses the region's title, and **Back** returns to that region's row.
- The brain opens near its final size, on a stage that is black from the first frame. It is fitted
  again when a phone is turned.
- The orientation control shows its turn arrows on hover or keyboard focus. The stage no longer
  counts the visible regions, and the **Display** menu is shorter.
- The lesion report lists functions and deficits strongest first, with bars on a 0–100% scale. The
  coordinate report's notes are shorter.
- **Keyboard shortcuts** has two columns on a wide window and holds the switch for single-key
  shortcuts.
- The brain appears a few tenths of a second sooner on a first visit: its lighting is prepared while
  the cortex downloads. Turning the brain or pointing at it while a region is outlined, choosing a
  region, typing in a search field and switching tabs each do less work.
- The brain is ready sooner on a first visit: the internal anatomy's and the lighting's shaders compile
  while the cortex loads. The first cut is prepared in the background in short steps, without long
  pauses. Turning the brain, opening **Tracts**, placing the first lesion and moving a cut with a lesion
  shown each do less work.
- A first visit downloads about 20% less, and the NextBrain structures about a third less. The surfaces
  are drawn as they were: their normals are computed again from each mesh in the browser, and only the
  difference is downloaded.
- A link or an embedded frame that names tracts downloads them two at a time, and no longer downloads the
  two opening bundles unless it names them. When a bundle of a link or a group fails to download, the
  others are drawn, and the alert names the missing one, which **Try again** downloads.
- An anatomy's cortical atlases share one download of the cortical surface. A first visit downloads about
  17% less, another atlas adds 0.2 to 0.4 MB on the CDMD subject instead of 8 to 12 MB, and the first cut
  needs a third of its former surface download.
- A first visit downloads about 1 MB less before the brain appears. The text and publications of the
  findings in **Deficits** and the F-TRACT responses of a Julich-Brain area download after it, with
  **Retry** if a download fails.
- **Overlap with** another atlas, **Stroke cases**, **NextBrain** and the coordinate report open sooner,
  from smaller downloads. The brain appears slightly sooner on a slow connection.
- After an update of the site, changed models are downloaded once instead of twice.
- The first map, Focus or cut opens with a shorter pause, mostly on phones and tablets. A stroke case
  responds to its press at once, and an overlay is drawn on the cortex sooner.
- In **Your scan**, the page stays responsive while the ZIP is prepared. A batch of FreeSurfer folders is
  measured faster, and a DICOM session of several folders is listed faster.
- Turning the brain in **Focus** or with tracts drawn takes about a quarter less processor time, and
  turning it with a region selected draws less. The picture is unchanged.
- The page carries its full description as plain HTML, with links to the methods page of each layer
  and kind of evidence, for crawlers that run no script. The app removes it on load. Methods page
  titles end with "Planum brain atlas". Each deploy submits to IndexNow the pages changed since the
  last deploy, and every methods page when the methods' configuration or templates change.
- The exploded view parts the deep structures one by one. The caudate and putamen, pallidum, thalamus,
  hippocampus, amygdala and fornix each move apart, where most of each side moved as one block. Each
  structure moves out along its own direction from the centre, as far as it must to stand at least 2 mm
  clear of the structures inside it. The striatum stays whole, and the lateral ventricle stays with it.
- NextBrain shows the substantia nigra as one structure on each side. Its atlas places the pars compacta
  about 2 mm too ventral, on the pars reticulata, against the CIT168 atlas. The nigrostriatal tour and
  the Parkinson’s disease nigral finding mark the whole substantia nigra.
- The teaching set shows the corpus callosum as FreeSurfer’s five segments, from anterior to posterior.
  The tour between primary auditory cortices marks the posterior segment, and the tour between
  supplementary motor areas marks the central segment.
- Every tour, archived tour, profile and finding was re-checked against its sources. 111 references are
  now read from the full text rather than the abstract, and many findings state their cohorts, tasks
  and participant reuse more exactly.
- Three tours link to the deficit with the closest patient evidence at their landmarks: the olivocerebellar
  input to the flocculus to gaze-evoked nystagmus, the basal amygdalar projection to area 25 to impaired
  emotion recognition, and the callosal pathway between supplementary motor areas to supplementary motor
  area syndrome.
- Three more tours link to the deficit their patient evidence supports: the amygdalar input to the
  mediodorsal thalamus and the mediodorsal projection to dorsal prefrontal cortex to amnesia, and the
  opercular branch of the frontal aslant tract to supplementary motor area syndrome. Amnesia's thalamic
  finding now covers recall after thalamic injury, including parvocellular mediodorsal damage and a right
  mediodorsal case, and supplementary motor area syndrome has a finding for injury to the frontal aslant
  tract.
- Several findings colour fewer or narrower regions where the study did not support the whole parcel:
  hippocampal amnesia marks CA1 rather than the whole hippocampus, abulia the caudate
  heads, and nine findings whose results were exploratory, in white matter or unplaced no longer colour
  a region. Coma marks the injured pontine and midbrain levels rather than individual arousal nuclei.
- The **Functions** lesion checks follow the revised findings. Findings now drawn on NextBrain's structures,
  such as CA1 for amnesia and the caudate heads for abulia, are listed without a measured coverage.
- The **Take the tour** invitation on the stage has a **×** that dismisses it for good.
- While a deficit's map is on the brain, the **Deficits** list names it under **On the brain** with
  **Resume**. A region opened from a finding keeps your place in the profile, and the panel's back button
  reads **Back to finding**, or **Back to results** after a search.
- The deficit profile and the stage key share one finding filter, with **All findings** to show every
  finding. The key marks a finding whose regions take another finding's colour as **Shared regions**
  rather than greying it out.
- Searching **Deficits** for everyday wording such as "word finding" or "manque du mot" finds aphasia, and a
  typo offers the corrected search.
- **Feedback** opens on the message field, ahead of the optional name and email.
- **Focus** and **Isolate** in a region's sheet frame the region at once when pressed from the keyboard,
  as **F** and **I** do.
  **More** collapses while a region is isolated, and **Restore** stays in view. After **Restore all**,
  **Undo** stays in the dissection bar and brings the hidden regions back.
- The guided tour docks the Linked MRI beside the stage only where both fit. Resizing the window during
  the tour keeps the current stop. The inner surface, exploded view, lesion and coordinate cards name
  the commands as the menus show them.
- A saved serial MRI sheet draws the crosshair on the selected slice and on its localizer when
  **Crosshair** is on.
- The Tracts direction key names each axis's colour: red, green and blue.
- The section bar's **Linked MRI** button closes the MRI while it is open. The Linked MRI overlay note
  names the colours each overlay uses.
- On a phone the **Section** menu spells out **Sagittal**, **Coronal**, **Axial** and **Oblique**.
- A new search in **Functions**, **Circuits** or **Deficits** starts at the first match. Clearing a search
  there or in **Tracts** returns the list to where it was.
- While a second function or term is chosen for a comparison, the comparison bar names the first. Once
  the pair is complete, Tab skips the other rows. The arrow keys still reach them.
- On a portrait phone, the search button and **/** raise the sheet to full height. The skip link lowers
  the sheet and focuses the brain.
- A finding whose regions take no colour in the view shows a hatched swatch in the stage key and in its
  profile.
- **Functions** › **All functions** colours an area by the function whose studies stand out most
  from all other studies (Neurosynth's association test). An area where none stands out has no
  colour. The anterior ventral insula reads as working memory on both sides; the right one read as
  visual perception.
- On the **MNI template**, cut positions, centroids, **Linked MRI** readouts, coordinates and
  saved-image captions are in MNI152NLin2009cAsym millimetres, and so are new columns of the region
  and language tables. Areas, volumes and radii at the drawn size say so. Links are unchanged.
- The **Overlay** region table names its mean, SD and median as those of the non-zero points, and
  the CSV columns are renamed to match. A structure under 100 mm³ has no value when the map was
  registered, and none in **Map over time**.
- A NextBrain structure's volume is NextBrain's own estimate. Where the drawn solid holds under half
  of it, the sheet gives both. The region table adds `drawn_volume_mm3`.
- **Deficits** gives the number of patients behind each study design, and has a side for injuries on
  one side, left in some patients and right in others: **Either side**. The clinical caveat stands
  under a deficit's title.
- The **Lesion** report counts the findings that have no mapped region. It also says that the
  corticospinal bundle mostly reaches the leg area, so few of its streamlines cross a hand or face
  lesion.
- **Your scan** says whom the T1 method was tested on, and that it labels a lesion as normal tissue
  or leaves it out. **Statistics** for a T1 lists the structures that come out small against
  FreeSurfer, and says not to read asymmetry from them.
- A scan kept in the browser by an earlier version is removed and must be opened again.
- **References for this view** adds the papers of the open circuit tour, the shown disorder and the
  tract methods, and the DOIs of the atlas datasets. Planum's own reference carries its DOI, version
  and access date.
- **Coordinate** lists SPM12's offset for a coordinate given only as "MNI". **Overlay** notes a
  NIfTI header that gives scanner or Talairach coordinates.
- Notes on the ventral tegmental area, the red and subthalamic nuclei and 49 other NextBrain labels
  say where they differ from other atlases. **Arterial territories** says which borders come from
  infarcts, **Functional connectivity** that correlations rise with area size, and **Visual field
  map** how large its template's error is.
- **Desikan-Killiany** and **Julich-Brain** list the precentral gyrus under Frontal and the
  postcentral gyrus under Parietal.
- **Planning**, **Skill learning** and **Mental rotation** say what their studies are about, and the
  notes of every function say that its map is not specific to it.
- Choosing a region from a list responds sooner on a slow computer, and the outline of a hovered or
  chosen region takes less graphics memory.
- **Deficits**: 341 findings are revised against their sources, with new qualifying studies, and 39 of them
  colour different regions. Acquired asterixis, vertical gaze palsy and impaired categorical and metric
  spatial relations now colour both sides, from separate cases or groups. Cortical deafness no longer
  colours the putamina, because its reports implicate the auditory radiations. Olfactory recognition memory
  no longer colours the right orbital gyrus. Reasoning after damage to the multiple-demand network no longer
  colours any region, because its regional tests pooled both hemispheres without correction.
- **Deficits**: 262 publications first read as an abstract are now read in full, which leaves 67. Their
  records and 186 findings give the timing, lesion sides, patient counts and statistical limits that the
  abstracts left out. Ocular tilt after a right pontine infarct no longer colours the pontine nuclei,
  because the infarct was tegmental. After temporal lobe surgery, faster forgetting of words is now
  reported for left resections.

### Removed

- **Paint layer IV across the cortex** and each parcel's layer shares, from BigBrain's automatically
  segmented layers. In the twelve areas whose layers were also drawn by hand in the same brain, the two
  disagree: layer IV takes 8.6% of left area 4a by the network and 1.2% by hand. The region
  sheet keeps the cell densities, counted within the hand-drawn layers, as **Cell density by layer
  (BigBrain)**.
- Four tours move to the archive because one animal tracing series sets their exact route, or the patient
  studies cannot place the stops they show: the anteroventral thalamic projection to the posterior
  cingulate cortex, the dorsal cingulum projection, V3A to ventral V4 and the piriform–orbitofrontal
  olfactory pathway. **Circuits** has 43 tours and 121 landmarks, down from 45 and 124.
- **Case–control differences** no longer lists autism volumes. The ENIGMA Toolbox table does not
  match its paper.
- The function search no longer offers "blind". Two thirds of its studies used the word only for
  trial blinding.

### Fixed

- Choosing a colour that needs another atlas, such as **CAB-NP networks**, leaves the data list open,
  and screen readers hear that it loaded. The list closed as if the download had failed.
- Planum opens offline after a single visit to an updated site. It could fail with "Could not load the
  anatomy".
- **Overlay** clears the map and cluster table if a volume fails to load. **Retry** reopens the
  selected volume with the same settings. Choosing another file resets the minimum cluster size.
- **Overlay** counts a cortical vertex only if at least one volume reaches it on its own. The
  cluster table, overlap measurements and **Linked MRI** now agree at decimal thresholds.
- **Your scan** rejects non-finite NextBrain labels. The fornix uses SuperSynth only when both
  sides meet the size and agreement criteria.
- The body map's threshold reads Cohen's d ≥ 0.53. It said 0.5, but its z floor of 11.02 was computed
  as d·√486, which holds for t, and the group maps are z converted from t.
- The white matter of a selected gyrus is marked on a section in the accent colour, with or without
  **Focus**. It looked the same as the white matter around it.
- A link to a view turned from **Superior** or **Inferior** reopens at the same angle.
- When an atlas, colour or subject fails to download, the list closes and shows the message with **Retry**.
- With **Display** or **Add** open in a small or zoomed window, the brain is drawn larger: the orientation
  letters and scale bar, hidden then, no longer take room.
- The `/` and `?` shortcuts work after pressing a tab or a button.
- A simulated lesion near the midline keeps its side. Arterial territories cross the midline by a voxel or
  two, and the lesion's report counted them: a lesion of one side could read "Both hemispheres", with
  lower shares for the functions. A side that holds under 1% of the lesion's largest region is ignored too.
- Seven profiles of **Deficits** name lesion sites that their colours leave out: sustained attention,
  post-stroke aggression, Capgras syndrome, crossed aphasia, cognitive impairment after stroke, urinary
  incontinence and mirror writing. Where a finding
  names a site that is not drawn, the colour key no longer says that no finding cites the plain regions.
- The vestibular and olivocerebellar tours no longer draw the left inferior cerebellar peduncle's
  streamlines, almost none of which end at the nodulus or the flocculus.
- A simulated lesion's report measures the hippocampal fields and teaching-set structures that findings
  cite. It left out the findings that cite nothing else, and now says which findings it cannot reach.
- A finding on injuries to either side is no longer marked as reached in one hemisphere only.
- The **Donor tissue** section of the inferior cerebellar peduncle had front and back exchanged. It comes
  from another donor now, as two blocks of the first are registered back to front. The section of the
  olfactory tubercle outlined white matter and is withdrawn.
- The sheets of the callosal segments over the fornix, two on the MNI template and one on CDMD, say that
  FreeSurfer's label takes in part of it.
- The key of **Cortical thickness** names FreeSurfer, not TopoFit, for an open FreeSurfer subject folder.
- The sheets of the hippocampus say that the posterior cerebral artery supplies more of it than the
  arterial atlas gives.
- **Medial septal nucleus** says that NextBrain's label covers the septal nuclei as a whole.
- The left **dentate gyrus** of Julich-Brain is treated as the other areas projected over the
  hippocampus. Its sheet, the comparison of atlases and the statistics give no area for these.
- **Case–control differences** in epilepsy mark the 55 regions and volumes that the paper's own
  correction does not keep. Volumes are described as adjusted for head size.
- Eleven findings of **Deficits** state the side of the lesions they rest on.
- A deficit on one side no longer opens from the opposite side, as central tinnitus did on the MNI
  template. A region with less than a tenth of its surface in view is named as out of sight.
- A finding opened alone shows its regions when another internal anatomy draws them, as for Holmes tremor
  after a pontine lesion. A finding with nothing coloured has a hatched swatch in the profile, as in the
  key.
- NextBrain's cortical regions no longer list a cerebellar artery.
- Structures drawn whole have no drawn volume in the exported region table, and a saved image of the MNI
  template says that it is drawn at 0.9 of its size.
- **Labels** › **3D view** in **Linked MRI** says that its colours are those of the labels the cut samples,
  which can differ from the cut faces.
- The template's tracts are no longer described as an average of 1,065 people. The atlas's author gives it
  as an update of one built from 842.
- The spinothalamic tour cites both laminae that project to the ventral posterior inferior nucleus, and
  the motor tour cites tracing from the parvocellular ventral anterior nucleus.
- The search finds the lentiform nucleus, the ventral anterior and ventral lateral nuclei, and A1 on the
  transverse temporal gyrus. Eleven NextBrain regions gain a French name.
- On some Android tablets the cortex was not drawn while the deep structures were. Tablets now compile
  only the colour maps in use into its shader, as phones do.
- **Deficits** colour the teaching set's version of a cited structure, such as the corpus callosum or the
  thalamus, where the key had marked it as not coloured. A profile opens on the internal anatomy that
  draws the most cited structures, and turns to show them when none is cortical. A hatched finding now
  means that the view does not colour it.
- A simulated lesion's report notes that the lesion reaches a bilateral finding in one hemisphere only
  when the finding cites regions in both.
- Areas that HCP-MMP and Julich-Brain project over the hippocampus say so and point to the
  hippocampus. Their sheets no longer list an area, functions, a network or a territory.
- Landmarks in **Circuits** that other anatomy covers in their view now show through it, such as the
  parietal operculum, area PHA2, the nodulus and the lateral occipitotemporal sulcus.
- **Broca's area** names the left side only. The right side reads "Right homologue of Broca's area".
- **About this data** in **Deficits** gives the present count: 1,621 studies, 67 of them read from the
  abstract only.
- The **Donor tissue** section of the arcuate nucleus is withdrawn. Its outline appears to hold the
  pituitary stalk.
- The French text of a withheld receptor deviation says "écarté", not "retenu".
- **Focus** on a deep structure after a cortical region shows the structure. The ventricles, basal ganglia
  and cerebellum stayed opaque grey and hid most of it.
- The **Visual field map** no longer draws specks of predicted response, or of the measured-field line,
  along the border of V3.
- **Tab** crosses the **Deficits** list in one press instead of one per deficit. The arrow keys,
  **Home** and **End** move between deficits.
- The search in **Highlight sets** lists the structure on screen first. "Hippocampus" finds the
  hippocampal formation of the teaching set, which it left out.
- **Your highlights** says when a structure lies beneath the brain's surface, where its colour does not
  show.
- On HCP-MMP, Julich-Brain and Schaefer, the closed **Linked deficits** row names two deficits and counts
  all of them, with "via Destrieux". It named a gyrus and counted the deficits of that gyrus alone.
- **Linked MRI** shows its three planes together in a 1280 × 720 window, instead of one above the fold.
- In Windows contrast themes, the side letters of **Linked MRI** and of **Donor tissue** stay legible.
- In a window 1280 px wide, a colour key of more than eight rows, such as **Lobes** or **Yeo 17
  networks**, starts open where it fits. A saved image then names its colours.
- The tour's step on **Focus** draws the brain as **Focus** does, with the cortex opaque grey around a
  cortical region.
- On the MNI template, the right **superior frontal sulcus** of the Destrieux atlas no longer covers a
  gyral crown near the frontal pole. FreeSurfer had labelled the crown as sulcus. It is now part of the
  right middle frontal gyrus, on the surface, on cuts and in the measurements.
- A region opened from **Compare left and right** or from **Parts** turns the brain when the region is on
  the side away from the viewer.
- A panel or list that failed to download loads on the next try, without reloading the page. A lost
  connection is reported as such, not as a new version of Planum.
- The note on **Your highlights** says when an overlay hides them.
- Mean **cortical thickness** leaves out the points FreeSurfer did not measure, which had counted as
  0 mm. The means of 33 HCP-MMP, Julich-Brain and Schaefer regions rise, such as left entorhinal
  cortex on HCP-MMP, from 1.98 to 2.83 mm. Ten regions with under half of their surface measured,
  most of them hippocampal, no longer have a mean. Desikan-Killiany and Destrieux are unchanged.
- **Compare** no longer opens over a panel the reader has left while it was downloading, which blocked
  the page until **Escape**.
- A link keeps the cut's position to 0.01 mm, and a link to an oblique cut at the end of its range
  opens. A link followed while Planum is loading opens once it has loaded.
- A body or language map that fails to download no longer stops the next change of atlas. Changing the
  atlas while cortical thickness or the Yeo 17 networks download colours the new atlas.
- A lesion's report opens on a scan where an atlas region has no voxels.
- A first cut shows the atlas and the internal anatomy level chosen while it was loading.
- The visual field map keeps its full gap between the hemispheres when it is first opened from the
  exploded view.
- **Escape** no longer closes a deficit while another tab is open.
- In **Tour landmarks on MRI**, **Enter** on a landmark placed with the arrow keys no longer moves its
  mark back to the centre.
- **Your scan** says when the browser could not delete a kept scan, and still lists it.
- An overlay stays open when changing its template fails, and can be read again in the previous one.
- The language parcel table and the highlight search find French names typed with a straight
  apostrophe.
- A region name keeps its highlight under the pointer when the names on the stage are refreshed.
- CSV files guard text cells that start with `=`, `+` or `@`, which a spreadsheet runs as formulas.
  The saved image of the network correlation matrix uses French decimals in French.
- A lost connection is no longer announced as an update of Planum, and the page is not reloaded while
  the server does not answer.
- Opening **Linked MRI** reports the download it waits for.
- **Case–control differences** in schizophrenia: the left thalamus is smaller and the left putamen does
  not differ, as van Erp et al. (2016) report. The ENIGMA Toolbox file prints four left-side p values one
  row too low, and Planum had shown the thalamus as unaffected and the putamen as larger.
- **Arterial territory** no longer gives cerebral cortex a cerebellar artery. The source atlas's superior
  cerebellar label reaches the fusiform and lingual gyri. The cortex under it now takes the nearest
  cerebral territory, usually the posterior cerebral artery.
- **Case–control differences** marks estimates that pool the two hemispheres, and differences the
  paper does not call significant (Parkinson's disease and bipolar I disorder). ADHD rows say "all
  ages".
- **Stimulation responses** counts 26 people and leaves out recording sites within 5 mm of the
  stimulated one.
- **Stroke cases** dates each scan by its T2 session, which corrects 25 dates, and says that lesion
  volume was measured in MNI space.
- **Error monitoring** leaves out studies of prediction error, and no longer marks the accumbens.
- **Deficits** colours the occipito-parietal junction for optic ataxia, the left pars opercularis
  for Broca's aphasia, the left side alone for affective theory of mind, and the right transverse
  temporal gyrus and thalamus for personal neglect. The dorsolateral pontine finding of coma and the
  parietal finding of personal neglect no longer colour a region.
- **Tracts** leaves out 371 streamlines that ran 10 mm or more in the other hemisphere, most of them
  in the right cingulum. A tract's profile names the tract it shares streamlines with, and the
  corticospinal and cingulum profiles say what the bundle covers.
- The tour **Retrosplenial pathway to the presubiculum** starts at parahippocampal area PHA2 instead
  of area TF. The posterior reading tour no longer draws the left inferior longitudinal fasciculus,
  which joins its landmarks on neither brain. The tour from the amygdala to the mediodorsal thalamus
  links to material-specific memory loss instead of amnesia.
- **Donor tissue** shows another section for 25 structures whose section was mislabelled or not
  confirmed by its neighbours.
- **Donor tissue** outlined five structures 3 to 25 mm from their place: the amygdalostriatal transition
  area, the lateral part of the central nucleus of the amygdala, the stratum lacunosum-moleculare of
  rostral CA1, the precuneus and the rostral anterior cingulate cortex. Each now shows another section.
- The arousal nuclei are credited to FreeSurfer's SegmentAAN, with its published accuracy for the
  three least reliable. **Receptor densities** credits Ruland et al. for the areas of the inferior
  frontal sulcus. **Provenance** gives the licences of the arterial, cerebellar and striatal maps.
- The arterial territory of the corpus callosum is named **Anterior cerebral artery, callosal**. The source
  atlas calls it medial lenticulostriate.
- The scale bar on the stage could stay up to 30% too short or too long. It happened when **Escape**
  closed a tool such as **Display** while the camera was still moving aside for it. The bar now follows
  the camera back.
- On a phone, the brain fills the stage again beside a function's colour key, and the scale bar fits
  beside the orientation control. Yeo 7 and other network keys stay in one column.
- On a landscape phone, **Linked MRI** shows the whole slice beside its slider, and the loading message
  stays clear of the sheet. **Linked MRI** opens on the plane the brain is cut along where one plane
  fits.
- **Escape** in an open menu of choices closes that menu alone, not the panel around it.
- An embedded view's section controls are legible on the dark stage, and its caption fits a narrow frame.
- On a phone, a failed atlas download closes the top bar's lists, so its message and **Retry** show.
- **Find tracts by cortical region** says when it is loading, and its action bar stays above the column
  heads.
- A tap reads a cell of the network correlation matrix. **Retry** after a failed download moves focus to
  the title.
- Pressing a search result no longer leaves a tooltip over the tabs.
- Columns line up in function comparisons and in **Table of peaks**. In French, stroke case names stay
  on one line, **Compare dot positions** uses the app's number format, and missing spaces before colons
  are added.
- The visual field and language maps have headings in order for screen readers.
- **Deficits** opens the interval timing and working-memory profiles, which did not open. Both now map
  the insula to the right short and long insular gyri.
- In **Boundary certainty**, a neighbour without a 3D model opens on a cut.
- A repeat visit keeps every file of the app in the browser. The store held 160 files and a build has
  183, so each page load dropped some, and the views that need them did not open offline.
- The README and the methods pages match the published validation files again. Drifted counts are
  corrected, among them the registration landing's 508 structures and NextBrain's 482 cut labels.
  SynthMorph and the colour-vision model of Machado et al. (2009) are cited in full. HCP1065's
  streamline atlas, the arousal atlas and the cerebellar atlas's fusion space are described as their
  sources describe them. Values that no published file records are marked as such. The figures are
  rendered again.
- A control's spoken name now holds the words it shows, so voice control finds it by what is on screen
  (WCAG 2.5.3, Label in Name). This covers:
  - a side key's and an eye's **L**, **R** or **Mid** in the Anatomy list and in Tracts
  - the middle cerebellar peduncle's **Whole**
  - a disorder's direction and cohort
  - the figures of an atlas comparison row
  - the note under each choice in the top bar's lists
  - a finding's side in a deficit profile

  The region table's download is named **Download table as CSV**.
- Search matches a straight and a typographic apostrophe alike, so "Broca’s" typed with smart
  punctuation finds Broca's area.
- The top bar's data menu opens at once and shows **Loading…** while its lists download. A second press
  or Escape closes it meanwhile. Opening **Settings** from the keyboard no longer leaves a tooltip over
  the language choice.
- A colour, atlas or deficit chosen while an older download runs is no longer replaced when that
  download finishes. A colour chosen inside internal anatomy stays after leaving it.
- **Overlay** keeps the drawn volume when a series returns to it while another volume loads. A file
  still being read no longer replaces a map opened after it.
- When another atlas's borders fail to download, the borders shown before stay on the next cortex.
- A Linked MRI that fails to load from a full-height sheet shows its error with **Retry** on the sheet.
  Back from a deficit's profile focuses its row and scrolls it into view.
- On a landscape phone the cut controls no longer cover **Reset**, and in portrait the colour key leaves
  room for the scale bar and orientation letters. With enlarged text, the status bar wraps with its
  actions and the location bar's **Restore** wraps rather than clipping. In forced colours the
  orientation gizmo's arrows, axes and focus ring stay visible on the dark stage.
- Pressing a side key in an Anatomy search result opens that side. A side the atlas does not show no
  longer opens the other one, and a hidden result names the sides that can be shown.
- Leaving a circuit landmark or whole route while it loads keeps a newer search, the anatomy on screen
  and a camera turn made meanwhile. A link or a restored scene keeps a view chosen while it downloads.
- Lesion and coordinate reports offer **Retry** after a failed measurement, tract count or tract
  drawing, and **Reload** after a site update. A failed tract drawing restores the cortex opacity. A
  coordinate that lands after a newer placement, cut or **Undo** no longer replaces it.
- **Provenance** offers **Retry** when it fails to load. **MRI with tracts** offers **Reload** when the
  viewer needs a new page, and the atlas comparison offers **Reload** after a site update.
- A saved or copied image keeps the markings from the moment of capture. **Save image** is disabled while
  a save runs.
- Feedback edited while it sends keeps the edits, and the form says the earlier message was sent.
- Under reduced motion, buttons no longer shrink when pressed.
- Borders between network, territory or map colours on the cortex no longer show bright one-pixel
  specks.
- With enlarged text, on narrow phones and on short landscape screens, labels stay inside their controls
  and in view: the atlas selector and its chooser, the tab strip, **Settings**, the image and share menus,
  the stage key and scale bar, the section bar, the tract side buttons, the body map and language network
  tables, dialog titles and the breadcrumbs. In short panels, list headings scroll with their rows, so the
  focused row and its description stay visible below the search field.
- Focus moves to an available control when the one holding it disappears: **Share**, **Contact** and
  **Feedback** moving into **Settings**, the section bar's **More**, and a notice's **Restore**. An
  unreadable coordinate returns focus to its field, and its format hint stays until the entry parses.
- Arrow keys in the Tracts search reach the matching rows. The guided tour and the visual-field map leave
  modified keys and input-method composition to the browser, and arrow keys scroll an overflowing tour
  card.
- A screen reader names an open popover after its button and announces each stage tool as one dialog.
  Single-key shortcuts are announced only while **Settings** enables them.
- **Feedback** keeps its draft across the phone and desktop layouts. Its errors stay until the message or
  email is valid.
- Dialogs and the atlas chooser reopen at the top. Page Up and Page Down in a dialog move by the height
  below its sticky heading.
- **Deficits**: the findings on stereopsis and synaesthesia after a left posterior thalamic haemorrhage
  colour the anterior, medial, lateral and inferior pulvinar nuclei. They coloured NextBrain's
  `pulvinar_of_thalamus`, a 28 mm³ remainder. Their notes say that the reports do not name the part of
  the pulvinar that was damaged.
- **Deficits**: seven findings on pontine lesions also colour the pontine nuclei, which NextBrain's pons
  label leaves out. They do so where the report describes a basal lesion or names no part of the pons.
  Findings on tegmental lesions still colour the pons label alone.
- **Deficits**: micrographia after a midbrain infarct also colours the right substantia nigra. Notes on
  the pons, midbrain and ventral posteromedial nucleus name the parts that NextBrain labels separately.

## [0.1.3] - 2026-11-27

Archived at [doi:10.5281/zenodo.24616739](https://doi.org/10.5281/zenodo.24616739).

### Added

- **Circuits** › **Maps** offers a **Body map**: the central strip of both hemispheres coloured by where
  moving the foot, the hand or the tongue raises activity most, from the Human Connectome Project's group
  maps of 486 adults. A choice shows one part alone, and a table gives each part's area per hemisphere.
  It is a group average placed on this brain by its folding, drawn on the strip alone: most of the foot's
  activity lies elsewhere, and the panel says so. Opens with `map=body-map`, on CDMD and the MNI template.
- The **Basal ganglia motor loops** circuit shows **Excitation and inhibition**, a flat diagram of its six
  landmarks and the sign of each projection between them: an arrowhead and a + where a projection excites,
  a bar and a − where it inhibits. A box opens its landmark and stays where it stands in the panel. The
  diagram is a schematic: its lines are not fibre paths.
- A grouped structure whose parts make up most of a system offers **Parts** on its sheet. The thalamus
  shows its nuclei alone at the NextBrain level, listed by name. The hypothalamus, hippocampus, amygdala,
  septal nuclei, subthalamic nucleus, lateral ventricles and corpus callosum offer the same.
- The guided tour stops at the top bar's **Atlas**, **Colour** and **Internal anatomy** lists, beside
  **Subject**. Each stop opens the lists, points at one and makes a choice in it, so the change shows on the
  brain: HCP-MMP for the atlas, one colour per lobe, and FreeSurfer aseg inside the left hemisphere. A first
  visit's tour includes the Internal anatomy stop. These replace the stop that only named the top bar.
- **Tracts** on CDMD draws the middle and inferior cerebellar peduncles, under a new **Cerebellar tracts**
  class, and the anterior thalamic radiations, under **Projection tracts**, all tracked by TractSeg in the
  subject's own scan. The MNI template draws the HCP1065 atlas's anterior thalamic radiations. Each passed
  a test of where its streamlines end and run, set before it was tracked; the template's peduncles, and the
  anterior commissure and fornix on both brains, did not and are not drawn. A lesion report counts them in
  its **Tracts** section, the middle peduncle, which crosses the midline, for a lesion on either side.
- Five guided circuits draw these tracts at the landmarks they run through: the middle cerebellar peduncle
  at the pontine motor tour's right pons, the inferior cerebellar peduncle at the vestibular, dorsal
  spinocerebellar and olivocerebellar tours' peduncle, and the left anterior thalamic radiation at both
  mediodorsal–prefrontal landmarks. **What this atlas shows** names the drawn bundle and its dataset, as
  **Tracts** names it. On the MNI template, which has no peduncles, the line says these streamlines are
  on CDMD sub_013 only, and the mediodorsal–prefrontal landmarks draw HCP1065's radiation.
- Each other cortical atlas in the top bar's **Atlas** list has a **Borders** toggle that draws its area
  borders as lines over the shown atlas's cortex. The stage key becomes an **Atlas comparison** naming
  both atlases, with **Remove borders**, and the hover chip names the point in both. Opens with
  `borders=<atlas>`, on CDMD and the MNI template.
- The **Overlay** draws a second map over the first, each with its own file, threshold, colour scale and
  opacity. The second scale is green for positive values and magenta for negative. **Draw on top** swaps
  them, and the cortex, cut faces, deep surfaces and Linked MRI stack them alike.
- Search finds HCP-MMP and Julich-Brain areas by their classical names, in English and French: primary
  visual, motor, somatosensory and auditory cortex, V1, M1, S1, A1, Broca's area and Brodmann areas 1–4,
  17, 44 and 45. Every HCP-MMP code also answers to "area <code>".
- **Circuits** has a search over circuit titles, routes and landmark names.
- Tooltips show a control's keyboard shortcut, and the **Display** popover shows each box's key at the end
  of its row, while single-key shortcuts are on.
- A **Contact** button beside the GitHub link gives the maintainer's address; phones find it in the
  settings panel.
- A region opened from a function's or deficit's list that other structures hide from view gets a notice
  with **Focus region**, which focuses it in place and keeps the map and its profile open.

### Changed

- The **Circuits** list opens on its **Maps**, above the guided circuits: below 45 circuits they went
  unnoticed.
- The touch circuit is named **Dorsal column–medial lemniscus pathway**. Its landmarks are unchanged: it
  still begins at the thalamus, where the lemniscus ends.
- **NextBrain** draws the cerebellum, the corpus callosum and the ventricles. It showed the cerebellar
  nuclei with nothing around them and left the medial wall empty, because NextBrain meshes neither its
  cerebellar cortex nor the white matter holding its callosum, and labels no ventricles. It now draws the
  **Teaching set**'s cerebellar lobules (aseg's cerebellar cortex on a brain without lobules), corpus
  callosum, lateral ventricles and third and fourth ventricles, and **Cerebellar functions** colours the
  lobules there as on the other levels. The pontine motor tour's whole route shows its lobule V.
- The **Internal anatomy** list marks the **Teaching set** **(Default)**, as the **Atlas** and **Colour**
  lists mark theirs.
- A lesion report's **Tracts** section folds the bundles the lesion misses under one line that counts
  them, such as "32 bundles not reached", where it listed every name in a paragraph.
- A guided circuit is no longer left out of a brain that lacks one of its landmarks' tracts: that landmark
  draws none, and its notes say which brain has them. The corticospinal landmarks name their streamlines
  in that generated line instead of a written sentence.
- A first visit no longer starts the guided tour by itself: the stage offers **Take the tour** instead.
- The **Internal anatomy** list reads **NextBrain (more precise)** and **FreeSurfer aseg (less precise)**.
- On a cut, the structures the cut face shows are named before the gyri around them: Destrieux at coronal
  0 mm names 14 structures on the face, up from 4, and NextBrain 13, up from 3.
- A function, a searched term or the overview painted on Julich-Brain says that its gap maps, a quarter of
  the cortex, are not areas, so no function scores them.
- **Tracts**' **Drawn bundles** preview names the first two bundles and counts the rest.
- The Linked MRI's three-plane layout is named **Orthogonal views**, and a guided circuit's button
  **Start route**.
- A saved image no longer carries the "Not clinical anatomy" line.
- The site counts page views with Cloudflare Web Analytics, one per page load.

### Fixed

- The guided tour's **Settings** stop ringed **Save image** instead of the **⋯** button.
- The guided tour's **Subject** card lay over the **Internal anatomy** list. A card about one of the top
  bar's lists now sits in the stage's far corner, and the lists stay open from one of these stops to the
  next.
- The exploded view at the NextBrain level moved nearly the whole forebrain as one block, and cut
  structures such as the hippocampus into pieces that drifted apart. A structure drawn in parts now moves
  whole, at every level: the hippocampal formation with its layers, the thalamus with its nuclei, the
  corpus callosum with its segments. A structure labelled on one side only no longer holds the two sides
  together, so the left and right deep structures part as they do at the teaching level.
- The first exploded view of a level jumped part of the way open: its layout was measured after the
  move had started. It is now measured first.
- On some Android phones the cortex was not drawn while the deep structures were: its shader used every
  vertex attribute WebGL 2 guarantees. It now uses 13 of 16.
- With all CDMD bundles drawn and the Linked MRI open, each step of the cut slider blocked the page for
  about 330 ms. A step now takes about 22 ms, and the stage draws the slide at its motion resolution.
- A map below full opacity drew darker on the Linked MRI than on the cut faces and cortex: the Linked MRI
  now mixes it in linear light, as they do.
- A name carried onto a cut face while the slider moved could point at another region the face showed
  there, such as the pallidum's name on white matter. It now fades.
- Holding a slider in the **Add** popover hid its **Lesion** and **Stroke** tabs.
- The gizmo's **Reset view** button drew over tooltips.
- The MNI template's validation stopped at two units lying under aseg's corpus callosum, so its report
  was not published. Both are declared with their measured overlap and the report is published.

## [0.1.2] - 2026-11-25

Archived at [doi:10.5281/zenodo.24538436](https://doi.org/10.5281/zenodo.24538436).

### Added

- On the **MNI template**: gyral white matter, the search of 277 further Neurosynth terms, atlas comparison,
  the arterial territories (Liu et al. 2023) and the brainstem arousal nuclei, and **Coordinate** and
  **Overlay** read coordinates and maps in SPM12's space. Each met the checks its CDMD sub_013 counterpart
  met, fixed in advance. The arousal nuclei were placed by SegmentAAN, as on CDMD, so coma, the one deficit
  profile the template lacked, is listed there too. The visual field map and the stroke cases failed those
  checks on the template and stay on CDMD sub_013, with the spinal cord.
- **Colour › Morphometry** offers **Cortical thickness**, FreeSurfer's measure on CDMD sub_013, and
  **Sulcal depth**, on both brains. A region's **Measurements and source** gives its mean thickness.
- The Yeo networks key opens a **Correlation matrix**: resting-state correlations between Schaefer's 200
  parcels, sorted by Yeo's seven networks, with each pair of networks' mean. Six of the seven networks
  correlate more within themselves than with any other; limbic does not, and the dialog says so.
- **Linked MRI** offers **Serial sections**: eleven evenly spaced sections across the brain beside a
  localizer, saved as one sheet. Its **Overlay** can show the 3D view's colours on the scan, the selected
  region is outlined there, and the crosshair can be hidden.
- Every cortical region lists the Neurosynth functions and terms whose maps reach it, each opening its map.
  A Destrieux or Desikan-Killiany region lists them by how much of it lies in the HCP-MMP areas they reach.
- A masthead button links the GitHub repository.

### Changed

- **Names on the brain** now names what is actually seen: a region hidden behind another is no longer
  named, each dot stands in the middle of the part that shows, and a cut names its faces as they are seen.
  Pointing at a name marks its region on the brain, and pointing at a region lights its name. Names no
  longer run under an open Display or Section menu, and zoomed in each stands level beside its dot.
- **Cerebellar functions** now colours the outside of the cerebellum too, point by point from the map 1 mm
  beneath the surface, as well as the cut faces. Pointing at the cerebellum names the functional region there,
  and a click selects it, with or without a cut.
- A region's summary is set as labelled rows. A region with no listed function has no Neuropsychological
  functions row, where it read "0", and its deficits list is headed **Linked deficits**.
- Leaving **Functions** or **Deficits** for another tab puts the previous view back without a notice;
  **Restore previous view** still says so. The data popover's lists mark each default.
- The data popover stands its lists two by two, so all four fit a laptop window. On a phone, an opened tool
  brings the sheet down, the settings menu takes the screen's width, the orientation gizmo's reset sits in
  its left corner and, upright, the gizmo shares its row with the stage key. A phone on its side keeps a
  tool's plate beside the brain when the brain keeps room.
- The page draws the workspace's frame before the app's script loads, so a first visit no longer opens on a
  blank page.
- The methods pages are rewritten in one order (Data, Method, Display, Validation, Limitations, Code
  availability), and every figure is redrawn in light and dark.

### Fixed

- A selected region's ring ran along only part of its border; it now goes all the way round, and a hovered
  region gets a fine line.
- A translucent cortex no longer speckles where a far fold blended over a near one, and a selected region's
  outline no longer traces the part a cut has removed.
- Names on the brain are chosen again once an exploded view's pieces arrive, and keep moving on slow frames.
- NextBrain's labels now also cite Puonti et al. (2026), the fast segmentation that produced them, beside
  Casamitjana et al. (2025), in the reference list and on the methods pages.
- The internal anatomy methods page no longer says the sliced `conv3d` workaround changes no computed value. It
  changes SuperSynth's convolutions by rounding, and its effect on the labels was not measured.

## [0.1.1] - 2026-11-22

Archived at [doi:10.5281/zenodo.24449724](https://doi.org/10.5281/zenodo.24449724).

### Added

- On the **MNI template**, Colour offers **Striatal networks** (Choi et al. 2012) and **Cerebellar functions**
  (Nettekoven et al. 2024), registered onto the template by the steps that register them onto CDMD sub_013 and
  held to the same limits.
- On the **MNI template**, **Tracts** draws 21 bundles of the HCP1065 population-averaged atlas (Yeh 2022),
  placed by the template's scale with no registration, in 3D and on **Linked MRI**. Before, it showed CDMD's
  tracts in CDMD's outline. No FA map or tract profile is published for the template.
- On the **MNI template**, the cerebellum is divided into CerebNet's 25 lobules, as on CDMD sub_013, so 148 of
  149 deficit profiles and 41 of 45 circuits are listed there (before: 141 and 35). The averaged scan no longer
  shows the fissures of the cerebellar hemispheres, so the lobule borders there are CerebNet's placement,
  checked against SUIT's lobules.
- The methods pages describe the MNI template on a page of its own, with a figure comparing it with CDMD
  sub_013, and Tracts adds a figure of the template's bundles. The README has a section on the template.
- The guided tour has a stop on **Subject**, where the reader chooses between CDMD sub_013 and the MNI template.

### Changed

- **Functions** opens on its list again, not on **All functions**; nothing is painted until a function is chosen.
- Choosing **Striatal networks** or **Cerebellar functions** with no cut open opens one through the map, axial
  through the striatum and coronal through the cerebellum, turned to face the reader. Before, the brain looked
  unchanged until a cut was made.

### Fixed

- On the MNI template, the guided tour's lesion stop placed its lesion outside the brain. It is now centred on
  the precentral gyrus of whichever brain is open.

## [0.1.0] - 2026-11-21

The first numbered release, archived at [doi:10.5281/zenodo.24428326](https://doi.org/10.5281/zenodo.24428326).

### Added

- **Subject** (in the data popover under the masthead) offers the **MNI template** (ICBM 152 2009c) beside
  CDMD sub_013, at the mean adult brain size. Coordinates and maps in MNI152NLin2009cAsym land on it
  directly, with no registration. It has no tracts, cerebellar lobules or spinal cord of its own, so the
  8 deficit profiles and 10 circuits that need them stay on CDMD, and each tab says how many.
- **Names on the brain** (Display) names the regions facing the reader, largest first, in columns beside
  the brain with a leader to each, as an atlas plate does; zooming in names smaller ones. Names hold
  still as the view turns or zooms and as a cut moves, fade where their region goes out of sight, and
  each is written once.
- **Highlight** marks a region in a colour of the reader's own; the stage keys them as **Your highlights**.
- **References for this view**: the sources behind what is shown, copied as text or downloaded as .bib or
  .ris; the region table of the whole atlas downloads as CSV.
- **Copy embed code** puts a view in a course page, with **Open in Planum**; images save at 2× or 3× and
  can be copied.
- Cortical layers from one histological brain (BigBrain) in a region's sheet, and **Layer IV** as a colour.
- The brainstem arousal nuclei of the Harvard Ascending Arousal Network Atlas 2.0, placed on this brain.
  The periaqueductal grey is published under an exception the region's sheet states.
- Stimulation responses (F-TRACT): **Peak delay by distance**, with a table of delays and distances.
- Visual field map: **Name the visual areas** outlines and names the 25 areas of Wang et al. (2015).
- Shift and an arrow key pan the model, and the shortcuts dialog lists what a mouse or finger does on
  it.
- Stroke cases: a sortable **Table of cases** under the plot; each dot takes a press anywhere nearer it
  than any other dot, and the plot's labels grow with the reader's text size.
- The feedback form takes an optional reply address and says why a send failed.
- The settings menu (⋯) links the source code on GitHub, after **Methods**.
- Colour **Striatal networks** and **Cerebellar functions** (group **Subcortical maps**): each draws its
  map voxel by voxel on cut faces, everything else in tissue colour, with a key.
- **Circuits** has 45 tours and 124 landmarks, up from five tours and 25: 35 new pathway tours across
  sensory, motor, cerebellar, hippocampal, limbic, association and commissural systems, and the touch,
  pontine motor, colour, navigation and valuation tours back from the archive, each re-checked against
  its sources.
- **Deficits** has 149 profiles, 271 findings and 472 references, up from 131, 218 and 339, among them
  palinacousis, prosopometamorphopsia, utilization behaviour, musical alexia and receptive aprosodia.

### Changed

- The data control under the masthead reads as one line, "Subject Individual Atlas Destrieux Colour
  Regions", and opens each choice as a list in which one press chooses and the popover stays open. Each
  atlas and level says what it is in a few words, and a colouring with colours of its own shows them. On
  a wider screen the open popover takes a band off the stage's left, so the brain stays framed beside it.
- A deep structure under 100 mm³ no longer shows percentage shares of arterial territories or striatal
  networks. It names the territories or networks within 3 mm of it, and says when a border passes that
  close: registered group maps land fine structures a median 1.2 mm off, too coarse to share out one
  that small. **Provenance** lists every registered map with what was measured of its registration.
- Deficit findings were re-read against their sources, 59 references now from the full text rather than
  the abstract. Findings whose lesions lie in white matter or cannot be placed on a labelled structure
  (such as amnesia after fornix or diencephalic injury) no longer colour a region.
- The visual tour's optic tract and lateral geniculate nucleus are NextBrain's own labels, and the memory
  tour's stops are NextBrain's except the mammillary nuclei.
- A circuit's whole route marks each landmark on the brain with its number alone: the landmark list names
  them, and a number's tooltip names its landmark.
- The brain sits level: named views, the opening view, turning the model and the orientation letters
  even out the head's slight sideways lean in the scanner (2.6° of roll, 1.9° of yaw), as the exploded
  view already did. Front to back it stays as scanned, and cuts and Linked MRI keep the scan's planes.
- Planum opens on Destrieux in its **Regions** colours, not **Lobes**, and **Start over** returns to
  Destrieux in Regions from any atlas. Lobes stays one choice under **Colour**; a link keeps the colour
  it was written with.
- A cut shows what the brain shows: its labels follow **Atlas**, **Colour** and **Internal anatomy**
  instead of a **Cut labels** choice of their own, which is gone, with its `cuts` link key. Switching the
  atlas relabels an open cut; NextBrain puts its labels on the cut inside the atlas's cortex; the arterial
  territories, striatal networks and cerebellar functions come with their colour. A region only those put
  on a cut is found by search and revealed by changing that control.
- Linked MRI: a Window, Level or FA opacity change redraws from what each plane already sampled, about ten
  times faster.
- Lesion report: a lesion's tracts are counted in a worker, four bundles at once; a lesion moved nearby is
  counted again without downloading anything.
- Atlases, detail levels and tracts no longer shown are released, so a long session holds much less
  memory. One shown again is downloaded again.
- Moving the view no longer walks every region again for the region list, the lobe key, the system picker
  or a search.
- A region's sheet opens with one plain line: its main network, its leading functions and its linked
  deficits. Area, centroid and source fold under **Measurements and source**, and the search above the
  sheet is an icon in its location bar.
- **Functions** opens on **All functions**, its 11 domains as the list, when no function, search or region
  is open.
- On a phone the sheet at rest offers the tab's search, with "Not clinical anatomy" under it; a tap opens
  the list full with the field ready. The orientation gizmo's turn arrows show only while it is touched.
- Anatomy search lists each structure once, with the tree's L and R keys (a press on a key picks that
  side). Matches in another structure set follow under **Also in …** instead of each saying "In
  FreeSurfer aseg".
- A cortical region chosen by name in the Anatomy list is focused, so it stands out from the atlas's
  colours.
- **Stroke cases** in Deficits, with nothing selected, opens on the region shown that the most lesions in
  the cohort reach, and says so.
- A lesion simulated from Deficits shows its report there instead of switching to Anatomy.
- **Add** in the stage dock says in its tooltip what it adds.
- Just wider than a phone (an upright tablet at 820 px), **Linked MRI** opens over the page, as on a phone,
  instead of squeezing the stage to about 260 px beside it.

### Fixed

- In the exploded view both sides of the brain part alike: a structure that had to stay joined to its
  neighbour on one side no longer leaves its counterpart on the other side to fly off alone, as the right
  amygdala and the left fornix did on the MNI template.
- On the NextBrain detail level the spinal cord now meets the medulla. NextBrain labels no medulla in
  the 12 mm above the cord, and the cord stood apart from the brainstem, as in the rubrospinal tour;
  that stretch is now drawn from FreeSurfer's brainstem label, as the teaching set already drew it.
- A circuit's whole route is headed by the circuit's name, which the location bar truncates, instead of
  "The whole route".
- Picking a nucleus inside the brainstem or cerebellum (an arousal nucleus, the red nucleus, the substantia
  nigra, the dentate) opens it focused, as a deep forebrain structure opens; before, it was framed behind
  the opaque temporal lobe and nothing of it showed.
- **Copy as text**, **Download .bib** and **Download .ris** in Provenance take the app's button style
  instead of the browser's grey default.
- With a function painted, changing the atlas now repaints the stage, the cut and the Linked MRI; before,
  the previous atlas's colours stayed until the page was loaded again.
- A cut no longer keeps the previous atlas's labels after the atlas changes, which left the cut face, the
  Anatomy list and selection on different atlases.

### Security

- The site sends a Content-Security-Policy, and the methods pages serve MathJax themselves instead of from
  a CDN.
- The Overlay refuses map files over about 528 MiB and stops inflating a `.nii.gz` past the size its
  header states.

[Unreleased]: https://github.com/JoshuaDuq/planumatlas/compare/v0.2.0...main
[0.2.0]: https://github.com/JoshuaDuq/planumatlas/releases/tag/v0.2.0
[0.1.3]: https://github.com/JoshuaDuq/planumatlas/releases/tag/v0.1.3
[0.1.2]: https://github.com/JoshuaDuq/planumatlas/releases/tag/v0.1.2
[0.1.1]: https://github.com/JoshuaDuq/planumatlas/releases/tag/v0.1.1
[0.1.0]: https://github.com/JoshuaDuq/planumatlas/releases/tag/v0.1.0
