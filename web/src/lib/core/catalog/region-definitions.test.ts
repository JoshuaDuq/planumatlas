import { describe, expect, test } from 'vitest';
import records from '../../../../../data/region-definitions.yaml';
import referenceFile from '../../../../../data/reference-records.json';
import cdmd from '../../../../../public/models/cdmd/manifest.json';
import mni152 from '../../../../../public/models/mni152/manifest.json';
import cdmdDomains from '../../../../../public/models/cdmd/neuropsych-domains.json';
import mni152Domains from '../../../../../public/models/mni152/neuropsych-domains.json';
import type { Region } from '../../types/index.ts';
import { labelOf } from './labels.ts';
import { domainsOf, type NeuropsychDomains } from './neuropsych-domains.ts';
import definitionOf, {
  linkedText,
  noteOf,
  partnerOf,
  supplyOf,
  type DefinitionData,
} from './region-definitions.ts';

const { definitions, notes, references, supply } = records as DefinitionData;
const fetched = referenceFile.records as unknown as Record<
  string,
  { doi: string; authors: string[]; year: number }
>;
const anatomies = [cdmd, mni152].map((manifest) => manifest.regions as unknown as Region[]);
const sideless = ({ id, hemisphere }: Region) =>
  id.replace(`:${hemisphere}:`, ':').replace(new RegExp(`-${hemisphere}$`), '');
/** The PAM50 and FreeSurfer names carry their side too. */
const sourceName = ({ source_name }: Region) => source_name?.replace(/^(left|right)[ -]/i, '');
const drawnAs = (regions: Region[], { id, also = [] }: DefinitionData['definitions'][number]) =>
  regions.filter(
    (region) =>
      sideless(region) === id ||
      (also.includes(region.id) && region.id.startsWith(id.split(':')[0]!)),
  );

describe('region definitions', () => {
  test.each(definitions.map((definition) => [definition.source_name, definition] as const))(
    '%s names the region its id draws, on each side of every anatomy',
    (name, definition) => {
      const { id, text } = definition;
      // The spinal cord is on CDMD alone.
      const drawnOn = id.startsWith('pam50:') ? anatomies.slice(0, 1) : anatomies;
      for (const regions of drawnOn) {
        const drawn = drawnAs(regions, definition);
        const sides = drawn.map((region) => region.hemisphere).sort();
        if (id === 'nextbrain:304' && regions === anatomies[0])
          // NextBrain labels no right supramammillary nucleus on CDMD.
          expect(sides).toEqual(['left']);
        else expect(sides).toEqual(drawn.length === 1 ? ['midline'] : ['left', 'right']);
        for (const region of drawn) {
          expect(sourceName(region)).toBe(name);
          expect(definitionOf(region.id)?.text).toEqual(text);
        }
      }
      expect(Object.keys(text)).toEqual(['en', 'fr']);
    },
  );

  test('every citation is the paper PubMed holds under its PMID', () => {
    for (const { short, pmid, doi } of references) {
      const paper = fetched[`pmid:${pmid}`]!;
      const names = paper.authors.map((author) => author.replace(/ \S+$/, ''));
      const cited =
        names.length > 2 ? `${names[0]} et al.` : names.length === 2 ? names.join(' & ') : names[0];
      expect({ pmid, doi, short }).toEqual({
        pmid,
        doi: paper.doi,
        short: `${cited} (${paper.year})`,
      });
    }
  });

  test('every definition cites sources, and every source is cited', () => {
    for (const { id, sources } of definitions) expect(sources.length, id).toBeGreaterThan(0);
    const connections = definitions.flatMap(({ connection }) => connection ?? []);
    for (const { partner, sources } of connections)
      expect(sources.length, partner).toBeGreaterThan(0);
    expect(new Set([...definitions, ...connections].flatMap(({ sources }) => sources))).toEqual(
      new Set(references.map(({ id }) => id)),
    );
  });

  const connected = definitions.filter(({ connection }) => connection);

  test.each(connected.map((definition) => [definition.source_name, definition] as const))(
    '%s names its partner in words of the partner’s own name, on the same side of every anatomy',
    (_, definition) => {
      const words = (name: string) =>
        name
          .toLowerCase()
          .match(/[\p{L}]+/gu)!
          .filter((word) => word !== 'the');
      // “gyrus” for “gyri”, “occipital” for “occipitaux”
      const stem = (word: string) => word.slice(0, Math.max(3, word.length - 3));
      for (const regions of anatomies) {
        const byId = new Map(regions.map((region) => [region.id, region]));
        const drawn = drawnAs(regions, definition);
        expect(drawn.length).toBeGreaterThan(0);
        for (const region of drawn) {
          const partner = byId.get(partnerOf(definitionOf(region.id)!, region)!)!;
          expect(partner.id).not.toBe(region.id);
          expect([region.hemisphere, 'midline']).toContain(partner.hemisphere);
          for (const lang of ['en', 'fr'] as const) {
            const named = [...definition.connection!.text[lang].matchAll(/\[(.+?)\]/g)];
            expect(named).toHaveLength(1);
            const listed = words(labelOf(partner, lang)!.name);
            for (const word of words(named[0]![1]!))
              expect(
                listed.some((other) => other.startsWith(stem(word))),
                word,
              ).toBe(true);
          }
        }
      }
    },
  );

  const linking = definitions.filter(({ functions }) => functions);

  test.each(linking.map((definition) => [definition.source_name, definition] as const))(
    '%s links words of its text, each to a function whose map reaches it on every anatomy',
    (_, definition) => {
      const ids = Object.keys(definition.functions!);
      const shown = definitionOf(definition.id)!;
      for (const lang of ['en', 'fr'] as const) {
        const pieces = linkedText(shown, lang, new Set(ids));
        expect(pieces.map(({ text }) => text).join('')).toBe(definition.text[lang]);
        const linked = pieces.filter(({ functionId }) => functionId);
        for (const [index, { functionId }] of pieces.entries()) {
          if (!functionId) continue;
          expect(pieces[index - 1]!.text).not.toMatch(/\p{L}$/u);
          expect(pieces[index + 1]!.text).not.toMatch(/^\p{L}/u);
        }
        expect(Object.fromEntries(linked.map((piece) => [piece.functionId, piece.text]))).toEqual(
          Object.fromEntries(ids.map((id) => [id, definition.functions![id]![lang]])),
        );
      }
      for (const [index, file] of [cdmdDomains, mni152Domains].entries()) {
        const reached = drawnAs(anatomies[index]!, definition).flatMap(({ id }) =>
          domainsOf(file as unknown as NeuropsychDomains, id).map((domain) => domain.id),
        );
        for (const id of ids) expect(reached, id).toContain(id);
      }
    },
  );

  test('a region’s papers include those of its connection, once each', () => {
    const labels = definitionOf('destrieux:left:29')!.sources.map(({ label }) => label);
    expect(labels).toEqual([
      'Destrieux et al. (2010)',
      'Chouinard & Paus (2006)',
      'Gordon et al. (2023)',
      'Welniarz et al. (2017)',
      'Thompson & Thompson (2023)',
      'Jang (2014)',
    ]);
  });

  test('a note that leaves the top of the sheet has a Parts section to go to', () => {
    for (const regions of anatomies)
      for (const definition of definitions)
        for (const region of drawnAs(regions, definition))
          if (region.notes && !definition.keep_note)
            expect(region.constituent_regions?.length, region.id).toBeGreaterThan(0);
  });

  test('a placement note names published regions, once each, in both languages', () => {
    for (const { regions } of notes) expect(new Set(regions).size).toBe(regions.length);
    const ids = notes.flatMap(({ regions }) => regions);
    for (const [index, regions] of anatomies.entries()) {
      const anatomy = ['cdmd', 'mni152'][index]!;
      const published = new Set(regions.map((region) => region.id));
      for (const id of ids) {
        expect(published.has(id), id).toBe(true);
        const note = noteOf(id, anatomy);
        if (note) expect(Object.keys(note), id).toEqual(['en', 'fr']);
      }
    }
    expect(noteOf('julich:left:6', 'cdmd')).toBeNull();
  });

  // What NextBrain's named nuclei leave over (Casamitjana et al. 2025's label list): thalamus,
  // pulvinar, amygdaloid complex, centromedian.
  test.each([218, 578, 214, 479])(
    'the leftover label %i says its volume is a remainder',
    (code) => {
      for (const id of [`nextbrain:left:${code}`, `nextbrain:right:${code + 10000}`])
        for (const anatomy of ['cdmd', 'mni152'])
          expect(noteOf(id, anatomy)?.en, id).toContain('not that of the whole structure');
    },
  );

  test('a note true of one brain is on that brain alone', () => {
    const vta = 'aan:midline:ventral-tegmental-area';
    expect(noteOf(vta, 'mni152')?.en).toContain('CIT168');
    expect(noteOf(vta, 'cdmd')).toBeNull();
    const subthalamic = 'learning:left:subthalamic';
    expect(noteOf(subthalamic, 'cdmd')?.en).toContain('T2-weighted');
    expect(noteOf(subthalamic, 'mni152')).toBeNull();
  });

  test.each(['learning:left:red-nucleus', 'nextbrain:right:10385'])(
    '%s has a note of its own on each brain',
    (id) => {
      expect(noteOf(id, 'cdmd')?.en).toMatch(/^On this person’s T2-weighted.*visible nucleus\.$/);
      expect(noteOf(id, 'mni152')?.en).toMatch(
        /^On this template.*CIT168.*Keuken et al\. 2017\)\.$/,
      );
      expect(noteOf(id, 'your-scan')).toBeNull();
    },
  );

  test.each(['cdmd', 'mni152'])('labels far from the published size say so on %s', (anatomy) => {
    for (const [id, size] of [
      ['learning:midline:optic-chiasm', '160 mm³'],
      ['nextbrain:left:161', '160 mm³'],
      ['learning:right:ventral-pallidum', '70 mm³'],
      ['nextbrain:left:120', '70 mm³'],
      ['nextbrain:right:10108', '30 to 75 mm³'],
    ] as const)
      expect(noteOf(id, anatomy)?.en, id).toContain(size);
  });

  test('the accumbens label is said to cover the shell, under NextBrain’s name and the teaching one', () => {
    const accumbens = ['learning:left:accumbens', 'learning:right:accumbens'];
    for (const regions of anatomies)
      for (const region of regions.filter(({ id }) => accumbens.includes(id)))
        expect(region.notes).toEqual(noteOf('nextbrain:left:101', undefined));
    expect(noteOf('nextbrain:right:10101', 'cdmd')?.en).toContain('where the shell lies');
  });

  describe('what anatomical studies say of an arterial territory', () => {
    const said = (id: string, regions = anatomies[0]!) =>
      supplyOf(regions.find((region) => region.id === id)!)?.en ?? null;

    test.each([
      ['learning:left:accumbens', /Heubner/],
      ['aseg:right:58', /Heubner/],
      ['nextbrain:left:101', /Heubner/],
      ['learning:right:medulla', /vertebral arteries/],
      ['learning:caudal-medulla', /vertebral arteries/],
      ['nextbrain:left:662', /vertebral arteries/],
      ['destrieux:left:31', /straight gyrus/],
      ['hcp-mmp:right:88', /straight gyrus/],
      ['julich:left:3', /straight gyrus/],
      ['desikan:left:14', /straight gyrus/],
      ['learning:right:dentate', /dentate/],
      ['nextbrain:left:531', /superior cerebellar peduncle/],
      ['aseg:left:17', /hippocampus/],
      ['nextbrain:right:19002', /hippocampus/],
    ])('%s has its own sentence on both brains', (id, sentence) => {
      for (const regions of anatomies) expect(said(id, regions)).toMatch(sentence);
    });

    test('a region the studies agree on, or whose leading territory they do not dispute, has none', () => {
      expect(said('aseg:left:12')).toBeNull();
      expect(said('destrieux:left:14')).toBeNull();
      // The posterior cerebral artery already leads in the caudal subiculum.
      expect(said('nextbrain:left:576')).toBeNull();
    });

    test('names published regions, once each', () => {
      const ids = supply.flatMap(({ regions }) => regions);
      expect(new Set(ids).size).toBe(ids.length);
      const published = new Set(
        anatomies.flat().flatMap((region) => [region.id, sideless(region)]),
      );
      for (const id of ids) expect(published.has(id), id).toBe(true);
    });
  });

  // Fornix below a gap in the label's own column (docs/features/mni-template.md): both segments on
  // the template, the central one alone on CDMD.
  test.each([
    ['learning:corpus-callosum-central', 'aseg:midline:253', ['cdmd', 'mni152']],
    ['learning:corpus-callosum-mid-anterior', 'aseg:midline:254', ['mni152']],
    ['learning:corpus-callosum-posterior', 'aseg:midline:251', []],
  ])('%s and %s give the slab’s thickness, and the fornix where they hold it', (...row) => {
    const [unit, label, withFornix] = row;
    for (const id of [unit, label])
      for (const anatomy of ['cdmd', 'mni152', 'your-scan']) {
        const note = noteOf(id, anatomy)!;
        expect(note.en, anatomy).toContain('about 5 mm thick');
        expect(note.fr, anatomy).toContain('environ 5 mm d’épaisseur');
        expect(note.en.includes('fornix'), anatomy).toBe(withFornix.includes(anatomy));
        expect(note.fr.includes('fornix'), anatomy).toBe(withFornix.includes(anatomy));
      }
  });

  test('every named region of the defined atlases has one', () => {
    const defined = ['learning', 'aseg', 'destrieux', 'desikan', 'arterial', 'aan', 'pam50'];
    const named = anatomies
      .flat()
      .filter(({ atlas, source_name }) => defined.includes(atlas!) && source_name !== 'Unknown');
    expect(new Set(named.map(({ atlas }) => atlas))).toEqual(new Set(defined));
    expect(named.filter(({ id }) => !definitionOf(id))).toEqual([]);
  });

  test('every deep nucleus of NextBrain has one, apart from remainders and unsupported labels', () => {
    const remainders = [147, 181, 214, 218, 384, 399, 479, 578, 580, 662, 765];
    const unsupported = [223, 232, 303, 512, 811, 813];
    for (const regions of anatomies) {
      const undefinedLabels = regions
        .filter((unit) => unit.atlas === 'learning' && sideless(unit) !== 'learning:hippocampus')
        .flatMap(({ constituent_regions = [] }) => constituent_regions)
        .filter((id) => id.startsWith('nextbrain:left:') && !definitionOf(id))
        .map((id) => Number(id.split(':')[2]));
      expect(undefinedLabels.sort((a, b) => a - b)).toEqual(
        [...remainders, ...unsupported].sort((a, b) => a - b),
      );
    }
  });

  test('a source region opens with the definition of the unit that draws it alone', () => {
    for (const regions of anatomies)
      for (const unit of regions) {
        // aseg's brainstem gives the caudal medulla only its lowest part.
        if (unit.atlas !== 'learning' || unit.id === 'learning:caudal-medulla') continue;
        if (unit.constituent_regions?.length !== 1) continue;
        const source = definitionOf(unit.constituent_regions[0]!);
        expect(source?.text, unit.id).toEqual(definitionOf(unit.id)!.text);
        expect(source?.keepNote, unit.id).toBe(true);
      }
  });

  test('a region that shares a definition is the same structure on the same side', () => {
    const word = (name: string | null | undefined) =>
      (name ?? '').toLowerCase().replace(/[_-]/g, ' ').slice(0, 6);
    for (const regions of anatomies) {
      const byId = new Map(regions.map((region) => [region.id, region]));
      for (const { id, also = [], source_name } of definitions)
        for (const same of also) {
          const region = byId.get(same);
          if (!region) {
            expect(same).toBe('nextbrain:right:10304');
            continue;
          }
          const parts = drawnAs(regions, {
            id,
            also,
            source_name,
            sources: [],
            text: { en: '', fr: '' },
          })
            .filter(({ hemisphere }) => [region.hemisphere, 'midline'].includes(hemisphere))
            .flatMap(({ constituent_regions = [] }) => constituent_regions);
          const drawnByUnit = parts.length === 1 && parts[0] === same;
          // SegmentAAN's source names are abbreviations, so its ids carry the name.
          const names = [source_name, id.split(':')[1]].map(word);
          expect(drawnByUnit || names.includes(word(sourceName(region))), same).toBe(true);
        }
    }
  });

  test('cortex the atlas leaves unnamed has none', () => {
    expect(definitionOf('destrieux:left:-1')).toBeNull();
    expect(definitionOf('desikan:left:-1')).toBeNull();
  });
});
