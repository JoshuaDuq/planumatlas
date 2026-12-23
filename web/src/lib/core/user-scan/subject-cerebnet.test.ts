import { beforeAll, describe, expect, it } from 'vitest';
import { GRID } from './anatomy.ts';
import { scanExport } from './export.ts';
import { syntheticScan } from './files-test-support.ts';
import { readGlb } from './glb.ts';
import { stubOcclusionWorkers } from './occlusion-test-support.ts';
import { mghToNifti } from './mgh.ts';
import { PROVENANCE_FILE } from './provenance.ts';
import { statisticsSheet } from '../panels/statistics.ts';
import { statisticsCsv, type ScanStatistics } from './statistics.ts';
import { readSubjectFiles, unpacked } from './subject.ts';
import { CEREBNET_FILE } from './subregions.ts';
import { readNifti } from '../user-map/nifti.ts';
import { readZip } from './zip-test-support.ts';
import type { Region } from '../../types/index.ts';
import {
  buffers,
  buildSubject,
  cast,
  expectReadBack,
  files,
  fsaverage,
  given,
  mgh,
  NAME,
  pathOf,
  placed,
  subjectFiles,
  subjectFolder,
} from './subject-test-support.ts';

describe('the anatomy of a subject', () => {
  beforeAll(buildSubject, 120_000);

  describe('of a folder with CerebNet’s lobules', () => {
    let level: Map<string, ArrayBuffer>;
    const at = (i: number, j: number, k: number) => i + GRID[0] * (j + GRID[1] * k);
    /** A cube of `code`, 4 voxels a side, its lowest corner at (i, j, k). */
    const cube = (values: Uint16Array, code: number, [i, j, k]: readonly number[]) => {
      for (let z = k!; z < k! + 4; z++)
        for (let y = j!; y < j! + 4; y++)
          for (let x = i!; x < i! + 4; x++) values[at(x, y, z)] = code;
      return values;
    };
    let labels: Uint16Array;
    /**
     * Lobule V where aseg has the left cerebellar cortex, and vermis VI beyond the box aseg labels
     * (k up to 151), as CerebNet may label what the segmentation leaves out.
     */
    const lobules = () => {
      const values = new Uint16Array(labels.length);
      cube(values, 603, [130, 120, 120]);
      return cube(values, 606, [120, 130, 160]);
    };
    const build = async (cerebnet: ArrayBuffer) =>
      subjectFiles(NAME, { ...buffers, labels: mgh(labels), cerebnet }, given, fsaverage, {
        onView() {},
        onProgress() {},
      });
    const manifestOf = (files: Map<string, ArrayBuffer>) =>
      JSON.parse(new TextDecoder().decode(files.get('manifest.json'))) as {
        anatomy: { reconstruction: string };
        regions: Region[];
        detail_levels: { id: string; label: string; file: string; region_count: number }[];
        cut_atlases: { id: string; citation: string; surface: boolean }[];
      };
    const count = (code: number) => labels.filter((value) => value === code).length;

    beforeAll(async () => {
      // A brainstem the lobules do not refine, and a left cerebellar cortex they do.
      labels = cube(cube(syntheticScan().codes, 16, [120, 120, 110]), 8, [130, 120, 120]);
      stubOcclusionWorkers(cast);
      level = await build(await mghToNifti(mgh(lobules())));
    }, 120_000);

    it('draws each code of the file as a structure of its own, its voxels counted', () => {
      const regions = manifestOf(level).regions.filter(({ atlas }) => atlas === 'subregions');
      expect(
        regions.map(({ id, source_name, hemisphere, voxel_count, segmentation_volume_mm3 }) => [
          id,
          source_name,
          hemisphere,
          voxel_count,
          segmentation_volume_mm3,
        ]),
      ).toEqual([
        ['subregions:left:603', 'Cbm_Left_V', 'left', 64, 64],
        ['subregions:midline:606', 'Cbm_Vermis_VI', 'midline', 64, 64],
      ]);
      expect(regions.map(({ display_names }) => display_names!.fr)).toEqual([
        'Lobule V',
        'Vermis VI (déclive)',
      ]);
    });

    it('draws them on a level of their own with the aseg structures they do not refine', () => {
      const { regions, detail_levels, cut_atlases } = manifestOf(level);
      const borrowed = regions.filter(({ also_drawn_in }) => also_drawn_in?.includes('subregions'));
      expect(borrowed.map(({ id }) => id).sort()).toEqual([
        'aseg:left:10',
        'aseg:midline:16',
        'aseg:right:49',
      ]);
      expect(detail_levels.map(({ id, file, region_count }) => [id, file, region_count])).toEqual([
        ['aseg', 'structures.glb', 4],
        ['subregions', 'subregions.glb', 5],
      ]);
      expect(readGlb(level.get('subregions.glb')!).map(({ name }) => name)).toEqual([
        'subregions:left:603',
        'subregions:midline:606',
        ...borrowed.map(({ id }) => id),
      ]);
      expect(cut_atlases.at(-1)).toEqual({
        id: 'subregions',
        label: 'CerebNet lobules from the subject folder',
        citation: 'https://doi.org/10.1016/j.neuroimage.2022.119703',
        surface: false,
        procedure: 'subject-segmentation',
      });
      expect(manifestOf(level).anatomy.reconstruction).toMatch(
        /; FastSurfer CerebNet \(cerebellum\.CerebNet\.nii\.gz\)$/,
      );
      // A folder without the file has no such level.
      expect(manifestOf(files).detail_levels.map(({ id }) => id)).toEqual(['aseg']);
      expect(manifestOf(files).regions.some(({ also_drawn_in }) => also_drawn_in)).toBe(false);
    });

    it('cuts through the lobules where they lie, and the aseg elsewhere', async () => {
      const { atlases } = JSON.parse(new TextDecoder().decode(level.get('tissue-labels.json'))) as {
        atlases: Record<
          string,
          { labels: { source_label_id: number; region_id: string | null }[] }
        >;
      };
      const cut = new Uint16Array(
        await new Response(
          new Blob([level.get('tissues-subregions.volume')!])
            .stream()
            .pipeThrough(new DecompressionStream('gzip')),
        ).arrayBuffer(),
      );
      const counted = atlases.subregions!.labels.map(
        ({ region_id }, value) => [region_id, cut.filter((v) => v === value).length] as const,
      );
      const ofRegion = (id: string) => counted.find(([region]) => region === id)![1];
      expect(ofRegion('subregions:left:603')).toBe(64);
      expect(ofRegion('subregions:midline:606')).toBe(64);
      expect(ofRegion('aseg:midline:16')).toBe(count(16));
      // The cerebellar cortex lobule V refines keeps no voxel of the cut.
      expect(ofRegion('aseg:left:8')).toBe(0);
    });

    it('measures them in Statistics and its CSV under their family', () => {
      const { regions } = manifestOf(level);
      const statistics = JSON.parse(
        new TextDecoder().decode(level.get('statistics.json')),
      ) as ScanStatistics;
      const sheet = statisticsSheet({
        regions,
        statistics,
        atlas: 'desikan',
        lang: 'en',
      });
      expect(
        sheet.subregions.map(({ title, structures, midline }) => [
          title,
          structures?.rows.map((row) => row.map(({ text }) => text.replace(/\s/gu, ' '))),
          midline?.rows.map((row) => row.map(({ text }) => text.replace(/\s/gu, ' '))),
        ]),
      ).toEqual([
        ['Cerebellum', [['Lobule V', '64 mm³', '']], [['Vermis VI (declive)', '64 mm³']]],
      ]);
      // The aseg level's structures keep their own tables.
      expect(sheet.structures.rows.map(([name]) => name!.text)).toEqual([
        'Cerebellar cortex',
        'Thalamus',
      ]);
      expect(sheet.midline!.rows.map(([name]) => name!.text)).toEqual(['Brainstem']);
      const csv = statisticsCsv(regions, statistics).split('\n');
      expect(csv.filter((row) => row.includes(',subregions,'))).toEqual([
        `${NAME},volume,subregions,left,Lobule V · left,Cbm_Left_V,603,64,mm3`,
        `${NAME},volume,subregions,midline,Vermis VI (declive),Cbm_Vermis_VI,606,64,mm3`,
      ]);
    });

    it('exports them as CerebNet’s file, and reads them back from the archive as the same level', async () => {
      const { name, bytes } = await scanExport(level, new Date(2026, 11, 9));
      const entries = new Map(readZip(bytes).map((entry) => [entry.name, entry.bytes]));
      const exported = await readNifti(entries.get(`bert-planum/${CEREBNET_FILE}`)!.slice().buffer);
      expect(exported.shape).toEqual(GRID);
      expect([...exported.volumes[0]!]).toEqual([...lobules()]);
      expect(new TextDecoder().decode(entries.get('bert-planum/README.txt'))).toContain(
        `${CEREBNET_FILE}\n  The cerebellar lobules of the subject folder’s file`,
      );
      const reopen = async (files: File[]) => {
        stubOcclusionWorkers(cast);
        const subject = subjectFolder(await unpacked(files))!;
        return subjectFiles(subject.name, await readSubjectFiles(subject), given, fsaverage, {
          onView() {},
          onProgress() {},
        });
      };
      const archive = [new File([bytes as BlobPart], name)];
      expectReadBack(level, await reopen(archive), 'bert-planum', 'subject');

      // An archive whose provenance says this browser labelled them names them so.
      const unzipped = await unpacked(archive);
      const provenance = unzipped.find((file) => pathOf(file).endsWith(PROVENANCE_FILE))!;
      const written = JSON.parse(await provenance.text()) as { steps: { step: string }[] };
      written.steps.push({ step: 'lobules' });
      const withoutLobules = unzipped
        .filter((file) => !pathOf(file).endsWith(CEREBNET_FILE))
        .map((file) =>
          file === provenance ? placed(pathOf(file), JSON.stringify(written)) : file,
        );
      await expect(readSubjectFiles(subjectFolder(withoutLobules)!)).rejects.toMatchObject({
        code: 'archiveFile',
        file: CEREBNET_FILE,
      });
      const browser = await reopen(
        unzipped.map((file) =>
          file === provenance ? placed(pathOf(file), JSON.stringify(written)) : file,
        ),
      );
      expect(manifestOf(browser).detail_levels.find(({ id }) => id === 'subregions')).toMatchObject(
        { label: 'CerebNet lobules run in this browser' },
      );
    }, 120_000);

    it('refuses a file it cannot read, off the subject’s grid, or with a label CerebNet does not write, naming it', async () => {
      const refused = (code: string) => ({ name: 'ScanError', code, file: CEREBNET_FILE });
      await expect(build(mgh(lobules()))).rejects.toMatchObject(refused('subregionFile'));
      await expect(build(await mghToNifti(mgh(lobules(), GRID, 0.8)))).rejects.toMatchObject(
        refused('subregionGrid'),
      );
      // Vermis crus I, which FreeSurfer's colour table names and CerebNet does not write.
      await expect(
        build(await mghToNifti(mgh(cube(lobules(), 609, [140, 120, 120])))),
      ).rejects.toMatchObject(refused('subregionLabels'));
    }, 120_000);
  });
});
