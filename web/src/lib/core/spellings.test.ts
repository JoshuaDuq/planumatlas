import { expect, test } from 'vitest';
import { readRepoYaml } from '../../../test/repo.ts';
import type { Manifest } from '../types/index.ts';
import { createCatalog } from './catalog/catalog.ts';
import { asSettings, readModel } from './catalog/test-support.ts';
import { createClinicalCatalog } from './clinical/catalog.ts';
import { manifests } from './clinical/test-support.ts';
import type { AuthoredClinicalData } from './clinical/types.ts';
import { circuitsMatching } from './elsewhere.ts';
import { groupsMatching, matchSegments } from './panels/navigator.ts';
import { spellings } from './spellings.ts';

const settings = asSettings({
  atlas: 'destrieux',
  detail: 'aseg',
  hemisphere: 'both',
  cortexVisible: true,
  internalVisible: true,
  spinalCordVisible: true,
  lang: 'fr',
});
const anatomy = createCatalog(readModel<Manifest>('cdmd/manifest.json'), 'fr');
const names = (query: string) =>
  anatomy.search(query, settings, Infinity).rows.map(({ label }) => label.name);

test('what was typed comes first, then its other names, and other words have none', () => {
  expect(spellings('Noyaux gris centraux')).toEqual([
    'Noyaux gris centraux',
    'ganglions de la base',
  ]);
  expect(spellings('putamen')).toEqual(['putamen']);
  // « Denté » alone is also the gyrus, and « bulbe » the olfactory bulb.
  expect(spellings('denté')).toEqual(['denté']);
  expect(spellings('bulbe')).toEqual(['bulbe']);
});

test('Anatomy finds a structure by the name another tab gives it', () => {
  expect(names('corps mammillaires')).toContain('Noyaux mamillaires');
  expect(names('noyau subthalamique')).toContain('Noyau sous-thalamique');
  expect(names('noyau denté')).toContain('Noyau dentelé du cervelet');
  expect(names('cortex orbitofrontal')).toContain('Cortex orbito-frontal latéral');
  expect(names('liquide céphalo-rachidien')).toEqual([]);
  const groups = (query: string) =>
    groupsMatching(anatomy.groups(settings), query, 'fr', false).map(({ group }) => group.name);
  expect(groups('noyaux gris centraux')).toEqual(['Ganglions de la base']);
  expect(groups('liquide céphalo-rachidien')).toEqual(['Ventricules et LCR']);
});

// Each pair is equated by a source: the Académie nationale de médecine's dictionary unless noted.
test.each([
  ['sillon de Rolando', 'Sillon central'],
  ['scissure de Rolando', 'Sillon central'],
  ['scissure calcarine', 'Sillon calcarin'],
  ['frontale ascendante', 'Gyrus précentral'], // OQLF
  ['circonvolution pariétale ascendante', 'Gyrus postcentral'], // OQLF
  ['pli courbe', 'Gyrus angulaire'],
  ['circonvolution de Heschl', 'Gyrus temporal transverse'],
  ['insula de Reil', 'Insula'], // IFAA
  ['corps de Luys', 'Noyau sous-thalamique'],
  ['corps genouillé externe', 'Noyau géniculé latéral'],
  ['corps genouillé interne', 'Noyau géniculé médial dorsal'],
  ['bandelette optique', 'Tractus optique'],
  ['avant-mur', 'Claustrum'], // IFAA
  ['tubercules quadrijumeaux', 'Noyau central du colliculus inférieur'],
  ['épiphyse', 'Corps pinéal'],
])('Anatomy finds the structure the classical name « %s » stands for', (classical, name) => {
  expect(names(classical)).toContain(name);
});

test('two rows on one structure add up', () => {
  // « Corps de Luys » reaches both spellings, and both spellings still reach each other.
  for (const query of ['corps de Luys', 'noyau subthalamique', 'noyau sous-thalamique'])
    expect(new Set(names(query))).toEqual(
      new Set([...names('noyau sous-thalamique'), ...names('noyau subthalamique')]),
    );
  const LATERAL = ['Noyau géniculé latéral', 'Noyau dorsal du corps géniculé latéral'];
  expect(new Set(names('corps genouillé externe'))).toEqual(new Set(LATERAL));
});

test('Deficits finds the same deficits by either name, and says which words matched', () => {
  const data = readRepoYaml<AuthoredClinicalData>('data/neuropsychology.yaml');
  const manifest = manifests.find(([id]) => id === 'cdmd')![1];
  const deficits = createClinicalCatalog(data, manifest, {});
  const ids = (query: string) => deficits.search(query, 'fr').map(({ id }) => id);
  expect(ids('ganglions de la base').length).toBeGreaterThan(0);
  expect(ids('ganglions de la base')).toEqual(ids('noyaux gris centraux'));
  const [found] = ids('noyau subthalamique');
  expect(deficits.searchContext(found!, 'noyau subthalamique', 'fr')?.text).toBe(
    'Noyau sous-thalamique',
  );
});

test('Circuits finds a circuit by either name', () => {
  const motor = {
    group: 'basal-ganglia',
    name: { en: 'Basal ganglia motor loops', fr: 'Boucles motrices des ganglions de la base' },
    route: { en: '', fr: '' },
    steps: [],
  };
  expect(circuitsMatching([motor], [], 'noyaux gris centraux', 'fr')).toHaveLength(1);
});

test('the form that matched is the one highlighted', () => {
  expect(matchSegments('Noyau sous-thalamique', 'subthalamique')).toEqual([
    { text: 'Noyau ', match: false },
    { text: 'sous-thalamique', match: true },
  ]);
});
