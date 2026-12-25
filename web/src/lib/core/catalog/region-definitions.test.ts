import { describe, expect, test } from 'vitest';
import records from '../../../../../data/region-definitions.yaml';
import referenceFile from '../../../../../data/reference-records.json';
import cdmd from '../../../../../public/models/cdmd/manifest.json';
import mni152 from '../../../../../public/models/mni152/manifest.json';
import type { Region } from '../../types/index.ts';
import definitionOf, { noteOf, type DefinitionData } from './region-definitions.ts';

const { definitions, notes, references } = records as DefinitionData;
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
    expect(new Set(definitions.flatMap(({ sources }) => sources))).toEqual(
      new Set(references.map(({ id }) => id)),
    );
  });

  test('a note that leaves the top of the sheet has a Parts section to go to', () => {
    for (const regions of anatomies)
      for (const definition of definitions)
        for (const region of drawnAs(regions, definition))
          if (region.notes && !definition.keep_note)
            expect(region.constituent_regions?.length, region.id).toBeGreaterThan(0);
  });

  test('a placement note names published regions, once each, and hides no note of their own', () => {
    const ids = notes.flatMap(({ regions }) => regions);
    expect(new Set(ids).size).toBe(ids.length);
    for (const [index, regions] of anatomies.entries()) {
      const anatomy = ['cdmd', 'mni152'][index]!;
      const byId = new Map(regions.map((region) => [region.id, region]));
      for (const id of ids) {
        expect(byId.has(id), id).toBe(true);
        const note = noteOf(id, anatomy);
        if (note) expect(Object.keys(note), id).toEqual(['en', 'fr']);
        // Its own note would share the row, unless the definition moves that one into Parts.
        const definition = definitionOf(id);
        if (!definition || definition.keepNote)
          expect([id, byId.get(id)!.notes ?? null]).toEqual([id, null]);
      }
    }
    expect(noteOf('julich:left:6', 'cdmd')).toBeNull();
  });

  test('the callosal segments that hold part of the fornix on the template say so there alone', () => {
    for (const id of [
      'learning:corpus-callosum-central',
      'learning:corpus-callosum-mid-anterior',
      'aseg:midline:253',
      'aseg:midline:254',
    ]) {
      expect(noteOf(id, 'mni152')?.en, id).toContain('fornix');
      expect(noteOf(id, 'cdmd'), id).toBeNull();
      expect(noteOf(id, 'your-scan'), id).toBeNull();
    }
    expect(noteOf('learning:corpus-callosum-posterior', 'mni152')).toBeNull();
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
