import { encodeCsv } from '../csv.ts';
import {
  receptorText,
  type Fingerprint,
  type ReceptorFingerprints,
  type Receptor,
  type Transmitter,
} from './receptor-fingerprints.ts';

export const RECEPTOR_LICENCE = 'CC BY-NC-SA 4.0';

export interface Reading {
  sample: Fingerprint;
  mean: number | null;
  sd: number | null;
  status: 'reported' | 'withheld' | 'unpublished' | 'unmeasured';
  share: number | null;
}

export interface ReceptorSeries {
  receptor: Receptor;
  transmitter: Transmitter;
  readings: Reading[];
  measured: number;
}

/** Each original EBRAINS dataset contributes once, even if several Planum labels use it. */
export function receptorSeries(data: ReceptorFingerprints): ReceptorSeries[] {
  return data.transmitters.flatMap((transmitter) =>
    transmitter.receptors.map((receptor) => {
      const id = receptor.id;
      const maximum = Math.max(...data.datasets.map((sample) => sample.receptors[id]?.mean ?? 0));
      const readings = data.datasets.map((sample): Reading => {
        const density = sample.receptors[id];
        if (!density) return { sample, mean: null, sd: null, share: null, status: 'unmeasured' };
        const suppressed = data.withheld.some((w) => w.dataset === sample.key && w.receptor === id);
        return {
          sample,
          mean: density.mean,
          sd: density.sd,
          share: density.mean / maximum,
          status: density.sd !== null ? 'reported' : suppressed ? 'withheld' : 'unpublished',
        };
      });
      // Stable within ties. Keep unmeasured samples in their original order at the end.
      readings.sort((a, b) => (b.mean ?? -1) - (a.mean ?? -1));
      return {
        receptor,
        transmitter,
        readings,
        measured: readings.filter((r) => r.mean !== null).length,
      };
    }),
  );
}

export interface ReceptorPair {
  series: ReceptorSeries;
  a: Reading;
  b: Reading | null;
  difference: number | null;
}

/** Difference of published means for the same receptor only. The samples need not be paired. */
export function receptorPairs(
  series: ReceptorSeries[],
  first: Fingerprint,
  second?: Fingerprint,
): ReceptorPair[] {
  return series.map((s) => {
    const a = s.readings.find((r) => r.sample.key === first.key)!;
    const b =
      second && second.key !== first.key
        ? (s.readings.find((r) => r.sample.key === second.key) ?? null)
        : null;
    return {
      series: s,
      a,
      b,
      difference: a.mean !== null && b?.mean != null ? b.mean - a.mean : null,
    };
  });
}

export function sampleInfo(sample: Fingerprint) {
  const ages = sample.donors.map((d) => d.age_years);
  const low = Math.min(...ages);
  const high = Math.max(...ages);
  return {
    donors: ages.length,
    ages: low === high ? String(low) : low + '–' + high,
    left: sample.hemispheres.left,
    right: sample.hemispheres.right,
  };
}

function record(data: ReceptorFingerprints, series: ReceptorSeries, reading: Reading) {
  const { sample } = reading;
  const info = sampleInfo(sample);
  const creators = sample.documented_by.map((key) => data.sources[key]!.creators).find(Boolean);
  return {
    dataset: sample.key,
    sampled_area: sample.measured_in,
    part: sample.part ?? '',
    transmitter: series.transmitter.name,
    receptor_id: series.receptor.id,
    receptor: receptorText(series.receptor),
    unit: data.unit,
    mean: reading.mean ?? '',
    sd: reading.sd ?? '',
    sd_status: reading.status,
    dataset_donors: info.donors,
    dataset_age_years: info.ages,
    dataset_hemispheres_left: info.left,
    dataset_hemispheres_right: info.right,
    source: sample.doi,
    documentation: sample.documented_by.map((key) => data.sources[key].doi).join(' '),
    attribution: `${creators ?? 'Zilles, Palomero-Gallagher et al.'} · EBRAINS · tabulated by Planum`,
    licence: RECEPTOR_LICENCE,
  };
}

export function profileCsv(data: ReceptorFingerprints, pairs: ReceptorPair[]) {
  return encodeCsv(
    pairs.flatMap(({ series, a, b, difference }) => [
      { ...record(data, series, a), role: 'A', mean_b_minus_a: '' },
      ...(b ? [{ ...record(data, series, b), role: 'B', mean_b_minus_a: difference ?? '' }] : []),
    ]),
  );
}

export function seriesCsv(data: ReceptorFingerprints, series: ReceptorSeries) {
  return encodeCsv(series.readings.map((r) => record(data, series, r)));
}
