import assert from 'node:assert/strict';
import { test } from 'vitest';
import type { Language, Manifest, Region } from '../../types/index.ts';
import { DESIKAN_LOBES } from './desikan-labels.ts';
import { beneathCortex, labelOf as labelOfRegion } from './labels.ts';
import { NEXTBRAIN_LABELS_FR } from './nextbrain-labels.fr.ts';
import { anatomies, asRegion, readModel } from './test-support.ts';

const published = anatomies.default;

const labelOf = (fields: object, lang?: Language) => labelOfRegion(asRegion(fields), lang)!;

const region = (over: object) => ({ kind: 'cortex', hemisphere: 'left', ...over });

test('Destrieux source names expand to their published anatomical names', () => {
  const cases = {
    'G_front_inf-Opercular': 'Opercular part of the inferior frontal gyrus',
    S_calcarine: 'Calcarine sulcus',
    Pole_temporal: 'Temporal pole',
    'G_temp_sup-G_T_transv': 'Transverse temporal gyrus (Heschl)',
    'G_oc-temp_lat-fusifor': 'Lateral occipitotemporal (fusiform) gyrus',
  };
  for (const [source_name, name] of Object.entries(cases)) {
    assert.equal(labelOf(region({ atlas: 'destrieux', source_name })).name, name);
  }
});

test('Destrieux regions carry a lobe as their navigation group', () => {
  const lobe = (source_name: string) => labelOf(region({ atlas: 'destrieux', source_name })).group;
  assert.equal(lobe('G_front_sup'), 'Frontal');
  assert.equal(lobe('G_precuneus'), 'Parietal');
  assert.equal(lobe('S_calcarine'), 'Occipital');
  assert.equal(lobe('G_insular_short'), 'Insula');
  assert.equal(lobe('G_and_S_cingul-Ant'), 'Cingulate');
});

test('common abbreviations are carried as aliases, not guessed at', () => {
  const stg = labelOf(region({ atlas: 'destrieux', source_name: 'G_temp_sup-Lateral' }));
  assert.ok(stg.aliases.includes('STG'));
  const heschl = labelOf(region({ atlas: 'destrieux', source_name: 'G_temp_sup-G_T_transv' }));
  assert.ok(heschl.aliases.includes('Heschl'));
});

test('HCP-MMP names are cleaned mechanically, never invented', () => {
  const v1 = labelOf(region({ atlas: 'hcp-mmp', source_name: 'L_V1_ROI' }));
  assert.equal(v1.code, 'V1');
  assert.equal(v1.name, 'V1');
  const odd = labelOf(region({ atlas: 'hcp-mmp', source_name: 'R_9-46d_ROI' }));
  assert.equal(odd.code, '9-46d');
});

test('HCP-MMP groups are alphabetical buckets, including one for numeric codes', () => {
  const group = (source_name: string) => labelOf(region({ atlas: 'hcp-mmp', source_name })).group;
  assert.equal(group('L_V1_ROI'), 'V–Z');
  assert.equal(group('L_A1_ROI'), 'A–C');
  assert.equal(group('L_55b_ROI'), '0–9');
  assert.equal(group('L_p24_ROI'), 'P–R');
});

test('subcortical structures get readable names and an anatomical system', () => {
  const put = labelOf(region({ atlas: 'aseg', kind: 'structure', source_name: 'Left-Putamen' }));
  assert.equal(put.name, 'Putamen');
  assert.equal(put.group, 'Basal ganglia');
  const cc = labelOf(
    region({ atlas: 'aseg', kind: 'structure', hemisphere: 'midline', source_name: 'CC_Anterior' }),
  );
  assert.equal(cc.name, 'Corpus callosum, anterior');
  assert.equal(cc.group, 'Corpus callosum');
});

test('unlabelled cortex is named plainly rather than left blank', () => {
  const wall = labelOf(region({ atlas: 'destrieux', kind: 'non-region', source_name: 'Unknown' }));
  assert.equal(wall.name, 'Unlabelled');
  assert.equal(wall.group, 'Unlabelled');
});

test('every region in the published manifest resolves to a name and a group', () => {
  const manifest = readModel<Manifest>(`${published}/manifest.json`);
  const unresolved: (string | undefined)[] = [];
  for (const r of manifest.regions) {
    const label = labelOfRegion(r);
    if (!label?.name?.trim() || !label?.group?.trim()) unresolved.push(r.source_name);
  }
  assert.deepEqual(unresolved, [], `${unresolved.length} region(s) without a label`);
  // Not a fixed total: the published catalogue changes with the subject and with
  // whether the optional warp ran, so a pinned number would only ever report
  // that. What must hold is that nothing was truncated — every count the
  // manifest publishes is met by the regions that actually arrived.
  for (const atlas of manifest.atlases) {
    const published = manifest.regions.filter((r) => r.atlas === atlas.id && r.kind === 'cortex');
    assert.equal(published.length, atlas.region_count, atlas.id);
  }
  for (const level of manifest.detail_levels) {
    // A level also draws the teaching units that continue its own below its coverage.
    const published = manifest.regions.filter(
      (r) =>
        (r.atlas === level.id || r.also_drawn_in?.includes(level.id)) && r.kind === 'structure',
    );
    assert.equal(published.length, level.region_count, level.id);
  }
});

test('NextBrain names are read from the published table, never invented, and begin with a capital', () => {
  const region = {
    kind: 'tissue-region',
    atlas: 'nextbrain',
    hemisphere: 'left',
    source_label_id: 48,
    source_name: 'head_of_caudate',
    source_published_name: 'Left-head_of_caudate',
  };
  const label = labelOf(region);
  assert.equal(label.name, 'Head of caudate');
  assert.equal(label.code, null);
  assert.equal(label.group, 'Basal ganglia');
});

test('NextBrain names the supraoptic decussation and keeps its source spelling searchable', () => {
  for (const source_label_id of [209, 10209]) {
    const source_name = 'supraoptic_dicussation';
    const region = { atlas: 'nextbrain', kind: 'tissue-region', source_label_id, source_name };
    const label = labelOf(region);
    assert.equal(label.name, 'Supraoptic decussation');
    assert.ok(label.aliases.includes('Supraoptic dicussation'));
    assert.equal(labelOf(region, 'fr').name, 'Décussation supra-optique');
  }
});

test('NextBrain names the habenulo-interpeduncular tract and keeps its source spelling', () => {
  for (const source_label_id of [412, 10412]) {
    const source_name = 'fasciculus_retroflexus_(habenuno-interpeduncular_tract)';
    const region = { atlas: 'nextbrain', kind: 'tissue-region', source_label_id, source_name };
    const label = labelOf(region);
    assert.equal(label.name, 'Fasciculus retroflexus (habenulo-interpeduncular tract)');
    assert.ok(label.aliases.includes('Fasciculus retroflexus (habenuno-interpeduncular tract)'));
    assert.equal(labelOf(region, 'fr').name, 'Fascicule rétroflexe');
  }
});

test('NextBrain’s abbreviations are capitals, and only whole words of them', () => {
  const english = (source_label_id: number, source_name: string) =>
    labelOf({ atlas: 'nextbrain', kind: 'structure', source_label_id, source_name }).name;
  assert.equal(english(379, 'stratum_oriens_of_caudal_ca1'), 'Stratum oriens of caudal CA1');
  assert.equal(english(379, 'medial_portion_of_sth'), 'Medial portion of STH');
  // The caudal ventrolateral nucleus is not VL with a letter after it.
  assert.equal(english(350, 'dorsal_subdivision_of_vlc'), 'Dorsal subdivision of vlc');
});

test('NextBrain spells the densocellular division correctly and preserves the source alias', () => {
  for (const source_label_id of [379, 10379]) {
    const source_name = 'densocelllular_(paralamellar)_division_of_md';
    const region = { atlas: 'nextbrain', kind: 'structure', source_label_id, source_name };
    const label = labelOf(region);
    assert.equal(label.name, 'Densocellular (paralamellar) division of MD');
    assert.ok(label.aliases.includes('Densocelllular (paralamellar) division of md'));
    assert.equal(
      labelOf(region, 'fr').name,
      'Division densocellulaire (paralamellaire) du noyau médiodorsal',
    );
  }
});

test('NextBrain’s Desikan-Killiany cortex, published run together, is written out', () => {
  const cortex = (source_name: string, source_label_id: number) =>
    labelOf({
      kind: 'tissue-region',
      atlas: 'nextbrain',
      hemisphere: 'left',
      source_label_id,
      source_name,
    })!;
  assert.equal(cortex('caudalanteriorcingulate', 2002).name, 'Caudal anterior cingulate cortex');
  assert.equal(cortex('bankssts', 2001).name, 'Banks of the superior temporal sulcus');
  const opercular = cortex('parsopercularis', 2018);
  assert.equal(opercular.name, 'Opercular part of the inferior frontal gyrus');
  assert.deepEqual(opercular.aliases, ['pars opercularis']);
});

test('every published NextBrain region has a French name', () => {
  const unnamed = ['cdmd', 'mni152']
    .flatMap((anatomy) => readModel<Manifest>(`${anatomy}/manifest.json`).regions)
    .filter((region) => region.atlas === 'nextbrain' && !NEXTBRAIN_LABELS_FR[region.source_name!])
    .map((region) => region.source_name);
  assert.deepEqual([...new Set(unnamed)], []);
});

test('a NextBrain name without a French entry keeps its published English', () => {
  const region = {
    kind: 'tissue-region',
    atlas: 'nextbrain',
    hemisphere: 'right',
    source_label_id: 10444,
    source_name: 'unlisted_nucleus',
  };
  assert.equal(labelOf(region, 'fr').name, labelOf(region, 'en').name);
});

const whiteMatter = (source_name: string) => ({
  kind: 'tissue-region',
  atlas: 'wmparc',
  hemisphere: 'left',
  source_name,
});

test('gyral white matter is named for its Desikan gyrus and grouped by lobe', () => {
  const precentral = labelOf(whiteMatter('precentral'));
  assert.equal(precentral.name, 'White matter of the precentral gyrus');
  assert.equal(precentral.group, 'Frontal white matter');
  const insula = labelOf(whiteMatter('insula'), 'fr');
  assert.equal(insula.name, 'Substance blanche de l’insula');
  assert.equal(insula.group, 'Substance blanche insulaire');
});

test('gyral white matter takes the lobe of its Desikan-Killiany gyrus in both languages', () => {
  const groups: Record<string, [en: string, fr: string]> = {
    Frontal: ['Frontal white matter', 'Substance blanche frontale'],
    Central: ['Central white matter', 'Substance blanche centrale'],
    Parietal: ['Parietal white matter', 'Substance blanche pariétale'],
    Temporal: ['Temporal white matter', 'Substance blanche temporale'],
    Occipital: ['Occipital white matter', 'Substance blanche occipitale'],
    Cingulate: ['Cingulate white matter', 'Substance blanche cingulaire'],
    Limbic: ['Limbic white matter', 'Substance blanche limbique'],
    Insula: ['Insular white matter', 'Substance blanche insulaire'],
  };
  for (const [gyrus, lobe] of Object.entries(DESIKAN_LOBES)) {
    const [en, fr] = groups[lobe]!;
    assert.equal(labelOf(whiteMatter(gyrus)).group, en, gyrus);
    assert.equal(labelOf(whiteMatter(gyrus), 'fr').group, fr, gyrus);
  }
});

test('the precentral and postcentral cortex answer to M1 and S1 in both languages, their white matter not', () => {
  for (const lang of ['en', 'fr'] as const) {
    for (const [source_name, area, source_label_id] of [
      ['precentral', 'M1', 2024],
      ['postcentral', 'S1', 2022],
    ] as const) {
      for (const atlas of ['desikan', 'nextbrain']) {
        const cortex = labelOf(region({ atlas, source_name, source_label_id }), lang);
        assert.ok(cortex.aliases.includes(area), `${atlas} ${source_name} ${lang}`);
      }
      assert.ok(!labelOf(whiteMatter(source_name), lang).aliases.includes(area), source_name);
    }
  }
});

// Destrieux draws the central and transverse temporal sulci apart, and those banks hold much of
// M1, S1 and A1, so their gyri do not answer to the area's name.
test('Destrieux gyri carry no primary-area alias in either language', () => {
  for (const lang of ['en', 'fr'] as const) {
    for (const [source_name, area] of [
      ['G_precentral', 'M1'],
      ['G_postcentral', 'S1'],
      ['G_temp_sup-G_T_transv', 'A1'],
    ] as const) {
      const gyrus = labelOf(region({ atlas: 'destrieux', source_name }), lang);
      assert.ok(!gyrus.aliases.includes(area), `${source_name} ${lang}`);
    }
  }
});

test('the lentiform nucleus and the ventral anterior and lateral nuclei answer to their names on their parts', () => {
  const lentiform = {
    parts: {
      putamen: 79,
      external_segment_of_globus_pallidus: 119,
      internal_segment_of_globus_pallidus: 206,
    },
    en: ['Lentiform nucleus', 'Lenticular nucleus'],
    fr: ['Noyau lenticulaire'],
  };
  const anterior = {
    parts: { parvocellular_division_of_va: 222, magnocellular_division_of_va: 283 },
    en: ['Ventral anterior nucleus'],
    fr: ['Noyau ventral antérieur'],
  };
  const lateral = {
    parts: {
      rostral_division_of_vl: 314,
      dorsal_subdivision_of_vlc: 350,
      ventral_subdivision_of_vlc: 381,
      'medial_subdivision_of_vlc_(area_x)': 382,
    },
    en: ['Ventral lateral nucleus'],
    fr: ['Noyau ventral latéral'],
  };
  for (const nucleus of [lentiform, anterior, lateral]) {
    for (const [source_name, source_label_id] of Object.entries(nucleus.parts)) {
      for (const lang of ['en', 'fr'] as const) {
        const part = { atlas: 'nextbrain', kind: 'structure', source_name, source_label_id };
        const { aliases } = labelOf(region(part), lang);
        for (const name of nucleus[lang])
          assert.ok(aliases.includes(name), `${source_name} ${name}`);
      }
    }
  }
});

test('every gyral white-matter parcel wmparc publishes has its own French name', () => {
  const desikan = [
    'bankssts',
    'caudalanteriorcingulate',
    'caudalmiddlefrontal',
    'cuneus',
    'entorhinal',
    'fusiform',
    'inferiorparietal',
    'inferiortemporal',
    'isthmuscingulate',
    'lateraloccipital',
    'lateralorbitofrontal',
    'lingual',
    'medialorbitofrontal',
    'middletemporal',
    'parahippocampal',
    'paracentral',
    'parsopercularis',
    'parsorbitalis',
    'parstriangularis',
    'pericalcarine',
    'postcentral',
    'posteriorcingulate',
    'precentral',
    'precuneus',
    'rostralanteriorcingulate',
    'rostralmiddlefrontal',
    'superiorfrontal',
    'superiorparietal',
    'superiortemporal',
    'supramarginal',
    'frontalpole',
    'temporalpole',
    'transversetemporal',
    'insula',
  ];
  const untranslated = desikan.filter((name) => {
    const [en, fr] = (['en', 'fr'] as const).map((lang) =>
      labelOfRegion(asRegion(whiteMatter(name)), lang),
    );
    return !en || !fr || fr.name === en.name || fr.group === en.group;
  });
  assert.deepEqual(untranslated, []);
});

test('a Destrieux name spelled either way finds the same label', () => {
  // FreeSurfer 5 wrote `_and_`, 6 writes `&`. Which spelling a brain carries
  // is a fact about its recon, not about the parcel, so both must resolve.
  const five = {
    id: 'destrieux:left:1',
    atlas: 'destrieux',
    hemisphere: 'left',
    kind: 'cortex',
    source_name: 'G_and_S_frontomargin',
  };
  const six = { ...five, source_name: 'G&S_frontomargin' };
  assert.equal(labelOf(six, 'en').name, labelOf(five, 'en').name);
  assert.equal(labelOf(six, 'fr').name, labelOf(five, 'fr').name);

  // The ampersand also appears mid-name, not only after a leading G.
  const mid = { ...five, id: 'destrieux:left:57', source_name: 'S_intrapariet&P_trans' };
  const spelled = { ...mid, source_name: 'S_intrapariet_and_P_trans' };
  assert.equal(labelOf(mid, 'en').name, labelOf(spelled, 'en').name);
});

test('every published Destrieux region resolves a label in both brains', () => {
  for (const { id } of anatomies.anatomies) {
    const manifest = readModel<Manifest>(`${id}/manifest.json`);
    for (const region of manifest.regions) {
      for (const lang of ['en', 'fr'] as const) {
        assert.ok(labelOfRegion(region, lang), `${id}: ${region.id} has no ${lang} label`);
      }
    }
  }
});

test('the aseg optic chiasm is grouped with the diencephalon, not the brainstem', () => {
  const chiasm = {
    kind: 'structure',
    atlas: 'aseg',
    hemisphere: 'midline',
    source_name: 'Optic-Chiasm',
  };
  assert.equal(labelOf(chiasm, 'en').group, 'Diencephalon');
  assert.equal(labelOf(chiasm, 'fr').group, 'Diencéphale');
});

test('the picture hides deep structures and what lies inside the brainstem and cerebellum, not their outer parts', () => {
  const manifest = readModel<Manifest>('cdmd/manifest.json');
  const regions = new Map<string, Region>(manifest.regions.map((region) => [region.id, region]));
  const hidden = (id: string) => beneathCortex(regions.get(id)!);
  assert.equal(hidden('aseg:left:17'), true, 'hippocampus');
  assert.equal(hidden('aseg:left:12'), true, 'putamen');
  assert.equal(hidden('aseg:midline:253'), true, 'corpus callosum');
  assert.equal(hidden('learning:left:fornix'), true);
  assert.equal(hidden('learning:left:subthalamic'), true);
  assert.equal(hidden('aseg:left:8'), false, 'cerebellar cortex');
  assert.equal(hidden('aseg:midline:16'), false, 'brainstem');
  assert.equal(hidden('learning:left:pons'), false);
  assert.equal(hidden('learning:caudal-medulla'), false);
  assert.equal(hidden('learning:lobule-v-left'), false);
  assert.equal(hidden('nextbrain:left:580'), false, 'pons');
  for (const [unit, code] of [
    ['midbrain', 384],
    ['pons', 580],
    ['medulla', 662],
  ] as const) {
    assert.equal(hidden(`nextbrain:right:${10000 + code}`), false, `right ${unit}`);
    assert.equal(hidden(`learning:right:${unit}`), false, `right teaching ${unit}`);
  }
  assert.equal(hidden('nextbrain:right:19001'), true, 'right substantia nigra');
  assert.equal(hidden('learning:left:dentate'), true, 'inside the cerebellum');
  assert.equal(hidden('aseg:left:7'), true, 'cerebellar white matter');
  assert.equal(hidden('nextbrain:left:9001'), true, 'substantia nigra, inside the midbrain');
  assert.equal(hidden('learning:left:red-nucleus'), true);
  assert.equal(hidden('aan:midline:dorsal-raphe'), true);
  assert.equal(hidden('destrieux:left:38'), false);
});

test('CAT-67 · a Desikan-Killiany region is named in words, in French from NextBrain’s table, under Destrieux’s lobes', () => {
  const desikan = (source_name: string, lang?: Language) =>
    labelOf(region({ atlas: 'desikan', source_name }), lang);
  assert.deepEqual(desikan('parsopercularis'), {
    name: 'Opercular part of the inferior frontal gyrus',
    code: null,
    group: 'Frontal',
    aliases: ['pars opercularis'],
  });
  assert.equal(desikan('superiorfrontal', 'fr').name, 'Gyrus frontal supérieur');
  assert.equal(desikan('isthmuscingulate', 'fr').group, 'Cingulaire');
  assert.equal(desikan('parahippocampal').group, 'Limbic');
  // Every published region resolves, in both languages, under a lobe Destrieux also lists.
  const manifest = readModel<Manifest>(`${published}/manifest.json`);
  const regions = manifest.regions.filter((r) => r.atlas === 'desikan' && r.kind === 'cortex');
  assert.equal(regions.length, 68);
  const destrieuxLobes = new Set(
    manifest.regions
      .filter((r) => r.atlas === 'destrieux' && r.kind === 'cortex')
      .map((r) => labelOfRegion(r, 'en')!.group),
  );
  for (const r of regions) {
    assert.ok(destrieuxLobes.has(labelOfRegion(r, 'en')!.group), r.id);
    assert.ok(labelOfRegion(r, 'fr')!.name, r.id);
  }
});
