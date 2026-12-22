import { beforeAll, describe, expect, it } from 'vitest';
import { scanExport } from './export.ts';
import { readLayers } from './fsaverage/read.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { PROVENANCE_FILE } from './provenance.ts';
import { statisticsSheet } from '../panels/statistics.ts';
import {
  STATISTICS_FILE,
  statisticsCsv,
  vertexLabelsFile,
  type ScanStatistics,
} from './statistics.ts';
import { readSubjectFiles, unpacked, type SubjectBuffers } from './subject.ts';
import { readZip } from './zip-test-support.ts';
import type { CoordinateSpaces, Region } from '../../types/index.ts';
import {
  buffers,
  buildSubject,
  cast,
  files,
  fsaverage,
  given,
  HEMISPHERES,
  json,
  NAME,
  STAMP_5_2,
  subjectFiles,
  subjectFolder,
  vertices,
} from './subject-test-support.ts';

describe('the anatomy of a subject', () => {
  beforeAll(buildSubject, 120_000);

  describe('of a folder an earlier FreeSurfer wrote', () => {
    let older: Map<string, ArrayBuffer>;
    const statisticsOf = (built: ReadonlyMap<string, ArrayBuffer>) =>
      JSON.parse(new TextDecoder().decode(built.get(STATISTICS_FILE))) as ScanStatistics;
    // The measures FreeSurfer 8.2 gives otherwise on such a folder than its own FreeSurfer did.
    const CORTICAL = ['lhCortexVol', 'rhCortexVol', 'CortexVol', 'TotalGrayVol'];

    beforeAll(async () => {
      stubOcclusionWorkers(cast);
      older = await subjectFiles(NAME, { ...buffers, stamp: STAMP_5_2 }, given, fsaverage, {
        onView() {},
        onProgress() {},
      });
    }, 120_000);

    it('leaves out the cortical volumes and the curvature columns, gives the rest as of FreeSurfer 8.2’s, and says why', () => {
      const [current, earlier] = [files, older].map(statisticsOf);
      expect(earlier!.input).toEqual({ ...current!.input, freesurfer: '5.2.0' });
      expect(current!.input.freesurfer).toBe('8.2.0');
      expect(Object.keys(current!.volumes)).toEqual(expect.arrayContaining(CORTICAL));
      expect(earlier!.volumes).toEqual(
        Object.fromEntries(
          Object.entries(current!.volumes).filter(([measure]) => !CORTICAL.includes(measure)),
        ),
      );
      expect(Object.keys(earlier!.surface_measures!)).toEqual(
        Object.keys(current!.surface_measures!),
      );
      for (const [id, columns] of Object.entries(earlier!.surface_measures!)) {
        const { NumVert, SurfArea } = current!.surface_measures![id]!;
        expect(columns).toEqual({ NumVert, SurfArea });
      }
      // The CSV lacks their rows, every other row as it was.
      const { regions } = JSON.parse(new TextDecoder().decode(older.get('manifest.json'))) as {
        regions: Region[];
      };
      const left =
        /^[^,]*,([lr]hCortexVol|CortexVol|TotalGrayVol|MeanCurv|GausCurv|FoldInd|CurvInd),/;
      const rows = (statistics: ScanStatistics) => statisticsCsv(regions, statistics).split('\n');
      const kept = rows(current!).filter((row) => !left.test(row));
      expect(kept.length).toBeLessThan(rows(current!).length);
      expect(rows(earlier!)).toEqual(kept);
      const sheet = (statistics: ScanStatistics) =>
        statisticsSheet({ regions, statistics, atlas: 'desikan', lang: 'en' });
      expect(sheet(current!).cautions).toEqual([]);
      expect(sheet(earlier!).cautions).toEqual([
        expect.stringMatching(/^FreeSurfer 5\.2\.0 wrote this folder\. /),
      ]);
    });

    it('reads its archive back without them, the rest as the folder gave it', async () => {
      const { name, bytes } = await scanExport(older, new Date(2026, 11, 10));
      const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
      stubOcclusionWorkers(cast);
      const reopened = statisticsOf(
        await subjectFiles(subject.name, await readSubjectFiles(subject), given, fsaverage, {
          onView() {},
          onProgress() {},
        }),
      );
      const before = statisticsOf(older);
      expect(reopened.input.freesurfer).toBe('5.2.0');
      expect({ ...reopened, seconds: before.seconds }).toEqual(before);
      const { regions } = JSON.parse(new TextDecoder().decode(older.get('manifest.json'))) as {
        regions: Region[];
      };
      const cautions = (statistics: ScanStatistics) =>
        statisticsSheet({ regions, statistics, atlas: 'desikan', lang: 'en' }).cautions;
      expect(cautions(reopened)).toEqual(cautions(before));
    }, 120_000);

    it('reads back the archive of a folder that names no version and holds no cortex labels as such', async () => {
      stubOcclusionWorkers(cast);
      const listener = { onView() {}, onProgress() {} };
      const bare = await subjectFiles(
        NAME,
        { ...buffers, stamp: undefined, cortex: undefined },
        given,
        fsaverage,
        listener,
      );
      const { name, bytes } = await scanExport(bare, new Date(2026, 11, 10));
      expect(readZip(bytes).some(({ name }) => name.endsWith('.cortex.label'))).toBe(false);
      const subject = subjectFolder(await unpacked([new File([bytes as BlobPart], name)]))!;
      const reopened = statisticsOf(
        await subjectFiles(
          subject.name,
          await readSubjectFiles(subject),
          given,
          fsaverage,
          listener,
        ),
      );
      const before = statisticsOf(bare);
      expect(before.input.freesurfer).toBeNull();
      expect({ ...reopened, seconds: before.seconds }).toEqual(before);
    }, 120_000);
  });

  describe('of a folder FastSurfer wrote without --fsaparc', () => {
    let fast: Map<string, ArrayBuffer>;

    beforeAll(async () => {
      const without = (hemisphere: NonNullable<SubjectBuffers['hemispheres']>['lh']) => {
        const { destrieux: _, ...rest } = hemisphere;
        return rest;
      };
      stubOcclusionWorkers(cast);
      fast = await subjectFiles(
        NAME,
        {
          ...buffers,
          hemispheres: {
            lh: without(buffers.hemispheres!.lh),
            rh: without(buffers.hemispheres!.rh),
          },
          fastsurfer: true,
          desikanMapped: true,
          warp: undefined,
        },
        given,
        fsaverage,
        { onView() {}, onProgress() {} },
      );
    }, 120_000);

    it('opens with the scan’s own space alone, without FreeSurfer 8.2’s warp', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const { coordinate_spaces: spaces } = read<{ coordinate_spaces: CoordinateSpaces }>(
        'manifest.json',
      );
      expect(spaces.spaces.map(({ id }) => id)).toEqual(['scanner']);
      expect(spaces).not.toHaveProperty('warp_refused');
      expect([...fast.keys()].some((file) => file.startsWith('coordinates-'))).toBe(false);
    });

    it('takes Destrieux from fsaverage through sphere.reg, and Desikan-Killiany from the folder', () => {
      const labels = (atlas: string) => [...new Int16Array(fast.get(vertexLabelsFile(atlas))!)];
      const sphere = Float32Array.from(vertices.flat(), (x) => 100 * x!);
      expect(labels('destrieux')).toEqual(
        HEMISPHERES.flatMap((hemi) => [...readLayers(fsaverage, hemi, sphere).labels.destrieux]),
      );
      expect(labels('desikan')).toEqual([
        ...new Int16Array(files.get(vertexLabelsFile('desikan'))!),
      ]);
    });

    it('says whose labels its Desikan-Killiany regions are, and which atlases the folder gave', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const made = read<{ anatomy: { reconstruction: string } }>('manifest.json').anatomy
        .reconstruction;
      expect(made).toContain(
        'the Desikan-Killiany annotation, which FastSurfer mapped from its DKT labels',
      );
      expect(made).toContain('Destrieux and the other cortical atlases');
      expect(read<ScanStatistics>('statistics.json').folder_atlases).toEqual(['desikan']);
      // The folder's own reads otherwise.
      expect(json<ScanStatistics>(STATISTICS_FILE).input).not.toHaveProperty('fastsurfer');
      expect(
        json<{ anatomy: { reconstruction: string } }>('manifest.json').anatomy.reconstruction,
      ).toContain(
        'the Desikan-Killiany and Destrieux annotations as recon-all wrote them; the other cortical atlases',
      );
    });

    it('says its structure volumes are mri_segstats’ on its files, not its own aseg.stats’, which FastSurfer wrote', () => {
      const read = <T>(file: string) => JSON.parse(new TextDecoder().decode(fast.get(file))) as T;
      const statistics = read<ScanStatistics>(STATISTICS_FILE);
      expect(statistics.input.fastsurfer).toBe(true);
      expect(statistics.input.desikan_mapped).toBe(true);
      expect(read<{ cautions: string[] }>(PROVENANCE_FILE).cautions).toContain('desikan-mapped');
      const own = json<ScanStatistics>(STATISTICS_FILE);
      // The same figures.
      expect(statistics.partial_volumes).toEqual(own.partial_volumes);
      const { regions } = read<{ regions: Region[] }>('manifest.json');
      const rows = (of: ScanStatistics) =>
        statisticsCsv(regions, of)
          .split('\n')
          .filter((row) => row.includes('Volume_mm3'));
      expect(rows(statistics).length).toBeGreaterThan(0);
      expect(rows(statistics).every((row) => row.includes(',mri_segstats Volume_mm3,'))).toBe(true);
      expect(rows(own).some((row) => row.includes('mri_segstats'))).toBe(false);
      const note = (of: ScanStatistics) =>
        statisticsSheet({ regions, statistics: of, atlas: 'desikan', lang: 'en' }).structuresNote;
      expect(note(statistics)).toContain('FastSurfer’s segstats.py');
      expect(note(own)).not.toContain('FastSurfer');
    });

    it('exports Destrieux from fsaverage beside its own Desikan-Killiany', async () => {
      const { bytes } = await scanExport(fast, new Date(2026, 11, 8));
      const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
      expect(entries.has('bert-planum/label/lh.aparc.a2009s.annot')).toBe(true);
      expect(new TextDecoder().decode(entries.get('bert-planum/README.txt'))).toContain(
        'aparc is the folder’s own',
      );
      expect(new TextDecoder().decode(entries.get(`bert-planum/${PROVENANCE_FILE}`))).toContain(
        '"folder_atlases": [\n    "desikan"\n  ]',
      );
    });
  });
});
