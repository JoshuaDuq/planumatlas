import type { CoordinateSpaces, Language, Vec3 } from '../../types/index.ts';
import type { Coordinate } from '../coordinates/parse.ts';
import { readoutOf } from '../coordinates/readout.ts';
import { enteredPoint, enteredSpace } from '../coordinates/space-wording.ts';
import { formatRas, grouped, withUnit } from '../format.ts';
import { framed, t, templateCopy } from '../i18n/index.ts';
import type { Circuit } from '../learning/catalog.ts';
import { bundleName } from '../tracts.ts';

/** Bundles named one by one; the rest are counted. */
const NAMED = 3;

/** What the stage shows besides its regions and paints. */
export interface StageFacts {
  /** The open circuit, and its landmark, or null on the whole route. */
  circuit: { circuit: Circuit; step: number | null } | null;
  /** The bundles drawn, in the catalog's order. */
  bundles: readonly Parameters<typeof bundleName>[0][];
  sphere: { centre: Vec3; radius: number } | null;
  /** The published coordinate the sphere marks, or null for a lesion. */
  coordinate: { entered: Coordinate; space: string; map?: string } | null;
  /** The published templates; an anatomy without them marks no coordinate. */
  spaces: CoordinateSpaces | undefined;
}

/** One thing on the stage, as its panel names it, with what identifies it. */
export interface OnStage {
  title: string;
  details: string[];
}

/** The stage's circuit, tracts, coordinate or lesion in words, for an image or a frame with no panel. */
export function onStage(lang: Language, facts: StageFacts): OnStage[] {
  const copy = t(lang, 'viewport').onStage;
  const shown: OnStage[] = [];
  if (facts.circuit) {
    const { circuit, step } = facts.circuit;
    // Numbered as the route's marks are.
    const landmarks = circuit.steps.map((one, index) => `${index + 1} ${one.name[lang]}`);
    shown.push({
      title: circuit.name[lang],
      details: step === null ? landmarks : [landmarks[step]!],
    });
  }
  if (facts.bundles.length) {
    // The names' own dots would read as the caption's, which part its facts.
    const names = facts.bundles.map((bundle) => bundleName(bundle, lang).replaceAll(' · ', ', '));
    // A count of one would take the room of the name it hides.
    const named = names.length > NAMED + 1 ? names.slice(0, NAMED) : names;
    const rest = names.length - named.length;
    shown.push({ title: copy.tracts, details: rest ? [...named, copy.more(rest)] : named });
  }
  if (facts.sphere) {
    const { sphere, coordinate, spaces } = facts;
    const readout = readoutOf(spaces);
    // The template's positions are its own millimetres; the sphere is measured as drawn.
    const radius = (readout.mni ? templateCopy(lang) : copy).radius(
      withUnit(grouped(sphere.radius), 'mm', lang),
    );
    if (coordinate) {
      const wording = t(lang, 'coordinate');
      const point = enteredPoint(coordinate.entered, lang);
      shown.push({
        title: coordinate.map ? wording.peakTitle(coordinate.map) : wording.reportTitle,
        details: [wording.entered(point, enteredSpace(spaces!, coordinate.space, lang)), radius],
      });
    } else {
      const centre = (readout.mni ? templateCopy(lang) : t(lang, 'lesionTool')).centre(
        framed(formatRas(readout.point([...sphere.centre]), lang), lang, readout.mni),
      );
      shown.push({ title: copy.lesion, details: [centre, radius] });
    }
  }
  return shown;
}
