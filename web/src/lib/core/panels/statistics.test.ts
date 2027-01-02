import { describe, expect, it } from 'vitest';
import evaluation from '../../../../../data/your-scan-evaluation.json';
import type { Region } from '../../types/index.ts';
import { en as scanEn, fr as scanFr } from '../i18n/areas/scan.ts';
import { en as statisticsEn, fr as statisticsFr } from '../i18n/areas/statistics.ts';
import { describeRegion, unknownRegion } from '../user-scan/mindsnap.ts';
import type { ScanStatistics } from '../user-scan/statistics.ts';
import { statisticsSheet, type StatisticsTable } from './statistics.ts';

const NNBSP = ' ';
const regions: Region[] = [
  { ...describeRegion(16), segmentation_volume_mm3: 20_586 },
  { ...describeRegion(10), segmentation_volume_mm3: 7412 },
  { ...describeRegion(49), segmentation_volume_mm3: 7390 },
  { ...describeRegion(17), segmentation_volume_mm3: 3517 },
  { ...describeRegion(2028), surface_area_mm2: 4321.4 },
  { ...describeRegion(1028), atlas: 'destrieux', surface_area_mm2: 99 },
  // The left medial wall: 5.0% of the left pial area below.
  { ...unknownRegion('left'), surface_area_mm2: 9500 },
];
const unregistered: ScanStatistics = {
  schema_version: 1,
  input: { file: 'sub-01_T1w.nii.gz', shape: [176, 256, 256], voxel_mm: [1, 1, 1.2] },
  white_to_cortex: 1.5,
  cortex: 'no-webgpu',
  seconds: { segmentation: 31.6, surfaces: null, registration: null, building: 4.2 },
  surfaces: null,
  unparcelled: null,
  thickness: null,
  registration: null,
  volumes: {},
  // A cortex meshed from the labels.
  quality: {
    contrast: { absent: 'meshed' },
    cnr: { absent: 'scan' },
    wm_snr: { absent: 'scan' },
    euler: { absent: 'meshed' },
    defects: { absent: 'meshed' },
  },
  surface_measures: null,
};
const registered: ScanStatistics = {
  ...unregistered,
  cortex: 'fitted',
  // The medial wall as MindSnap's labels left it on each surface.
  unparcelled: { left: 0.05, right: 0.06 },
  seconds: { segmentation: 31.6, surfaces: 7, registration: 131, building: 12 },
  surfaces: {
    left: { white_mm2: 80_123.4, pial_mm2: 190_000, vertices: 245_762 },
    right: { white_mm2: 81_000, pial_mm2: 191_500.6, vertices: 245_762 },
  },
  thickness: {
    hemispheres: { left: 2.486, right: 2.504 },
    regions: { 'desikan:right:28': [2.875, 0.61] },
  },
  registration: {
    left: { distance_error_percent: 19.27, folds: 0 },
    right: { distance_error_percent: 18.04, folds: 2 },
  },
};
const sheet = (statistics: ScanStatistics, lang: 'en' | 'fr' = 'en', listed = regions) =>
  statisticsSheet({ regions: listed, statistics, atlas: 'desikan', lang });
const texts = (table: StatisticsTable | null) =>
  table?.rows.map((row) => row.map(({ text }) => text));

describe('the Statistics sheet', () => {
  it('pairs each structure’s volumes by side, lists midline ones apart, and the pial areas of the atlas on screen', () => {
    const en = sheet(registered);
    expect(en.structures.columns).toEqual(['Structure', 'Left', 'Right']);
    expect(texts(en.structures)).toEqual([
      ['Thalamus', `7${NNBSP}412${NNBSP}mm³`, `7${NNBSP}390${NNBSP}mm³`],
      ['Hippocampus', `3${NNBSP}517${NNBSP}mm³`, ''],
    ]);
    expect(texts(en.midline)).toEqual([['Brainstem', `20${NNBSP}586${NNBSP}mm³`]]);
    expect(en.regions!.title).toBe('Desikan-Killiany regions (1)');
    expect(en.regions!.table.columns).toEqual(['Region', 'Side', 'Pial area', 'Thickness']);
    expect(texts(en.regions!.table)).toEqual([
      ['Superior frontal gyrus', 'Right', `4${NNBSP}321${NNBSP}mm²`, `2.88${NNBSP}mm`],
    ]);
    expect(texts(sheet(registered, 'fr').regions!.table)).toEqual([
      ['Gyrus frontal supérieur', 'Droite', `4${NNBSP}321${NNBSP}mm²`, `2,88${NNBSP}mm`],
    ]);
    // A region none of whose vertices was measured keeps its row, without a thickness.
    const unmeasured = { ...registered, thickness: { ...registered.thickness!, regions: {} } };
    expect(texts(sheet(unmeasured).regions!.table)![0]![3]).toBe('');
    expect(en.regions).not.toHaveProperty('note');
  });

  it('gives no measurement of an area projected over the hippocampus', () => {
    const area = { hemisphere: 'left', kind: 'cortex', atlas: 'hcp-mmp', surface_area_mm2: 663.1 };
    const listed = [
      { ...area, id: 'hcp-mmp:left:120', label: 'H · left', source_name: 'L_H_ROI' },
      { ...area, id: 'hcp-mmp:left:1', label: 'V1 · left', source_name: 'L_V1_ROI' },
    ] as Region[];
    const measured = {
      ...registered,
      thickness: {
        ...registered.thickness!,
        regions: { 'hcp-mmp:left:120': [2, 0.5], 'hcp-mmp:left:1': [2, 0.5] },
      },
    } as ScanStatistics;
    const { regions: shown } = statisticsSheet({
      regions: listed,
      statistics: measured,
      atlas: 'hcp-mmp',
      lang: 'en',
    });
    const [projected, visual] = texts(shown!.table)!;
    expect(projected!.slice(1)).toEqual(['Left', '', '']);
    expect(visual!.slice(1)).toEqual(['Left', `663${NNBSP}mm²`, `2.00${NNBSP}mm`]);
  });

  it('gives a subject folder’s structures aseg.stats’ corrected volumes to the tenth, and says which volumes it shows', () => {
    const counted = sheet(registered);
    const counts = `Voxel counts at 1${NNBSP}mm³, without the partial-volume correction of aseg.stats’ Volume_mm3.`;
    expect(counted.structuresNote).toBe(`${counts} ${statisticsEn.structuresAgreement}`);
    // A folder without norm.mgz: its labels are FreeSurfer's own.
    expect(sheet({ ...registered, cortex: 'subject' }).structuresNote).toBe(counts);
    const corrected: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      // The right thalamus has none: its row keeps the voxel count.
      partial_volumes: {
        'aseg:left:10': 7781.9,
        'aseg:left:17': 4672.4,
        'aseg:midline:16': 24_853.7,
      },
    };
    const en = sheet(corrected);
    expect(texts(en.structures)).toEqual([
      ['Thalamus', `7${NNBSP}781.9${NNBSP}mm³`, `7${NNBSP}390${NNBSP}mm³`],
      ['Hippocampus', `4${NNBSP}672.4${NNBSP}mm³`, ''],
    ]);
    expect(texts(en.midline)).toEqual([['Brainstem', `24${NNBSP}853.7${NNBSP}mm³`]]);
    expect(en.structuresNote).toBe(
      'Corrected for partial volume on norm.mgz, as FreeSurfer 8.2’s mri_segstats gives aseg.stats’ Volume_mm3.',
    );
    const fr = sheet(corrected, 'fr');
    expect(texts(fr.midline)).toEqual([['Tronc cérébral', `24${NNBSP}853,7${NNBSP}mm³`]]);
    expect(fr.structuresNote).toContain('Corrigés de l’effet de volume partiel');
  });

  it('cautions about the volumes that data/your-scan-evaluation.json shows to be off', () => {
    const { scans } = evaluation;
    type Scan = (typeof scans)[number];
    const volumes = (scan: Scan, name: keyof Scan['structures']) =>
      scan.structures[name] as [number, number];
    const smaller = (scan: Scan, name: keyof Scan['structures']) => {
      const [reference, route] = volumes(scan, name);
      return (1 - route / reference) * 100;
    };
    const median = (name: keyof Scan['structures']) =>
      scans.map((scan) => smaller(scan, name)).sort((a, b) => a - b)[(scans.length - 1) / 2]!;
    const shrunk = (name: 'Left-Caudate' | 'Right-Caudate') =>
      scans.filter((scan) => smaller(scan, name) > 25);
    const left = shrunk('Left-Caudate');
    const right = shrunk('Right-Caudate');
    const older = scans.filter(({ age }) => age >= 70);
    expect([left.length, right.length, older.length]).toEqual([4, 2, 9]);
    expect(left.every((scan) => older.includes(scan))).toBe(true);
    expect(right.every((scan) => left.includes(scan))).toBe(true);
    // Whether the left is smaller against the right than FreeSurfer has it.
    const asymmetry = (scan: Scan, name: 'Thalamus' | 'Putamen' | 'Caudate', of: 0 | 1) => {
      const [l, r] = [volumes(scan, `Left-${name}`)[of], volumes(scan, `Right-${name}`)[of]];
      return (l - r) / (l + r);
    };
    for (const name of ['Thalamus', 'Putamen', 'Caudate'] as const)
      expect(
        scans.filter((scan) => asymmetry(scan, name, 1) < asymmetry(scan, name, 0)),
        name,
      ).toHaveLength(20);
    for (const name of ['Accumbens-area', 'Hippocampus'] as const)
      for (const side of ['Left', 'Right'] as const)
        expect(median(`${side}-${name}`), `${side} ${name}`).toBeGreaterThan(5);
  });

  it('says a T1’s limits wherever they are due, without the results of our tests', () => {
    for (const [sheet, words] of [
      [statisticsEn, scanEn],
      [statisticsFr, scanFr],
    ] as const) {
      expect(sheet.lead(false)).toContain(sheet.unoutlined);
      expect(sheet.lead(true)).not.toContain(sheet.unoutlined);
      expect(sheet.structuresAgreement).toContain(sheet.asymmetry);
      expect(words.dialog.limitsBody).toContain(sheet.unoutlined);
      expect(words.about.scan.caution).toContain(`${sheet.unoutlined} ${sheet.asymmetry}`);
      expect(words.about.subject.caution).not.toContain(sheet.unoutlined);
      for (const said of [
        sheet.lead(false),
        sheet.structuresAgreement,
        words.dialog.limitsBody,
        words.dialog.lesion.limitsBody,
        words.about.scan.caution,
      ])
        expect(said).not.toMatch(/Dice|test|%|\b(13|21)\b/i);
    }
  });

  it('lists FreeSurfer’s global volumes it carries in aseg.stats’ order, each under its name there, a hemispheric one with its sides', () => {
    const subject: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      volumes: {
        EstimatedTotalIntraCranialVol: 1_654_070.7,
        lhCortexVol: 247_328.4,
        rhCortexVol: 245_580.5,
        CortexVol: 492_909,
        BrainSegVol: 1_507_133,
      },
      gray_volumes: { 'desikan:right:28': 11_046.6 },
    };
    const en = sheet(subject);
    expect(en.volumes!.columns).toEqual(['Measure', 'Volume']);
    const mm3 = (value: string) => `${value.replaceAll(',', NNBSP)}${NNBSP}mm³`;
    expect(en.volumes!.rows).toEqual([
      [
        { text: 'Brain segmentation, with ventricles and CSF', note: 'BrainSegVol' },
        { text: mm3('1,507,133') },
      ],
      [
        { text: 'Cortical grey matter', note: 'CortexVol' },
        {
          text: mm3('492,909'),
          note: `Left ${mm3('247,328')}, right ${mm3('245,581')}`,
        },
      ],
      [
        { text: 'Estimated intracranial volume', note: 'EstimatedTotalIntraCranialVol' },
        { text: mm3('1,654,071') },
      ],
    ]);
    expect(texts(sheet(subject, 'fr').volumes)![1]![0]).toBe('Substance grise corticale');
    // Where a region's GrayVol is given, the regions take a column for it.
    expect(en.regions!.table.columns).toEqual([
      'Region',
      'Side',
      'Pial area',
      'Thickness',
      'Volume',
    ]);
    expect(texts(en.regions!.table)![0]![4]).toBe(mm3('11,047'));
    expect(texts(sheet({ ...subject, gray_volumes: {} }).regions!.table)![0]![4]).toBe('');
    // A total without both of its sides stands alone.
    const { rhCortexVol: _right, ...oneSide } = subject.volumes!;
    expect(sheet({ ...subject, volumes: oneSide }).volumes!.rows[1]![1]).toEqual({
      text: mm3('492,909'),
    });
  });

  it('gives a subject’s regions aparc.stats’s NumVert under the name, SurfArea under the pial area and a MeanCurv column, the other curvature columns under it', () => {
    const columns = {
      NumVert: 1150,
      SurfArea: 853.21,
      MeanCurv: 0.1328,
      GausCurv: 0.0281,
      FoldInd: 12.84,
      CurvInd: 1.42,
    };
    const subject: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      surface_measures: { 'desikan:right:28': columns },
    };
    const en = sheet(subject);
    expect(en.regions!.table.columns).toEqual([
      'Region',
      'Side',
      'Pial area',
      'Thickness',
      'MeanCurv',
    ]);
    expect(en.regions!.table.rows[0]).toEqual([
      { text: 'Superior frontal gyrus', note: `1${NNBSP}150 vertices` },
      { text: 'Right' },
      { text: `4${NNBSP}321${NNBSP}mm²`, note: `White 853${NNBSP}mm²` },
      { text: `2.88${NNBSP}mm` },
      {
        text: `0.133${NNBSP}mm⁻¹`,
        note: `GausCurv\u00a00.028${NNBSP}mm⁻², FoldInd\u00a013, CurvInd\u00a01.4`,
      },
    ]);
    expect(sheet({ ...subject, folder_atlases: ['desikan'] }).regions!.table.rows[0]![3]).toEqual({
      text: `2.88${NNBSP}mm`,
      note: `ThickStd\u00a00.61${NNBSP}mm`,
    });
    expect(sheet(subject, 'fr').regions!.table.rows[0]![4]!.note).toBe(
      `GausCurv\u00a00,028${NNBSP}mm⁻²\u202f; FoldInd\u00a013\u202f; CurvInd\u00a01,4`,
    );
    // A scan gives the white surface's area alone: no vertex count and no curvature column.
    const scan = sheet({
      ...registered,
      surface_measures: { 'desikan:right:28': { SurfArea: 853.21 } },
    });
    expect(scan.regions!.table.columns).toEqual(['Region', 'Side', 'Pial area', 'Thickness']);
    expect(scan.regions!.table.rows[0]!.slice(0, 3)).toEqual([
      { text: 'Superior frontal gyrus' },
      { text: 'Right' },
      { text: `4${NNBSP}321${NNBSP}mm²`, note: `White 853${NNBSP}mm²` },
    ]);
  });

  it('shows no global volumes or regional ones of a scan that carries none', () => {
    const en = sheet({ ...registered, volumes: {}, gray_volumes: null });
    expect(en.volumes).toBeNull();
    expect(en.regions!.table.columns).not.toContain('Volume');
  });

  it('reads the input and leaves out the stages, surfaces, areas and checks that did not run', () => {
    const en = sheet(unregistered);
    expect(en.file).toBe('sub-01_T1w.nii.gz');
    // No break inside the shape or the voxel size.
    const x = ' × ';
    expect(en.input).toBe(`176${x}256${x}256 voxels of 1${x}1${x}1.2${NNBSP}mm`);
    expect(en.times).toEqual([
      { label: 'Reading and segmentation', value: `32${NNBSP}s` },
      { label: 'Building the 3D view', value: `4${NNBSP}s` },
    ]);
    // The cerebellar lobules, labelled after the scan opened, where they ran.
    const lobules = { ...registered, seconds: { ...registered.seconds, lobules: 5.4 } };
    expect(sheet(lobules).times.at(-1)).toEqual({
      label: 'Cerebellar lobules',
      value: `5${NNBSP}s`,
    });
    // Without TopoFit the cortex is the hemisphere's envelope, whose area is no pial area.
    expect([en.surfaces, en.regions, en.registration]).toEqual([null, null, null]);
    expect(en.outsideTested).toBe(false);
    // How the cortex was made is said whichever way it was.
    expect(en.cortex).toEqual({
      text: 'Meshed from the labels; this browser has no WebGPU',
      meshed: true,
    });
    expect(sheet({ ...unregistered, cortex: 'fit-failed' }).cortex).toEqual({
      text: 'Meshed from the labels; the surface fit did not run on this device',
      meshed: true,
    });
    expect(sheet(registered).cortex).toEqual({
      text: 'White and pial surfaces fitted by TopoFit',
      meshed: false,
    });
    expect(sheet(unregistered, 'fr').input).toBe(
      `176${x}256${x}256 voxels de 1${x}1${x}1,2${NNBSP}mm`,
    );
  });

  it('shows the scan’s own registration checks and flags folds', () => {
    const en = sheet(registered);
    expect(en.surfaces!.columns).toEqual(['Side', 'White', 'Pial', 'Mean thickness']);
    expect(texts(en.surfaces)).toEqual([
      ['Left', `80${NNBSP}123${NNBSP}mm²`, `190${NNBSP}000${NNBSP}mm²`, `2.49${NNBSP}mm`],
      ['Right', `81${NNBSP}000${NNBSP}mm²`, `191${NNBSP}501${NNBSP}mm²`, `2.50${NNBSP}mm`],
    ]);
    expect(en.registration!.rows[0]).toEqual([{ text: 'Left' }, { text: '19.3%' }, { text: '0' }]);
    expect(en.registration!.rows[1]![2]!.text).toBe('2');
    // The right hemisphere has two folds. Both test scans have none.
    expect(en.outsideTested).toBe(true);
    const fr = sheet(registered, 'fr').registration!.rows[0]![1]!;
    expect(fr).toEqual({
      text: `19,3${NNBSP}%`,
    });
  });

  it('says nothing above the measurements of a sound fit on voxels of 1.5 mm or less', () => {
    expect(sheet(registered).cautions).toEqual([]);
    expect(sheet(unregistered).cautions).toEqual([]);
    // The bounds as the sheet rounds them: 1.50 mm, 15.0% and a ratio of 1.15.
    const atBounds = {
      ...registered,
      input: { ...registered.input, voxel_mm: [1.504, 1, 1] },
      white_to_cortex: 1.146,
    };
    const wall = (area: number) => [
      ...regions,
      { ...unknownRegion('right'), surface_area_mm2: area },
    ];
    expect(sheet(atBounds, 'en', wall(191_500.6 * 0.1504)).cautions).toEqual([]);
  });

  it('says where the surfaces and the labels disagree, and that coarse voxels were not checked', () => {
    // 15.06% of the right pial surface carried no parcel of the segmentation, and one voxel side is
    // 1.506 mm. The regions are fsaverage's by now, and their medial wall is no part of it.
    const coarse = {
      ...registered,
      unparcelled: { left: 0.05, right: 0.1506 },
      input: { ...registered.input, voxel_mm: [1, 1.506, 1] },
    };
    const [disagreement, voxels] = sheet(coarse, 'en').cautions;
    expect(disagreement).toMatch(
      /^No Desikan-Killiany parcel was found on 15\.1% of the right pial surface\. /,
    );
    expect(disagreement).toContain('Do not rely on the areas.');
    expect(voxels).toMatch(/^Voxels over 1\.5 mm are coarse for this method/);
    // Both hemispheres, in French.
    const both = [
      ...regions.filter(({ kind }) => kind !== 'non-region'),
      { ...unknownRegion('left'), surface_area_mm2: 76_000 },
      { ...unknownRegion('right'), surface_area_mm2: 95_750.3 },
    ];
    const half = { ...coarse, unparcelled: { left: 0.4, right: 0.5 } };
    const fr = sheet(half, 'fr').cautions;
    // The regions' own unlabelled area does not make the caution.
    expect(sheet(registered, 'en', both).cautions).toEqual([]);
    expect(fr[0]).toContain(
      `sur 40,0${NNBSP}% de la surface piale gauche et 50,0${NNBSP}% de la surface piale droite.`,
    );
    expect(fr[1]).toMatch(/^Des voxels de plus de 1,5 mm/);
    // Without fitted surfaces there is no area to doubt.
    expect(sheet({ ...unregistered, input: coarse.input }, 'en', both).cautions).toEqual([voxels]);
  });

  it('says first that a file does not look T1-weighted, with or without fitted surfaces', () => {
    const [contrast, ...rest] = sheet({ ...unregistered, white_to_cortex: 1.144 }).cautions;
    expect(contrast).toMatch(
      /^White matter reads 1\.14 times as bright as the cortex in this file, less than on a T1-weighted scan\. /,
    );
    expect(contrast).toContain('Do not rely on the labels or the measurements.');
    expect(rest).toEqual([]);
    // Before the other cautions, in French.
    const coarse = {
      ...registered,
      input: { ...registered.input, voxel_mm: [2, 2, 2] },
      white_to_cortex: 0.9,
    };
    const fr = sheet(coarse, 'fr').cautions;
    expect(fr).toHaveLength(2);
    expect(fr[0]).toMatch(/^La substance blanche est 0,90 fois aussi claire que le cortex/);
    expect(fr[1]).toMatch(/^Des voxels de plus de/);
  });

  it('says last that the labels reach the edge of the field of view, in either language', () => {
    const cut = { ...registered, labels_at_edge: true, white_to_cortex: 1.1 };
    const [contrast, edge] = sheet(cut).cautions;
    expect(contrast).toMatch(/^White matter reads/);
    expect(edge).toBe(
      'MindSnap’s labels come close to the edge of the image, or of the 256 mm of it that is segmented. Check for missing anatomy before using volumes or areas.',
    );
    expect(sheet({ ...registered, labels_at_edge: true }, 'fr').cautions).toEqual([
      'Les étiquettes de MindSnap arrivent près du bord de l’image, ou des 256 mm qui en sont segmentés. Vérifiez que l’anatomie est complète avant d’utiliser les volumes ou les aires.',
    ]);
    expect(sheet({ ...registered, labels_at_edge: false }).cautions).toEqual([]);
  });

  it('gives no volume of a caudate that is mostly CSF, and says why, in either language', () => {
    const caudates: Region[] = [
      { ...describeRegion(11), segmentation_volume_mm3: 7413, mostly_csf: true },
      { ...describeRegion(50), segmentation_volume_mm3: 3821 },
    ];
    const scan: ScanStatistics = { ...registered, csf_caudate: true };
    const en = sheet(scan, 'en', caudates);
    expect(en.structures.rows).toEqual([
      [
        { text: 'Caudate nucleus' },
        { text: '', note: 'Mostly CSF' },
        { text: `3${NNBSP}821${NNBSP}mm³` },
      ],
    ]);
    expect(en.cautions).toEqual([
      'A caudate label lies mostly in cerebrospinal fluid, as can happen beside an enlarged ventricle. Its volume is not given.',
    ]);
    const fr = sheet(scan, 'fr', caudates);
    expect(fr.structures.rows[0]![1]).toEqual({ text: '', note: 'Surtout du LCR' });
    expect(fr.cautions).toEqual([
      'Une étiquette du noyau caudé se trouve surtout dans le liquide cérébro-spinal, ce qui peut arriver à côté d’un ventricule élargi. Son volume n’est pas donné.',
    ]);
  });

  it('says where the scan’s background may be hidden, in either language', () => {
    const hidden = { ...registered, labels_at_edge: true, background_hidden: true } as const;
    expect(sheet(hidden).cautions[1]).toMatch(
      /^The scan’s values are offset from 0, and the voxels/,
    );
    expect(sheet(hidden, 'fr').cautions[1]).toMatch(/^Les valeurs de l’IRM sont décalées de 0/);
  });

  it('says where a lesion’s outline comes from and how long it took, and cautions about it last', () => {
    const suggested = {
      ...registered,
      labels_at_edge: true,
      background_hidden: true,
      seconds: { ...registered.seconds, lesion: 9.4 },
      lesion: {
        from: 'suggestion',
        volumes_mm3: { left: 4120, right: 0 },
        filled: true,
        mirrored_in_lesion: 0.03,
      },
    } satisfies ScanStatistics;
    const masked = {
      ...suggested,
      lesion: { ...suggested.lesion, from: 'file', file: 'lesion_mask.nii.gz', filled: false },
    } satisfies ScanStatistics;
    const en = sheet(suggested);
    expect(en.lesion).toBe('Suggested by SynthStroke and accepted');
    expect(sheet(suggested, 'fr').lesion).toBe('Proposé par SynthStroke et accepté');
    expect(sheet(masked).lesion).toBe('Mask file lesion_mask.nii.gz');
    expect(sheet(masked, 'fr').lesion).toBe('Fichier de masque lesion_mask.nii.gz');
    expect(sheet(registered).lesion).toBeNull();
    expect(en.times.slice(0, 3)).toEqual([
      { label: 'Reading and segmentation', value: `32${NNBSP}s` },
      { label: 'Lesion outline', value: `9${NNBSP}s` },
      { label: 'Cortical surfaces', value: `7${NNBSP}s` },
    ]);
    expect(sheet(registered).times.map(({ label }) => label)).not.toContain('Lesion outline');
    // After those of the field of view and the background.
    expect(en.cautions).toHaveLength(3);
    expect(en.cautions[2]).toMatch(/^The outlined lesion is left out .* 10\u202fmm of it\. /);
    expect(en.cautions[2]).toContain('filled with tissue mirrored from the other hemisphere');
    expect(sheet(masked).cautions[2]).toContain('It was not filled');
    expect(sheet(masked, 'fr').cautions[2]).toContain('Elle n’a pas été remplie');
  });

  it('leaves the mean thickness of a hemisphere with none measured empty', () => {
    const unmeasured = {
      ...registered,
      thickness: { ...registered.thickness!, hemispheres: { left: null, right: 2.504 } },
    };
    expect(texts(sheet(unmeasured).surfaces)!.map((row) => row[3])).toEqual(['', `2.50${NNBSP}mm`]);
  });

  it('a FreeSurfer subject says whose surfaces it has, and takes no caution meant for MindSnap or TopoFit', () => {
    // A subject whose figures would caution a segmented scan on all three counts.
    const subject: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      input: { ...registered.input, voxel_mm: [2, 2, 2], freesurfer: '8.2.0' },
      white_to_cortex: 0.9,
      seconds: { segmentation: null, surfaces: null, registration: null, building: 6.4 },
      registration: null,
    };
    const both = [...regions, { ...unknownRegion('right'), surface_area_mm2: 60_000 }];
    subject.unparcelled = { left: 0.05, right: 0.31 };
    expect(sheet({ ...subject, cortex: 'fitted' }, 'en', both).cautions).toHaveLength(3);
    const en = sheet(subject, 'en', both);
    expect(en.cautions).toEqual([]);
    expect(en.cortex).toEqual({
      text: 'White and pial surfaces from the subject folder',
      meshed: false,
    });
    expect(sheet(subject, 'fr').cortex.text).toBe('Surfaces blanche et piale du dossier du sujet');
    expect(en.times).toEqual([{ label: 'Building the 3D view', value: `6${NNBSP}s` }]);
    expect(en.registration).toBeNull();
    expect(en.outsideTested).toBe(false);
    expect(texts(en.surfaces)).toHaveLength(2);
  });

  it('distinguishes DKT mapping from native annotations and names the thickness method', () => {
    const subject: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      registration: null,
      input: {
        ...registered.input,
        freesurfer: '8.2.0',
        fastsurfer: true,
        desikan_mapped: true,
        cortex_labels: false,
      },
    };
    const shown = sheet(subject);
    expect(shown.software).toBe('FastSurfer');
    expect(shown.cautions).toEqual([
      expect.stringContaining('DKT'),
      expect.stringContaining('positive thickness'),
    ]);
    expect(sheet(subject, 'fr').cautions).toEqual([
      expect.stringContaining('DKT'),
      expect.stringContaining('épaisseur positive'),
    ]);
  });

  it('says of a subject folder an earlier FreeSurfer wrote, or one it does not name, how it is measured and what it leaves out', () => {
    const subject: ScanStatistics = {
      ...registered,
      cortex: 'subject',
      registration: null,
      input: { ...registered.input, freesurfer: '5.2.0' },
    };
    expect(sheet(subject).cautions).toEqual([
      'FreeSurfer 5.2.0 wrote this folder. Planum measures it as FreeSurfer 8.2 does, so the folder’s own stats files may differ. Cortical and total grey matter and the curvature columns are left out: FreeSurfer 8.2 measures them otherwise than FreeSurfer 5.2 did, the one earlier version tested.',
    ]);
    // A build stamp that names no version, and an archive saved before Planum read the stamp.
    const unnamed = { ...subject, input: { ...subject.input, freesurfer: null } };
    expect(sheet(unnamed, 'fr').cautions).toEqual([
      `Ce dossier ne nomme pas la version de FreeSurfer qui l’a produit. Planum le mesure comme FreeSurfer 8.2, si bien que les fichiers stats du dossier peuvent différer. La substance grise corticale et totale et les colonnes de courbure sont omises${NNBSP}: FreeSurfer 8.2 les mesure autrement que FreeSurfer 5.2, la seule version antérieure testée.`,
    ]);
    expect(sheet({ ...subject, input: registered.input }).cautions[0]).toMatch(
      /^This folder does not name the FreeSurfer that wrote it\. /,
    );
    for (const freesurfer of ['8.2.0', '10.0.1'])
      expect(sheet({ ...subject, input: { ...subject.input, freesurfer } }).cautions).toEqual([]);
  });

  it('keeps the development scans’ agreement out of individual results', () => {
    expect(sheet(registered)).not.toHaveProperty('agreement');
  });
});

describe('the Statistics sheet’s quality measures', () => {
  const quality: NonNullable<ScanStatistics['quality']> = {
    contrast: {
      hemispheres: { left: 19.174196, right: 18.713188 },
      regions: { 'desikan:right:28': [17.1, 6.2] },
    },
    cnr: {
      left: { gray_white: 1.945746, gray_csf: 0.830287 },
      right: { gray_white: 1.848964, gray_csf: 0.890973 },
    },
    wm_snr: { snr: 37.575603, mean: 107.769875, sd: 2.868081, voxels: 53_601 },
    euler: { left: -24, right: -22 },
    defects: { left: 18, right: 17 },
  };
  const subject: ScanStatistics = { ...registered, cortex: 'subject', quality };

  it('gives each hemisphere’s measure over the name of FreeSurfer’s file or tool, and the SNR apart', () => {
    const en = sheet(subject).quality!;
    expect(en.table!.columns).toEqual(['Measure', 'Left', 'Right']);
    expect(
      en.table!.rows.map((row) => row.map(({ text, note }) => (note ? `${text} | ${note}` : text))),
    ).toEqual([
      ['Grey–white contrast | pctsurfcon', '19.17%', '18.71%'],
      ['Grey/white CNR | mri_cnr', '1.95', '1.85'],
      ['Grey/CSF CNR | mri_cnr', '0.83', '0.89'],
      ['Euler number | orig.nofix', '−24', '−22'],
      ['Topological defects | defect_labels', '18', '17'],
    ]);
    expect(en.snr).toBe('37.58');
    expect(en.absent).toEqual([]);
    expect(en.note).toBe(
      'As FreeSurfer 8.2 defines them, read or computed from the folder’s files. The CSV gives each Desikan-Killiany region’s contrast.',
    );
    expect(sheet(subject, 'fr').quality!.snr).toBe('37,58');
  });

  it('says once why the measures of one reason are absent, naming them', () => {
    const fitted = sheet({
      ...registered,
      quality: { ...quality, euler: { absent: 'template' }, defects: { absent: 'template' } },
    }).quality!;
    expect(texts(fitted.table)!.map(([name]) => name)).toEqual([
      'Grey–white contrast',
      'Grey/white CNR',
      'Grey/CSF CNR',
    ]);
    expect(fitted.absent).toEqual([
      'Euler number and topological defects: TopoFit deforms a template whose topology is fixed, so its surfaces have no defects to correct.',
    ]);
    // A scan processed here gives the contrast alone.
    const scan = sheet({
      ...registered,
      quality: {
        ...quality,
        cnr: { absent: 'scan' },
        wm_snr: { absent: 'scan' },
        euler: { absent: 'template' },
        defects: { absent: 'template' },
      },
    }).quality!;
    expect(texts(scan.table)!.map(([name]) => name)).toEqual(['Grey–white contrast']);
    expect(scan.snr).toBeNull();
    expect(scan.absent[0]).toBe(
      'Contrast-to-noise ratios and white-matter SNR: not given for a scan processed in this browser.',
    );
    // A scan has no CSV to give each region's contrast.
    expect(scan.note).toBe(
      'As FreeSurfer 8.2 defines them, computed on your scan’s intensities and TopoFit’s surfaces.',
    );
    const meshed = sheet({
      ...unregistered,
      quality: {
        contrast: { absent: 'meshed' },
        cnr: { absent: 'scan' },
        wm_snr: { absent: 'scan' },
        euler: { absent: 'meshed' },
        defects: { absent: 'meshed' },
      },
    }).quality!;
    expect(meshed.table).toBeNull();
    expect(meshed.absent).toHaveLength(2);
    expect(meshed.absent[0]).toMatch(
      /^Grey–white contrast, Euler number and topological defects: the cortex was meshed/,
    );
    // Nothing measured, so nothing to say what it was measured on.
    expect(meshed.note).toBeNull();
    const missing = sheet(
      {
        ...subject,
        quality: { ...quality, wm_snr: { missing: 'mri/norm.mgz' } },
      },
      'fr',
    ).quality!;
    expect(missing.snr).toBeNull();
    expect(missing.absent).toEqual([
      `RSB de la substance blanche${NNBSP}: le dossier n’a pas de fichier mri/norm.mgz.`,
    ]);
  });
});
