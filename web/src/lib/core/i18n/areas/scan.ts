/**
 * The reader's own scan: opening it in the Subject list and its dialog, its progress and failures, and
 * what it lacks.
 * Loaded with the data lists and with the scan (`loadTemplateCopy`), off the first visit;
 * its name is `header.scanName`.
 */
import { count, withUnit } from '../../format.ts';
import { en as statisticsEn, fr as statisticsFr } from './statistics.ts';

// The page's megabytes (2^20 bytes), whole.
const megabytes = (bytes: number, unit: 'MB' | 'Mo', lang: 'en' | 'fr') =>
  withUnit(Math.round(bytes / 1_048_576), unit, lang);

export const en = {
  open: 'Open your scan…',
  // The same button once a scan is open.
  openAnother: 'Open another scan…',
  // The note under it.
  openNote: 'Processed on this device, not uploaded',
  // The same button while a scan is processed: it shows the dialog again.
  processing: 'Show processing…',
  // Under the Atlas list while the open scan is registered, then in a notice once it opens with them.
  atlasesFollow: 'Destrieux, HCP-MMP, Julich-Brain and Schaefer follow when the registration ends.',
  atlasesReady: 'Destrieux, HCP-MMP, Julich-Brain and Schaefer are registered.',
  registrationFailed: (cause: string) =>
    `The cortex could not be registered. ${cause} Your scan keeps Desikan-Killiany.`,
  registrationCancelled: 'The registration was cancelled. Your scan keeps Desikan-Killiany.',
  // Why, by RegistrationFailure cause (core/user-scan/scan-error.ts).
  registration: {
    exit: (tool: string, status: number, side: string) =>
      `${tool} exited with status ${status} on the ${side}.`,
    memory: (tool: string, side: string) =>
      `The browser ran out of memory for ${tool} on the ${side}.`,
    download: (file: string) => `${file} could not be downloaded; check the connection.`,
    chunk:
      'The code that registers it could not be downloaded. Check the connection, then reload the page.',
    licence:
      'FreeSurfer’s licence check refused the licence. Choose license.txt again in Open your scan.',
    worker: (side: string) => `The browser stopped the ${side}’s worker.`,
    scanWorker: 'The browser stopped the worker processing the scan.',
    fit: 'The surface fit stopped on this device’s graphics.',
    unexpected: 'Something unexpected stopped it; the details are in the browser’s console.',
  },
  // Under the Atlas list after that: processes the scan's file again for its registration.
  registerAgain: 'Try again',
  // Under the Internal anatomy list while the open scan's lobules run, then in a notice once it opens with them.
  lobulesFollow: 'The CerebNet lobules follow in a few seconds.',
  lobulesReady: 'The CerebNet lobules are ready.',
  // Once the app opens again on a scan whose TractSeg folder was just placed.
  tractsReady: 'The tracts of your TractSeg folder are ready.',
  showTracts: 'Show tracts',
  // Once the app opens again on a scan whose NextBrain folder was just added.
  nextbrainReady:
    'NextBrain is ready under Internal anatomy. Positions are estimated from the atlas. Not for diagnosis.',
  // Under NextBrain in the Internal anatomy list, in the place of the published level's words.
  nextbrainBrief: 'From your folder; positions estimated from the atlas',
  // In the Coordinate and Overlay tools while an open folder is measured.
  spacesFollow: 'This folder’s coordinate spaces follow in a few seconds.',
  // There, and under the dialog's steps, where the scan has none (core/user-scan/cerebnet/lobules.ts).
  lobulesRefused: {
    'no-webgpu': 'No CerebNet lobules: this browser has no WebGPU.',
    'field-of-view':
      'No CerebNet lobules: the cerebellum comes within 5 mm of the edge of the scan.',
    'no-cerebellum': 'No CerebNet lobules: the segmentation labels no cerebellum.',
    download: 'No CerebNet lobules: the model could not be downloaded.',
    checksum: 'No CerebNet lobules: the model did not download intact.',
    failed: 'No CerebNet lobules: CerebNet stopped on this device’s graphics.',
    stopped: 'No CerebNet lobules: CerebNet stopped responding.',
  },
  // The dialog's button while a scan is processed, and what it says once pressed.
  cancel: 'Cancel processing',
  cancelled: 'Processing cancelled.',
  // Opens the Statistics sheet while the scan is the subject.
  statistics: 'Statistics…',
  review: 'Review the warnings in Statistics before using these measurements.',
  // Under it, when the sheet could not be opened: why, as a scan's failure is said.
  statisticsFailed: (reason: string) => `Statistics could not be opened. ${reason}`,
  // The Subject list's note under the scan once it is open.
  note: 'Gone when the page reloads. Links do not carry it.',
  // The same note once the scan is kept.
  keptNote: 'Kept in this browser. Links do not carry it.',
  // Under Statistics while the scan is the subject: keeps its built anatomy across reloads.
  keep: 'Keep in this browser',
  keepNote:
    'Saves the built anatomy and the MRI at 1 mm. Anyone using this browser can then open them.',
  keepReplaces: (name: string) => `Replaces the scan kept now, ${name}.`,
  keeping: 'Saving…',
  remove: 'Remove from this browser',
  keptSize: (bytes: number) =>
    `The built anatomy and the MRI at 1 mm, ${megabytes(bytes, 'MB', 'en')}.`,
  // Beside **Remove from this browser** while another subject is open.
  keptElsewhere: (name: string, bytes: number) =>
    `${name} is kept in this browser, ${megabytes(bytes, 'MB', 'en')}.`,
  // Added to it where the cortex is not TopoFit's (statistics.ts `cortex`); the Statistics sheet says it too.
  cortex: {
    'no-webgpu': 'Its cortex is meshed from the labels: this browser has no WebGPU.',
    'no-licence': 'Its cortex is meshed from the labels: no FreeSurfer licence was loaded.',
    'fit-failed':
      'Its cortex is meshed from the labels: the surface fit did not run on this device.',
    subject: 'Its surfaces and labels are FreeSurfer’s, read from the subject folder.',
    // A scan read back from an archive Planum saved (core/user-scan/export.ts), fitted or a subject.
    archive: 'Its files were read back from an archive Planum saved.',
  },
  // Each stage, then how far the whole scan has run.
  stages: {
    reading: 'Reading the scan…',
    segmenting: 'Segmenting…',
    outlining: 'Outlining the lesion…',
    fitting: 'Fitting the cortical surfaces…',
    registering: 'Registering the cortex…',
    building: 'Building the 3D view…',
    lobules: 'Labelling the cerebellar lobules…',
    measuring: 'Measuring the folder…',
  },
  // In the stage's place while the dialog waits for the reader to check a lesion's outline.
  outlineWaits: 'Check the lesion outline to continue.',
  // Why a scan could not be segmented, by ScanError code (core/user-scan/scan-error.ts).
  reasons: {
    device:
      'This browser could not run the segmentation. A recent Chrome, Edge or Safari on a computer works best.',
    download: 'A model could not be downloaded. Check the connection, then open the scan again.',
    input: 'Brainchop could not segment this file. It takes one T1-weighted 3-D scan of a head.',
    series: 'This file holds a series of volumes. Open one T1-weighted 3-D scan.',
    mapIntent:
      'The NIfTI header identifies a statistical or label map. Choose a 3-D T1-weighted MRI.',
    placement:
      'This file’s qform and sform place the scan in two positions. Save it with one and open it again.',
    segmentation: 'The segmentation stopped partway. Try again, or in another browser.',
    // A FreeSurfer volume (core/user-scan/mgh.ts).
    mgh: 'This file is not a FreeSurfer MGH volume.',
    mghGzip:
      'This .mgz file could not be decompressed. It may be truncated, damaged or compressed in several parts, as by bgzip. In the last case, decompress it and open it again.',
    mghType:
      'This FreeSurfer volume’s voxel type is not one a scan is read from. mri_convert -odt float saves it as 32-bit floats.',
    mghGrid:
      'This FreeSurfer volume states no valid orientation or voxel size, so it cannot be placed.',
    // DICOM files (core/user-scan/dicom.ts).
    dicomNone: 'No DICOM image was found, and this is not a NIfTI or FreeSurfer volume.',
    dicom: 'dcm2niix could not convert these DICOM files.',
    dicomVolumes: 'This series converts to several volumes. Open one T1-weighted 3-D series.',
    // Volumes given as a batch (core/user-scan/batch.ts).
    batchVolumes:
      'Only FreeSurfer or FastSurfer subject folders are measured into one table: a T1’s figures are estimates. Choose the folders without other volumes, or open one T1 alone.',
    // A FreeSurfer subject folder (core/user-scan/subject.ts).
    subjectFile: (file: string) =>
      `This FreeSurfer subject has no ${file}. recon-all writes it before it ends.`,
    subjectData: (file: string) =>
      `The values in ${file} are invalid. Check the file before measuring this subject.`,
    subjectAnnotations:
      'Only one hemisphere uses FastSurfer’s mapped DKT annotation. Check lh.aparc.annot and rh.aparc.annot and select a matching pair.',
    subjectDuplicate: (file: string) =>
      `More than one file has the path ${file}. Choose one subject at a time or give the folders distinct names.`,
    subjectGrid:
      'This subject’s volumes are not on FreeSurfer’s conformed grid, 256³ voxels of 1 mm. A subject run with -hires is not read.',
    subject:
      'Check the subject’s surface files, thickness and annotations for invalid values or mismatched vertices.',
    // Its CerebNet lobules (core/user-scan/subregions.ts).
    subregionFile: (file: string) => `This subject’s ${file} cannot be read as a NIfTI volume.`,
    subregionGrid: (file: string) =>
      `This subject’s ${file} is not on the grid of its aparc+aseg.mgz.`,
    subregionLabels: (file: string) =>
      `This subject’s ${file} holds a label CerebNet does not write.`,
    // A ZIP archive (core/user-scan/zip.ts), and an archive Planum saved (core/user-scan/export.ts).
    zip: 'This ZIP archive cannot be read. It may be damaged, encrypted or split, hold 2 GB of files or more, or be compressed by a method other than deflate.',
    archiveOld:
      'This archive was saved by an earlier Planum, and lacks what opening it again needs. Open the scan again, then download a new archive from Statistics.',
    archiveFile: (file: string) =>
      `This archive is missing ${file}. Open the complete ZIP or export the scan again.`,
    archiveChanged: (file: string) =>
      `The file ${file} differs from the export. Open the original ZIP or export the scan again.`,
    archiveAlone:
      'An archive is opened alone. Choose its ZIP file or its folder without other scans, subjects or archives.',
    // A TractSeg output folder (core/user-scan/tracts/folder.ts).
    tractScan:
      'Tracts are added to an open scan. Open the T1 scan first, then choose its TractSeg folder.',
    tractOnly:
      'While your scan is processed, only its TractSeg or NextBrain folder is added. Open another scan once it is ready.',
    tractAmbiguous: 'Choose one TractSeg output folder with a single copy of each bundle file.',
    tractFolder:
      'This TractSeg folder holds none of the bundles Planum draws. It needs bundle_segmentations and TOM_trackings with .tck or .trk files.',
    tractFile: (file: string) =>
      `The file ${file} cannot be read. Tracts are read from MRtrix .tck or TrackVis .trk version 2 files, and bundle masks from NIfTI files on one grid.`,
    tractFit:
      'This TractSeg folder’s bundle masks do not fix a placement on the scan: they sit loosely in its white matter. Choose a folder with every mask TractSeg writes in bundle_segmentations.',
    // A NextBrain output folder (core/user-scan/nextbrain/folder.ts and build.ts).
    nextbrainScan:
      'NextBrain labels are added to an open scan. Open the T1 scan first, then choose its NextBrain folder.',
    nextbrainAmbiguous:
      'Choose one NextBrain output folder, with a single copy of each hemisphere and no TractSeg results.',
    nextbrainFile: (file: string) =>
      `This NextBrain folder has no ${file}. FreeSurfer’s mri_histo_atlas_segment_fireants writes it when it is run on both sides.`,
    nextbrainRead: (file: string) =>
      `The file ${file} of this NextBrain folder cannot be read; it may be truncated or damaged.`,
    nextbrainLabels: (file: string) =>
      `The file ${file} holds no labels, or labels that are not NextBrain’s. Choose the folder as FreeSurfer wrote it.`,
    nextbrainMatch:
      'This NextBrain folder does not match the open scan: their deep structures overlap too little. Choose the folder FreeSurfer made from this scan’s own file.',
    worker:
      'The browser stopped the worker processing the scan. Open the scan again, or in another browser.',
    chunk:
      'The code that processes the scan could not be downloaded. Check the connection, then reload the page.',
    // A scan kept in this browser (state/kept-scan.ts), by the name of its file.
    keptOld: (name: string) =>
      `${name}, kept in this browser by an earlier Planum, cannot be opened and is removed. Open the scan again, then keep it.`,
    keptFiles: (name: string) =>
      `${name}, kept in this browser, cannot be opened: the browser has cleared or damaged its files. It is removed. Open the scan again, then keep it.`,
    keepFull: (name: string) =>
      `${name} was not kept: this browser’s storage for the site is full.`,
    keepFailed: (name: string) => `The browser did not save ${name}.`,
    removeFailed: (name: string) => `The browser did not remove ${name}. It is still kept.`,
  },
  // The dialog that opens a scan and shows it being processed (features/scan/ScanDialog.svelte).
  dialog: {
    title: 'Open your scan',
    working: 'Processing your scan',
    // Several scans measured into one table (ScanBatch.svelte), then once the queue has ended.
    measuring: 'Measuring your scans',
    measured: 'Measurements of your scans',
    drop: 'Drop a file or a folder here',
    dropping: 'Drop the file or folder to open it',
    choose: 'Choose a file…',
    chooseFolder: 'Choose a folder…',
    // Under the two commands: what the dialog takes, in one line.
    inputs:
      'A T1-weighted MRI as NIfTI, MGH or DICOM, a FreeSurfer or FastSurfer subject folder, or a Planum archive.',
    // The closed section under the parts, and its first two rows.
    more: 'Inputs and processing',
    filesTitle: 'Files',
    foldersTitle: 'Folders',
    accepts:
      '3D T1-weighted MRI in NIfTI (.nii, .nii.gz) or MGH (.mgz, .mgh), DICOM files or a Planum archive (.zip).',
    folders:
      'A DICOM series, a FreeSurfer or FastSurfer subject, or several subjects in a SUBJECTS_DIR. With a scan open, its TractSeg output folder adds its tracts, and its NextBrain folder adds its labels.',
    // A TractSeg or NextBrain folder being added to the open scan (core/user-scan/add-folder.ts).
    adding: {
      tracts: (folder: string) => `Placing the tracts of ${folder} on your scan…`,
      nextbrain: (folder: string) => `Adding the NextBrain labels of ${folder} to your scan…`,
      // Beside the steps of an open scan still being processed.
      adds: 'This scan’s TractSeg output folder adds its tracts, and its NextBrain folder adds its labels.',
      choose: 'Add a folder…',
      stop: 'Cancel this folder',
    },
    dicom: {
      files: (files: number) => count(files, 'file', 'en'),
      listing: (files: number) => `Reading ${count(files, 'file', 'en')}…`,
      choose: 'Choose the T1-weighted series',
      check: 'Check that the series covers the whole head. Planum cannot confirm T1 weighting.',
      meta: (files: number, columns: number, rows: number) =>
        `${count(files, 'file', 'en')}, ${columns} × ${rows}`,
      open: 'Open series',
      back: 'Choose other files',
      converting: (series: string) => `Converting ${series}…`,
      stop: 'Cancel',
    },
    privacy: 'Processed on this device.',
    privacyBody: 'No files are uploaded or shared in links.',
    result: 'T1 processing',
    labels: {
      name: 'Segmentation',
      body: (cortical: number, structures: number) =>
        `Brainchop MindSnap labels ${cortical} Desikan-Killiany cortical regions and estimates volumes for ${structures} subcortical structures.`,
    },
    surfaces: {
      name: 'Cortical surfaces and registration',
      body: 'TopoFit fits the white and pial surfaces. Registration to fsaverage adds Destrieux, HCP-MMP, Julich-Brain and Schaefer.',
    },
    opens: {
      included: 'Included',
      ready: 'Ready',
      checking: 'Checking…',
      licence: 'Needs a FreeSurfer licence',
      webgpu: 'Needs WebGPU',
    },
    // Under the second part where the browser has no WebGPU.
    deviceBody: {
      labels:
        'This browser has none: the cortex is meshed from the labels, and no surface area is measured.',
    },
    // FreeSurfer's licence: TopoFit and the registration tools run under the reader's own.
    licence: {
      none: 'Without a licence, the cortex shows only Desikan-Killiany labels.',
      register: 'Get a free licence',
      choose: 'Choose license.txt…',
      checking: 'FreeSurfer is checking the licence…',
      refused:
        'FreeSurfer’s licence check did not accept this file. Choose the license.txt that FreeSurfer emailed you.',
      unchecked: 'The licence could not be checked. Check the connection, then choose it again.',
      loaded: 'FreeSurfer licence loaded and kept in this browser.',
      remove: 'Remove licence',
    },
    timeBody:
      'The first run downloads models and tools. Registration takes a few minutes on a recent laptop.',
    t1: 'T1-weighted MRI',
    t1Body:
      'Estimates only, without CSV export. Verify T1 contrast and whole-head coverage before opening.',
    subject: 'Subject folder',
    subjectBody:
      'Measurements from reconstructed files. Export one subject or a batch as CSV. No licence or WebGPU required.',
    limitsBody: `For research use only. Not for diagnosis. ${statisticsEn.unoutlined}`,
    file: (name: string, grid: string) => `${name} · ${grid}`,
    planes: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
    // The planes' accessible name, and the key under them, each entry once it is drawn.
    view: 'Three planes of your scan',
    key: {
      scan: 'Your scan as read',
      labels: 'MindSnap’s labels',
      subjectLabels: 'FreeSurfer’s labels',
      white: 'White surface',
      pial: 'Pial surface',
    },
    // A subject folder's first step.
    readSubject: 'Read the subject folder',
    steps: {
      reading: 'Read the file',
      segmenting: 'Segment the structures',
      outlining: 'Outline the lesion',
      fitting: 'Fit the cortical surfaces',
      registering: 'Register the cortex to fsaverage',
      building: 'Build the 3D view',
      lobules: 'Label the cerebellar lobules',
      measuring: 'Measure the folder',
    },
    side: { left: 'left hemisphere', right: 'right hemisphere' },
    // In the place of the fitting step's time, and under the steps, when the fit fails on this device.
    fitFailed: 'Did not run',
    fitFailedNote:
      'The surface fit stopped on this device’s graphics. The cortex is meshed from the labels instead, and no surface area is measured.',
    noWebGpu:
      'This browser has no WebGPU: the cortex is meshed from the labels, and no surface area is measured.',
    noLicence:
      'No FreeSurfer licence is loaded: the cortex is meshed from the labels, and no surface area is measured.',
    // A lesion's outline (features/scan/LesionReview.svelte): the chooser's switch, then the check.
    lesion: {
      ask: 'Outline an old stroke',
      askBody:
        'For a T1 scan with a chronic stroke, not a subject folder or a Planum archive. SynthStroke suggests an outline and you check it, or you give a mask file. The lesion becomes a structure of its own.',
      askWithoutGpu:
        'For a T1 scan with a chronic stroke, not a subject folder or a Planum archive. This browser has no WebGPU, so no outline is suggested: you give a mask file. The lesion becomes a structure of its own.',
      continues: 'You can close this window. It opens again when the outline is ready to check.',
      title: 'Check the lesion outline',
      // How the search ended, by SearchEnd (core/user-scan/lesion/review.ts).
      search: {
        found:
          'SynthStroke suggests this outline. Compare it with the scan on every plane before using it.',
        none: 'SynthStroke suggests no outline. This does not show that the brain has no lesion.',
        extent: 'SynthStroke’s outline covers too much of the brain to be used.',
        'no-webgpu': 'The scan was not searched for a lesion: this browser has no WebGPU.',
        download: 'The scan was not searched for a lesion: the model could not be downloaded.',
        checksum: 'The scan was not searched for a lesion: the model did not download intact.',
        failed:
          'The scan was not searched for a lesion: SynthStroke stopped on this device’s graphics.',
        stopped: 'The scan was not searched for a lesion: SynthStroke stopped responding.',
      },
      fromFile: (file: string) => `The outline in ${file}. Check that it lies on the lesion.`,
      reading: (file: string) => `Reading ${file}…`,
      refused: (file: string) => `${file} cannot be used.`,
      // By MaskProblem (core/user-scan/lesion/mask-file.ts).
      problems: {
        unread:
          'It cannot be read as one 3-D NIfTI or FreeSurfer volume in millimetres, with one orientation in its header.',
        empty: 'No voxel of it lies on this scan with a value above 0.5.',
        'off-brain':
          'Less than half of it lies in the brain. Choose a mask drawn on this scan’s own file.',
        extent: 'It covers too much of the brain for the rest to be labelled.',
      },
      plane: 'Plane',
      slider: {
        sagittal: 'Sagittal slice, left to right',
        coronal: 'Coronal slice, back to front',
        axial: 'Axial slice, bottom to top',
      },
      slice: (slice: number, slices: number) => `${slice} of ${slices}`,
      outline: (volume: string) => `Lesion outline, ${volume}`,
      none: 'No outline',
      limits: 'Limits of SynthStroke',
      limitsBody:
        'Outlines are suggested for chronic strokes only. SynthStroke can miss a recent stroke, a tumour or a cortical dysplasia, or outline the wrong area. Not for diagnosis.',
      again: 'Search again',
      use: 'Use this outline',
      file: 'Use a mask file…',
      ignore: 'Continue without an outline',
      save: 'Save the outline',
      saving: 'Saving…',
      saveFailed: 'The outline could not be saved.',
      correct: 'Correct the outline',
      correctBody:
        'Save the outline, edit it with your scan in a program such as ITK-SNAP, then open it as a mask file.',
    },
    progress: 'Processing your scan',
    elapsed: (time: string) => `${time} elapsed`,
    continues:
      'You can close this window. Processing continues, and the scan opens when it is ready.',
    continuesOpen:
      'Your scan is open. Destrieux, HCP-MMP, Julich-Brain and Schaefer follow when the registration ends.',
    // The same, of a scan that is not registered, and of a folder.
    continuesLobules: 'Your scan is open. Its cerebellar lobules follow.',
    continuesMeasures: 'The folder is open. Its statistics and coordinate spaces follow.',
    // Before the reason, when a file could not be opened.
    failed: (name: string) => `${name} could not be opened.`,
  },
  // The provenance sheet's note on the subject, with its cortical atlases' short names as a list.
  provenance: (atlases: string, ownTracts: boolean, nextbrain: boolean) =>
    `Your T1 scan, segmented in this browser: Brainchop MindSnap’s labels colour its surfaces and cuts. Not for diagnosis. It carries ${atlases}, with FreeSurfer’s subcortical structures${nextbrain ? ' and your folder’s NextBrain labels, whose positions are estimated from the atlas' : ''}; the tracts are ${ownTracts ? 'those of your TractSeg folder' : 'another subject’s'}.`,
  // The same note for a FreeSurfer subject's folder (core/user-scan/subject.ts).
  provenanceSubject: (atlases: string, ownTracts: boolean, nextbrain: boolean) =>
    `Your FreeSurfer subject, read in this browser: the surfaces and labels are drawn as the folder holds them. Not for diagnosis. It carries ${atlases}, with FreeSurfer’s subcortical structures${nextbrain ? ' and your folder’s NextBrain labels, whose positions are estimated from the atlas' : ''}; the tracts are ${ownTracts ? 'those of your TractSeg folder' : 'another subject’s'}.`,
  // The Anatomy tab's About this data, in the published brain's place: of a T1, then of a subject folder.
  about: {
    scan: {
      shows:
        'Your T1, labelled by Brainchop’s MindSnap: 68 Desikan-Killiany cortical regions and 32 subcortical structures on FreeSurfer’s conformed 1 mm grid. Where the browser has WebGPU and your FreeSurfer licence is loaded, TopoFit fits the white and pial surfaces. Their registration to fsaverage carries Destrieux, HCP-MMP, Julich-Brain and Schaefer onto the scan.',
      source:
        'The file you opened. Every step runs in this browser: the file is not uploaded or carried by a link.',
      caution: `The labels and surfaces are model estimates, not FreeSurfer’s reconstruction, and not clinically validated. Not for diagnosis. ${statisticsEn.unoutlined} ${statisticsEn.asymmetry}`,
    },
    subject: {
      shows:
        'Your FreeSurfer subject folder, drawn with the surfaces, labels and thickness it holds. The atlases it has no annotation for are read from fsaverage through its sphere.reg.',
      source:
        'Your own FreeSurfer or FastSurfer run, read in this browser. No segmentation model, TopoFit or FreeSurfer tool runs on it.',
      caution:
        'One individual: folds, sizes and asymmetries are not normative. The group atlases’ boundaries are projected estimates, not boundaries measured in this brain. Not for diagnosis.',
    },
    // After the three parts, on a scan whose NextBrain folder was added (core/user-scan/nextbrain/build.ts).
    nextbrain:
      'The NextBrain labels are those of your own folder: FreeSurfer fitted an atlas made from five donors to your scan. Borders inside the thalamus, hippocampus, amygdala, hypothalamus and brainstem come mostly from the atlas; a 1 mm T1 shows little of them. Planum cannot always recognise a folder made from another person’s scan. No volume is given for these regions. The substantia nigra’s two parts are drawn as one.',
    // The Tracts tab, of a scan whose TractSeg folder was added (core/user-scan/tracts/build.ts).
    tracts: {
      shows:
        'The bundles of your TractSeg folder that Planum names, drawn in your scan with its surfaces and its MRI sections. Colour is local orientation: red left–right, green front–back, blue up–down.',
      source:
        'Your own TractSeg run, read in this browser from TOM_trackings and bundle_segmentations. No tractography runs here, and the folder is not uploaded.',
      caution:
        'Bundles are reconstructions, not observed axons, and streamline counts are not axon counts. TractSeg writes them in its template’s frame: Planum places them on the scan by one rigid fit to the scan’s white-matter labels, and cannot tell a folder that belongs to another scan. Not for diagnosis.',
    },
  },
  // Under a deficit's findings and a circuit's clinical context, where a published brain is the reference.
  findingsNote:
    'Findings from other people, placed on your scan. They do not describe or predict a deficit in this person.',
  // What the default brain has and the scan lacks (world.ts `complete`), in the template's place.
  deficitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'profile maps' : 'profiles map'} structures your scan’s segmentation does not label, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  circuitsElsewhere: (count: number) =>
    `${count} more ${count === 1 ? 'circuit needs' : 'circuits need'} structures your scan’s segmentation does not label, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Streamlines: ${bundle}, on ${dataset} only; your scan has none.`,
  // A scan has no bundles, so a landmark only the default brain draws lacks one as any other does.
  tractMissesLandmarks: (bundle: string, dataset: string) =>
    `Streamlines: ${bundle}, on ${dataset} only; your scan has none.`,
  // Under a function's lesion checks, for those whose parcels the scan lacks (files.ts `scanDomains`).
  checksElsewhere: (count: number) =>
    `${count} lesion ${count === 1 ? 'check maps' : 'checks map'} regions your scan does not carry, and ${count === 1 ? 'is' : 'are'} on CDMD sub_013 only.`,
  // Overlay and Coordinate on a scan read its own space; each entry replaces the default's (space-wording.ts).
  space: 'This scan’s space',
  overlay: {
    intro:
      'Draw a statistical map or mask made in this scan’s space on this brain. The file is read on this computer and never sent.',
    caveat:
      'Read where its header places it in this scan’s space, with no registration. A map in a template, or from a session not aligned to this scan, lands in the wrong place.',
    clustersHint:
      'As nilearn’s get_clusters_table, in this scan’s scanner millimetres. Choose a peak to place it as a coordinate and see the regions around it.',
    caption: 'in the scan’s own space',
    outside: 'This map does not reach the brain; check that it is in this scan’s space.',
  },
  coordinate: {
    field: 'Scanner coordinate, mm',
    note: 'Scanner millimetres of this scan, as a NIfTI header or FreeSurfer’s scanner RAS gives them. Not MNI.',
    outside: 'This coordinate lies beyond the brain, so it is not placed.',
    reportTitle: 'Coordinate',
    entered: (point: string) => `${point} in this scan’s space`,
    caveat: 'A point of this scan’s own space, placed with no registration.',
  },
  // A FreeSurfer 8.2 folder adds MNI152NLin2009cAsym from its own warp (core/user-scan/mni.ts).
  spaceChoice: 'Space',
  template: {
    note: 'MNI152NLin2009cAsym millimetres, placed by this folder’s own SynthMorph registration (FreeSurfer 8.2’s), which Planum reads and does not run.',
    outside:
      'This coordinate lies beyond what the folder’s registration carries, so it is not placed.',
    caveat:
      'A template location placed on this brain by the folder’s own SynthMorph registration, which Planum reads and does not run: not this person’s own peak, nor what this brain does here.',
    overlayIntro:
      'Draw a statistical map or mask made in this scan’s space or in MNI152NLin2009cAsym on this brain. The file is read on this computer and never sent.',
    overlayCaveat:
      'A map in MNI152NLin2009cAsym carried onto this brain by the folder’s own SynthMorph registration, which Planum reads and does not run: its place on this person’s folds, not this person’s data.',
    provenance: (agreement: string) =>
      `From the folder’s own SynthMorph registration (FreeSurfer 8.2’s), which Planum reads and does not run. Its nodes land on the matching hemisphere at ${agreement}.`,
  },
  // Why the folder's warp was refused; the folder opens without the template.
  warp: {
    refused: (reason: string) =>
      `The folder’s SynthMorph warp to MNI152NLin2009cAsym is not read: ${reason}`,
    gzip: 'it is not a whole gzip file.',
    size: 'it is shorter or longer than its header states.',
    range: 'a displacement is not finite or is too large.',
    header: (field: string) => `its header’s ${field} is not FreeSurfer 8.2’s.`,
    crop: (voxels: string) =>
      `${voxels} voxels do not match FreeSurfer’s crop box on this folder’s grid.`,
    folded: (cells: string) => `it folds ${cells} cells of the grid.`,
    hemispheres: (share: string, mark: string) =>
      `its nodes land on the matching hemisphere at ${share}, under ${mark}.`,
  },
};

export const fr: typeof en = {
  open: 'Ouvrir votre IRM…',
  openAnother: 'Ouvrir une autre IRM…',
  openNote: 'Traitée sur cet appareil, jamais envoyée',
  processing: 'Afficher le traitement…',
  atlasesFollow: 'Destrieux, HCP-MMP, Julich-Brain et Schaefer suivent à la fin du recalage.',
  atlasesReady: 'Destrieux, HCP-MMP, Julich-Brain et Schaefer sont recalés.',
  registrationFailed: (cause: string) =>
    `Le cortex n’a pas pu être recalé. ${cause} Votre IRM garde Desikan-Killiany.`,
  registrationCancelled: 'Le recalage a été annulé. Votre IRM garde Desikan-Killiany.',
  registration: {
    exit: (tool: string, status: number, side: string) =>
      `${tool} s’est terminé avec le code ${status} sur l’${side}.`,
    memory: (tool: string, side: string) =>
      `Le navigateur a manqué de mémoire pour ${tool} sur l’${side}.`,
    download: (file: string) => `${file} n’a pas pu être téléchargé ; vérifiez la connexion.`,
    chunk:
      'Le code qui le recale n’a pas pu être téléchargé. Vérifiez la connexion, puis rechargez la page.',
    licence:
      'La vérification de licence de FreeSurfer a refusé la licence. Choisissez de nouveau license.txt dans Ouvrir votre IRM.',
    worker: (side: string) => `Le navigateur a arrêté le processus de l’${side}.`,
    scanWorker: 'Le navigateur a arrêté le processus qui traitait l’IRM.',
    fit: 'L’ajustement des surfaces s’est arrêté sur la carte graphique de cet appareil.',
    unexpected:
      'Une erreur inattendue l’en a empêché ; le détail figure dans la console du navigateur.',
  },
  registerAgain: 'Réessayer',
  lobulesFollow: 'Les lobules CerebNet suivent dans quelques secondes.',
  lobulesReady: 'Les lobules CerebNet sont prêts.',
  tractsReady: 'Les faisceaux de votre dossier TractSeg sont prêts.',
  showTracts: 'Afficher les faisceaux',
  nextbrainReady:
    'NextBrain est prêt sous Anatomie interne. Les positions sont estimées d’après l’atlas. Pas pour le diagnostic.',
  nextbrainBrief: 'De votre dossier ; positions estimées d’après l’atlas',
  spacesFollow: 'Les espaces de coordonnées de ce dossier suivent dans quelques secondes.',
  lobulesRefused: {
    'no-webgpu': 'Pas de lobules CerebNet : ce navigateur n’a pas WebGPU.',
    'field-of-view':
      'Pas de lobules CerebNet : le cervelet passe à moins de 5 mm du bord de l’IRM.',
    'no-cerebellum': 'Pas de lobules CerebNet : la segmentation n’étiquette aucun cervelet.',
    download: 'Pas de lobules CerebNet : le modèle n’a pas pu être téléchargé.',
    checksum: 'Pas de lobules CerebNet : le modèle n’a pas été téléchargé intact.',
    failed:
      'Pas de lobules CerebNet : CerebNet s’est arrêté sur la carte graphique de cet appareil.',
    stopped: 'Pas de lobules CerebNet : CerebNet a cessé de répondre.',
  },
  cancel: 'Annuler le traitement',
  cancelled: 'Traitement annulé.',
  statistics: 'Statistiques…',
  review: 'Consultez les avertissements dans Statistiques avant d’utiliser ces mesures.',
  statisticsFailed: (reason: string) => `Les statistiques n’ont pas pu être ouvertes. ${reason}`,
  note: 'Disparaît au rechargement de la page. Les liens ne la portent pas.',
  keptNote: 'Conservée dans ce navigateur. Les liens ne la portent pas.',
  keep: 'Conserver dans ce navigateur',
  keepNote:
    'Enregistre l’anatomie construite et l’IRM à 1\u202fmm. Toute personne utilisant ce navigateur peut ensuite les ouvrir.',
  keepReplaces: (name: string) => `Remplace l’IRM conservée actuellement, ${name}.`,
  keeping: 'Enregistrement…',
  remove: 'Retirer de ce navigateur',
  keptSize: (bytes: number) =>
    `L’anatomie construite et l’IRM à 1\u202fmm, ${megabytes(bytes, 'Mo', 'fr')}.`,
  keptElsewhere: (name: string, bytes: number) =>
    `L’IRM ${name} est conservée dans ce navigateur, ${megabytes(bytes, 'Mo', 'fr')}.`,
  cortex: {
    'no-webgpu': 'Son cortex est maillé à partir des étiquettes : ce navigateur n’a pas WebGPU.',
    'no-licence':
      'Son cortex est maillé à partir des étiquettes : aucune licence FreeSurfer n’était chargée.',
    'fit-failed':
      'Son cortex est maillé à partir des étiquettes : l’ajustement des surfaces n’a pas pu s’exécuter sur cet appareil.',
    subject:
      'Ses surfaces et ses étiquettes sont celles de FreeSurfer, lues dans le dossier du sujet.',
    archive: 'Ses fichiers ont été relus depuis une archive enregistrée par Planum.',
  },
  stages: {
    reading: 'Lecture de l’IRM…',
    segmenting: 'Segmentation…',
    outlining: 'Contour de la lésion…',
    fitting: 'Ajustement des surfaces corticales…',
    registering: 'Recalage du cortex…',
    building: 'Construction de la vue 3D…',
    lobules: 'Étiquetage des lobules cérébelleux…',
    measuring: 'Mesure du dossier…',
  },
  outlineWaits: 'Vérifiez le contour de la lésion pour continuer.',
  reasons: {
    device:
      'Ce navigateur n’a pas pu exécuter la segmentation. Un Chrome, Edge ou Safari récent sur un ordinateur convient le mieux.',
    download: 'Un modèle n’a pas pu être téléchargé. Vérifiez la connexion, puis rouvrez l’IRM.',
    input:
      'Brainchop n’a pas pu segmenter ce fichier. Il prend une IRM 3D pondérée en T1 d’une tête.',
    series: 'Ce fichier contient une série de volumes. Ouvrez une seule IRM 3D pondérée en T1.',
    mapIntent:
      'L’en-tête NIfTI indique une carte statistique ou une carte d’étiquettes. Choisissez une IRM 3D pondérée en T1.',
    placement:
      'Le qform et le sform de ce fichier placent l’IRM à deux positions. Enregistrez-le avec un seul et rouvrez-le.',
    segmentation:
      'La segmentation s’est arrêtée en cours de route. Réessayez, ou dans un autre navigateur.',
    mgh: 'Ce fichier n’est pas un volume MGH de FreeSurfer.',
    mghGzip:
      'Ce fichier .mgz n’a pas pu être décompressé. Il est peut-être tronqué, endommagé ou compressé en plusieurs parties, comme par bgzip. Dans ce dernier cas, décompressez-le et ouvrez-le de nouveau.',
    mghType:
      'Le type de voxel de ce volume FreeSurfer n’est pas de ceux dont une IRM est lue. mri_convert -odt float l’enregistre en flottants 32 bits.',
    mghGrid:
      'Ce volume FreeSurfer n’indique aucune orientation ni taille de voxel valide : il ne peut pas être placé.',
    dicomNone: 'Aucune image DICOM n’a été trouvée, et ce n’est pas un volume NIfTI ou FreeSurfer.',
    dicom: 'dcm2niix n’a pas pu convertir ces fichiers DICOM.',
    dicomVolumes:
      'Cette série se convertit en plusieurs volumes. Ouvrez une seule série 3D pondérée en T1.',
    batchVolumes:
      'Seuls les dossiers de sujet FreeSurfer ou FastSurfer sont mesurés dans un même tableau\u202f: les valeurs d’une IRM T1 sont des estimations. Choisissez les dossiers sans autres volumes, ou ouvrez une IRM T1 seule.',
    subjectFile: (file: string) =>
      `Ce sujet FreeSurfer n’a pas de ${file}. recon-all l’écrit avant de se terminer.`,
    subjectData: (file: string) =>
      `Les valeurs du fichier ${file} sont invalides. Vérifiez ce fichier avant de mesurer ce sujet.`,
    subjectAnnotations:
      'Un seul hémisphère utilise l’annotation issue des étiquettes DKT de FastSurfer. Vérifiez lh.aparc.annot et rh.aparc.annot et sélectionnez une paire cohérente.',
    subjectDuplicate: (file: string) =>
      `Plusieurs fichiers ont le même chemin (${file}). Choisissez un sujet à la fois ou donnez des noms distincts aux dossiers.`,
    subjectGrid:
      'Les volumes de ce sujet ne sont pas sur la grille conformée de FreeSurfer, 256³ voxels de 1 mm. Un sujet traité avec -hires n’est pas lu.',
    subject:
      'Vérifiez que les fichiers de surfaces, d’épaisseur et d’annotations du sujet ont des valeurs valides et les mêmes sommets.',
    subregionFile: (file: string) =>
      `Le fichier ${file} de ce sujet ne peut pas être lu comme un volume NIfTI.`,
    subregionGrid: (file: string) =>
      `Le fichier ${file} de ce sujet n’est pas sur la grille de son aparc+aseg.mgz.`,
    subregionLabels: (file: string) =>
      `Le fichier ${file} de ce sujet contient une étiquette que CerebNet n’écrit pas.`,
    zip: 'Cette archive ZIP ne peut pas être lue. Elle est peut-être endommagée, chiffrée ou découpée, contient 2 Go de fichiers ou plus, ou est compressée par une autre méthode que deflate.',
    archiveOld:
      'Cette archive a été enregistrée par une version antérieure de Planum, et il lui manque ce qu’il faut pour la rouvrir. Ouvrez de nouveau l’IRM, puis téléchargez une nouvelle archive depuis Statistiques.',
    archiveFile: (file: string) =>
      `Le fichier ${file} manque dans cette archive. Ouvrez le ZIP complet ou exportez de nouveau l’IRM.`,
    archiveChanged: (file: string) =>
      `Le fichier ${file} diffère de celui de l’export. Ouvrez le ZIP d’origine ou exportez de nouveau l’IRM.`,
    archiveAlone:
      'Une archive s’ouvre seule. Choisissez son fichier ZIP ou son dossier sans autre IRM, sujet ni archive.',
    tractScan:
      'Les faisceaux s’ajoutent à une IRM ouverte. Ouvrez d’abord l’IRM T1, puis choisissez son dossier TractSeg.',
    tractOnly:
      'Pendant le traitement de votre IRM, seul son dossier TractSeg ou NextBrain s’ajoute. Ouvrez une autre IRM une fois celle-ci prête.',
    tractAmbiguous:
      'Choisissez un seul dossier de résultats TractSeg contenant un exemplaire de chaque fichier de faisceau.',
    tractFolder:
      'Ce dossier TractSeg ne contient aucun des faisceaux que Planum dessine. Il lui faut bundle_segmentations et TOM_trackings avec des fichiers .tck ou .trk.',
    tractFile: (file: string) =>
      `Le fichier ${file} ne peut pas être lu. Les faisceaux se lisent dans des fichiers MRtrix .tck ou TrackVis .trk version 2, et les masques de faisceaux dans des fichiers NIfTI sur une même grille.`,
    tractFit:
      'Les masques de faisceaux de ce dossier TractSeg ne fixent pas de position sur l’IRM : ils ont du jeu dans sa substance blanche. Choisissez un dossier contenant tous les masques que TractSeg écrit dans bundle_segmentations.',
    nextbrainScan:
      'Les étiquettes NextBrain s’ajoutent à une IRM ouverte. Ouvrez d’abord l’IRM T1, puis choisissez son dossier NextBrain.',
    nextbrainAmbiguous:
      'Choisissez un seul dossier de sortie NextBrain, avec un exemplaire de chaque hémisphère et sans résultats TractSeg.',
    nextbrainFile: (file: string) =>
      `Ce dossier NextBrain n’a pas de fichier ${file}. mri_histo_atlas_segment_fireants de FreeSurfer l’écrit quand il traite les deux côtés.`,
    nextbrainRead: (file: string) =>
      `Le fichier ${file} de ce dossier NextBrain ne peut pas être lu ; il est peut-être tronqué ou endommagé.`,
    nextbrainLabels: (file: string) =>
      `Le fichier ${file} ne contient aucune étiquette, ou des étiquettes qui ne sont pas celles de NextBrain. Choisissez le dossier tel que FreeSurfer l’a écrit.`,
    nextbrainMatch:
      'Ce dossier NextBrain ne correspond pas à l’IRM ouverte : leurs structures profondes se recouvrent trop peu. Choisissez le dossier que FreeSurfer a produit à partir du fichier de cette IRM.',
    worker:
      'Le navigateur a arrêté le processus qui traitait l’IRM. Rouvrez l’IRM, ou dans un autre navigateur.',
    chunk:
      'Le code qui traite l’IRM n’a pas pu être téléchargé. Vérifiez la connexion, puis rechargez la page.',
    keptOld: (name: string) =>
      `L’IRM ${name}, conservée dans ce navigateur par une version antérieure de Planum, ne peut pas être ouverte et est retirée. Rouvrez l’IRM, puis conservez-la.`,
    keptFiles: (name: string) =>
      `L’IRM ${name}, conservée dans ce navigateur, ne peut pas être ouverte : le navigateur a effacé ou endommagé ses fichiers. Elle est retirée. Rouvrez l’IRM, puis conservez-la.`,
    keepFull: (name: string) =>
      `L’IRM ${name} n’a pas été conservée : le stockage de ce navigateur pour le site est plein.`,
    keepFailed: (name: string) => `Le navigateur n’a pas enregistré l’IRM ${name}.`,
    removeFailed: (name: string) =>
      `Le navigateur n’a pas retiré l’IRM ${name}. Elle est toujours conservée.`,
  },
  dialog: {
    title: 'Ouvrir votre IRM',
    working: 'Traitement de votre IRM',
    measuring: 'Mesure de vos IRM',
    measured: 'Mesures de vos IRM',
    drop: 'Déposez un fichier ou un dossier ici',
    dropping: 'Déposez le fichier ou le dossier pour l’ouvrir',
    choose: 'Choisir un fichier…',
    chooseFolder: 'Choisir un dossier…',
    inputs:
      'Une IRM T1 en NIfTI, MGH ou DICOM, un dossier de sujet FreeSurfer ou FastSurfer, ou une archive Planum.',
    more: 'Entrées et traitement',
    filesTitle: 'Fichiers',
    foldersTitle: 'Dossiers',
    accepts:
      'IRM T1 3D au format NIfTI (.nii, .nii.gz) ou MGH (.mgz, .mgh), fichiers DICOM ou archive Planum (.zip).',
    folders:
      'Série DICOM, sujet FreeSurfer ou FastSurfer, ou plusieurs sujets dans un SUBJECTS_DIR. Avec une IRM ouverte, son dossier de sortie TractSeg ajoute ses faisceaux, et son dossier NextBrain ses étiquettes.',
    adding: {
      tracts: (folder: string) => `Placement des faisceaux de ${folder} sur votre IRM…`,
      nextbrain: (folder: string) => `Ajout des étiquettes NextBrain de ${folder} à votre IRM…`,
      adds: 'Le dossier de sortie TractSeg de cette IRM ajoute ses faisceaux, et son dossier NextBrain ses étiquettes.',
      choose: 'Ajouter un dossier…',
      stop: 'Annuler ce dossier',
    },
    dicom: {
      files: (files: number) => count(files, 'file', 'fr'),
      listing: (files: number) => `Lecture de ${count(files, 'file', 'fr')}…`,
      choose: 'Choisissez la série pondérée en T1',
      check:
        'Vérifiez que la série couvre toute la tête. Planum ne peut pas confirmer la pondération en T1.',
      meta: (files: number, columns: number, rows: number) =>
        `${count(files, 'file', 'fr')}, ${columns} × ${rows}`,
      open: 'Ouvrir la série',
      back: 'Choisir d’autres fichiers',
      converting: (series: string) => `Conversion de ${series}…`,
      stop: 'Annuler',
    },
    privacy: 'Traitement local.',
    privacyBody: 'Aucun envoi de fichiers. Les liens ne contiennent pas l’IRM.',
    result: 'Traitement d’une IRM T1',
    labels: {
      name: 'Segmentation',
      body: (cortical: number, structures: number) =>
        `MindSnap de Brainchop estime le volume de ${structures} structures sous-corticales et délimite ${cortical} régions corticales de Desikan-Killiany.`,
    },
    surfaces: {
      name: 'Surfaces corticales et recalage',
      body: 'TopoFit ajuste les surfaces blanche et piale. Le recalage sur fsaverage ajoute les atlas Destrieux, HCP-MMP, Julich-Brain et Schaefer.',
    },
    opens: {
      included: 'Incluse',
      ready: 'Prêt',
      checking: 'Vérification…',
      licence: 'Demande une licence FreeSurfer',
      webgpu: 'Demande WebGPU',
    },
    deviceBody: {
      labels:
        'Ce navigateur n’en a pas : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    },
    licence: {
      none: 'Sans licence, le cortex affiche uniquement les étiquettes de Desikan-Killiany.',
      register: 'Obtenir une licence gratuite',
      choose: 'Choisir license.txt…',
      checking: 'FreeSurfer vérifie la licence…',
      refused:
        'La vérification de licence de FreeSurfer n’a pas accepté ce fichier. Choisissez le license.txt que FreeSurfer vous a envoyé par courriel.',
      unchecked:
        'La licence n’a pas pu être vérifiée. Vérifiez la connexion, puis choisissez-la de nouveau.',
      loaded: 'Licence FreeSurfer chargée et conservée dans ce navigateur.',
      remove: 'Retirer la licence',
    },
    timeBody:
      'Le premier traitement télécharge les modèles et les outils. Le recalage prend quelques minutes sur un ordinateur récent.',
    t1: 'IRM T1',
    t1Body:
      'Estimations uniquement, sans export CSV. Vérifiez la pondération en T1 et la couverture de toute la tête.',
    subject: 'Dossier de sujet',
    subjectBody:
      'Mesures calculées à partir des fichiers de reconstruction. Export CSV pour un ou plusieurs sujets. Aucune licence ni WebGPU requis.',
    limitsBody: `Pour la recherche uniquement. Pas pour le diagnostic. ${statisticsFr.unoutlined}`,
    file: (name: string, grid: string) => `${name} · ${grid}`,
    planes: { sagittal: 'Sagittal', coronal: 'Coronal', axial: 'Axial' },
    view: 'Trois plans de votre IRM',
    key: {
      scan: 'Votre IRM telle que lue',
      labels: 'Étiquettes de MindSnap',
      subjectLabels: 'Étiquettes de FreeSurfer',
      white: 'Surface blanche',
      pial: 'Surface piale',
    },
    readSubject: 'Lire le dossier du sujet',
    steps: {
      reading: 'Lire le fichier',
      segmenting: 'Segmenter les structures',
      outlining: 'Délimiter la lésion',
      fitting: 'Ajuster les surfaces corticales',
      registering: 'Recaler le cortex sur fsaverage',
      building: 'Construire la vue 3D',
      lobules: 'Étiqueter les lobules cérébelleux',
      measuring: 'Mesurer le dossier',
    },
    side: { left: 'hémisphère gauche', right: 'hémisphère droit' },
    fitFailed: 'Non exécuté',
    fitFailedNote:
      'L’ajustement des surfaces s’est arrêté sur la carte graphique de cet appareil. Le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    noWebGpu:
      'Ce navigateur n’a pas WebGPU : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    noLicence:
      'Aucune licence FreeSurfer n’est chargée : le cortex est maillé à partir des étiquettes, et aucune aire de surface n’est mesurée.',
    lesion: {
      ask: 'Délimiter un ancien AVC',
      askBody:
        'Pour une IRM T1 avec un AVC chronique, pas un dossier de sujet ni une archive Planum. SynthStroke propose un contour que vous vérifiez, ou vous donnez un fichier de masque. La lésion devient une structure à part.',
      askWithoutGpu:
        'Pour une IRM T1 avec un AVC chronique, pas un dossier de sujet ni une archive Planum. Ce navigateur n’a pas WebGPU, si bien qu’aucun contour n’est proposé\u202f: vous donnez un fichier de masque. La lésion devient une structure à part.',
      continues:
        'Vous pouvez fermer cette fenêtre. Elle s’ouvre de nouveau quand le contour est prêt à être vérifié.',
      title: 'Vérifier le contour de la lésion',
      search: {
        found:
          'SynthStroke propose ce contour. Comparez-le à l’IRM sur chaque plan avant de l’utiliser.',
        none: 'SynthStroke ne propose aucun contour. Cela ne montre pas que le cerveau est sans lésion.',
        extent:
          'Le contour de SynthStroke couvre une trop grande part du cerveau pour être utilisé.',
        'no-webgpu':
          'Aucune lésion n’a été recherchée sur l’IRM\u202f: ce navigateur n’a pas WebGPU.',
        download:
          'Aucune lésion n’a été recherchée sur l’IRM\u202f: le modèle n’a pas pu être téléchargé.',
        checksum:
          'Aucune lésion n’a été recherchée sur l’IRM\u202f: le téléchargement du modèle est endommagé.',
        failed:
          'Aucune lésion n’a été recherchée sur l’IRM\u202f: SynthStroke s’est arrêté sur le processeur graphique de cet appareil.',
        stopped: 'Aucune lésion n’a été recherchée sur l’IRM\u202f: SynthStroke ne répondait plus.',
      },
      fromFile: (file: string) =>
        `Le contour du fichier ${file}. Vérifiez qu’il se trouve sur la lésion.`,
      reading: (file: string) => `Lecture de ${file}…`,
      refused: (file: string) => `${file} ne peut pas être utilisé.`,
      problems: {
        unread:
          'Il ne peut pas être lu comme un seul volume 3D NIfTI ou FreeSurfer en millimètres, avec une seule orientation dans son en-tête.',
        empty: 'Aucun de ses voxels de valeur supérieure à 0,5 ne se trouve sur cette IRM.',
        'off-brain':
          'Moins de la moitié se trouve dans le cerveau. Choisissez un masque tracé sur le fichier de cette IRM.',
        extent: 'Il couvre une trop grande part du cerveau pour que le reste soit étiqueté.',
      },
      plane: 'Plan',
      slider: {
        sagittal: 'Coupe sagittale, de gauche à droite',
        coronal: 'Coupe coronale, d’arrière en avant',
        axial: 'Coupe axiale, de bas en haut',
      },
      slice: (slice: number, slices: number) => `${slice} sur ${slices}`,
      outline: (volume: string) => `Contour de la lésion, ${volume}`,
      none: 'Aucun contour',
      limits: 'Limites de SynthStroke',
      limitsBody:
        'Les contours ne sont proposés que pour les AVC chroniques. SynthStroke peut manquer un AVC récent, une tumeur ou une dysplasie corticale, ou délimiter la mauvaise zone. Pas pour le diagnostic.',
      again: 'Relancer la recherche',
      use: 'Utiliser ce contour',
      file: 'Utiliser un fichier de masque…',
      ignore: 'Continuer sans contour',
      save: 'Enregistrer le contour',
      saving: 'Enregistrement…',
      saveFailed: 'Le contour n’a pas pu être enregistré.',
      correct: 'Corriger le contour',
      correctBody:
        'Enregistrez le contour, modifiez-le avec votre IRM dans un logiciel comme ITK-SNAP, puis ouvrez-le comme fichier de masque.',
    },
    progress: 'Traitement de votre IRM',
    elapsed: (time: string) => `Temps écoulé : ${time}`,
    continues:
      'Vous pouvez fermer cette fenêtre. Le traitement continue, et l’IRM s’ouvre dès qu’elle est prête.',
    continuesOpen:
      'Votre IRM est ouverte. Destrieux, HCP-MMP, Julich-Brain et Schaefer suivent à la fin du recalage.',
    continuesLobules: 'Votre IRM est ouverte. Ses lobules cérébelleux suivent.',
    continuesMeasures:
      'Le dossier est ouvert. Ses statistiques et ses espaces de coordonnées suivent.',
    failed: (name: string) => `${name} n’a pas pu être ouvert.`,
  },
  provenance: (atlases: string, ownTracts: boolean, nextbrain: boolean) =>
    `Votre IRM T1, segmentée dans ce navigateur : les étiquettes de Brainchop MindSnap colorent ses surfaces et ses coupes. Pas pour le diagnostic. Elle porte ${atlases}, avec les structures sous-corticales de FreeSurfer${nextbrain ? ' et les étiquettes NextBrain de votre dossier, dont la position est estimée d’après l’atlas' : ''} ; les faisceaux sont ceux ${ownTracts ? 'de votre dossier TractSeg' : 'd’un autre sujet'}.`,
  provenanceSubject: (atlases: string, ownTracts: boolean, nextbrain: boolean) =>
    `Votre sujet FreeSurfer, lu dans ce navigateur : les surfaces et les étiquettes sont dessinées telles que le dossier les contient. Pas pour le diagnostic. Il porte ${atlases}, avec les structures sous-corticales de FreeSurfer${nextbrain ? ' et les étiquettes NextBrain de votre dossier, dont la position est estimée d’après l’atlas' : ''} ; les faisceaux sont ceux ${ownTracts ? 'de votre dossier TractSeg' : 'd’un autre sujet'}.`,
  about: {
    scan: {
      shows:
        'Votre IRM T1, étiquetée par MindSnap de Brainchop : 68 régions corticales de Desikan-Killiany et 32 structures sous-corticales sur la grille conforme de 1 mm de FreeSurfer. Si le navigateur a WebGPU et que votre licence FreeSurfer est chargée, TopoFit ajuste les surfaces blanche et piale. Leur recalage sur fsaverage reporte Destrieux, HCP-MMP, Julich-Brain et Schaefer sur l’IRM.',
      source:
        'Le fichier que vous avez ouvert. Chaque étape s’exécute dans ce navigateur : le fichier n’est ni téléversé ni porté par un lien.',
      caution: `Estimations de modèle, non la reconstruction de FreeSurfer. Sans validation clinique. Pas pour le diagnostic. ${statisticsFr.unoutlined} ${statisticsFr.asymmetry}`,
    },
    subject: {
      shows:
        'Votre dossier de sujet FreeSurfer, dessiné avec les surfaces, les étiquettes et l’épaisseur qu’il contient. Les atlas dont il n’a pas d’annotation sont lus sur fsaverage par son sphere.reg.',
      source:
        'Votre propre traitement FreeSurfer ou FastSurfer, lu dans ce navigateur. Aucun modèle de segmentation, ni TopoFit, ni outil FreeSurfer ne s’exécute dessus.',
      caution:
        'Un seul individu : ses plis, ses tailles et ses asymétries ne sont pas des normes. Les frontières des atlas de groupe sont des estimations projetées, et non des frontières mesurées dans ce cerveau. Pas pour le diagnostic.',
    },
    nextbrain:
      'Les étiquettes NextBrain sont celles de votre propre dossier : FreeSurfer a ajusté à votre IRM un atlas issu de cinq donneurs. Les frontières à l’intérieur du thalamus, de l’hippocampe, de l’amygdale, de l’hypothalamus et du tronc cérébral viennent surtout de l’atlas ; une IRM T1 à 1 mm en montre peu. Planum ne reconnaît pas toujours un dossier issu de l’IRM d’une autre personne. Aucun volume n’est donné pour ces régions. Les deux parties de la substance noire sont dessinées en une seule.',
    tracts: {
      shows:
        'Les faisceaux de votre dossier TractSeg que Planum nomme, dessinés dans votre IRM avec ses surfaces et ses coupes. La couleur est l’orientation locale : rouge gauche–droite, vert avant–arrière, bleu haut–bas.',
      source:
        'Votre propre traitement TractSeg, lu dans ce navigateur depuis TOM_trackings et bundle_segmentations. Aucune tractographie ne s’exécute ici, et le dossier n’est pas téléversé.',
      caution:
        'Les faisceaux sont des reconstructions, et non des axones observés, et les nombres de trajectoires ne sont pas des nombres d’axones. TractSeg les écrit dans le repère de son gabarit : Planum les place sur l’IRM par un seul ajustement rigide aux étiquettes de substance blanche de l’IRM, et ne peut pas reconnaître un dossier qui appartient à une autre IRM. Pas pour le diagnostic.',
    },
  },
  findingsNote:
    'Résultats obtenus chez d’autres personnes, placés sur votre IRM. Ils ne décrivent ni ne prédisent un déficit chez cette personne.',
  deficitsElsewhere: (count: number) =>
    `${count} ${count > 1 ? 'autres profils cartographient' : 'autre profil cartographie'} des structures que la segmentation de votre IRM n’étiquette pas, et ${count > 1 ? 'ne sont' : 'n’est'} que sur CDMD sub_013.`,
  circuitsElsewhere: (count: number) =>
    `${count} ${count > 1 ? 'autres parcours demandent' : 'autre parcours demande'} des structures que la segmentation de votre IRM n’étiquette pas, et ${count > 1 ? 'ne sont' : 'n’est'} que sur CDMD sub_013.`,
  tractElsewhere: (bundle: string, dataset: string) =>
    `Trajectoires : ${bundle}, sur ${dataset} seulement ; votre IRM n’en a pas.`,
  tractMissesLandmarks: (bundle: string, dataset: string) =>
    `Trajectoires : ${bundle}, sur ${dataset} seulement ; votre IRM n’en a pas.`,
  checksElsewhere: (count: number) =>
    `${count} ${count > 1 ? 'vérifications lésionnelles cartographient' : 'vérification lésionnelle cartographie'} des régions que votre IRM ne porte pas, et ${count > 1 ? 'ne sont' : 'n’est'} que sur CDMD sub_013.`,
  space: 'Espace de cette IRM',
  overlay: {
    intro:
      'Dessinez sur ce cerveau une carte statistique ou un masque fait dans l’espace de cette IRM. Le fichier est lu sur cet ordinateur et n’est jamais envoyé.',
    caveat:
      'Lue là où son en-tête la place dans l’espace de cette IRM, sans recalage. Une carte dans un gabarit, ou d’une séance non alignée sur cette IRM, tombe au mauvais endroit.',
    clustersHint:
      'Comme get_clusters_table de nilearn, en millimètres du scanner de cette IRM. Choisissez un pic pour le placer comme coordonnée et voir les régions qui l’entourent.',
    caption: 'dans l’espace de l’IRM',
    outside:
      'Cette carte n’atteint pas le cerveau ; vérifiez qu’elle est dans l’espace de cette IRM.',
  },
  coordinate: {
    field: 'Coordonnée du scanner, mm',
    note: 'Millimètres du scanner de cette IRM, tels qu’un en-tête NIfTI ou le « scanner RAS » de FreeSurfer les donne. Pas MNI.',
    outside: 'Cette coordonnée se trouve hors du cerveau ; elle n’est pas placée.',
    reportTitle: 'Coordonnée',
    entered: (point: string) => `${point} dans l’espace de cette IRM`,
    caveat: 'Un point de l’espace de cette IRM, placé sans recalage.',
  },
  spaceChoice: 'Espace',
  template: {
    note: 'Millimètres de MNI152NLin2009cAsym, placés par le recalage SynthMorph propre à ce dossier (celui de FreeSurfer 8.2), que Planum lit et n’exécute pas.',
    outside:
      'Cette coordonnée se trouve au-delà de ce que porte le recalage du dossier\u202f; elle n’est pas placée.',
    caveat:
      'Une position du gabarit placée sur ce cerveau par le recalage SynthMorph propre au dossier, que Planum lit et n’exécute pas\u202f: ni le pic propre à cette personne, ni ce que fait ce cerveau ici.',
    overlayIntro:
      'Dessinez sur ce cerveau une carte statistique ou un masque fait dans l’espace de cette IRM ou dans MNI152NLin2009cAsym. Le fichier est lu sur cet ordinateur et n’est jamais envoyé.',
    overlayCaveat:
      'Une carte dans MNI152NLin2009cAsym, portée sur ce cerveau par le recalage SynthMorph propre au dossier, que Planum lit et n’exécute pas\u202f: sa place sur les plis de cette personne, pas des données de cette personne.',
    provenance: (agreement: string) =>
      `Issu du recalage SynthMorph propre au dossier (celui de FreeSurfer 8.2), que Planum lit et n’exécute pas. Ses nœuds tombent dans l’hémisphère correspondant pour ${agreement}.`,
  },
  warp: {
    refused: (reason: string) =>
      `Le champ de déformation SynthMorph du dossier vers MNI152NLin2009cAsym n’est pas lu\u202f: ${reason}`,
    gzip: 'ce n’est pas un fichier gzip complet.',
    size: 'il est plus court ou plus long que ne l’indique son en-tête.',
    range: 'un déplacement n’est pas fini ou est trop grand.',
    header: (field: string) =>
      `le champ ${field} de son en-tête n’est pas celui de FreeSurfer 8.2.`,
    crop: (voxels: string) =>
      `${voxels} voxels ne correspondent pas à la boîte de recadrage de FreeSurfer sur la grille de ce dossier.`,
    folded: (cells: string) => `il replie ${cells} cellules de la grille.`,
    hemispheres: (share: string, mark: string) =>
      `ses nœuds tombent dans l’hémisphère correspondant pour ${share}, sous ${mark}.`,
  },
};
