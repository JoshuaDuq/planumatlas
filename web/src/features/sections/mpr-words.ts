/**
 * The words of the Linked MRI dialog (ui/chrome/sections.js:390-407, 528-561): what the crosshair is
 * on, the readout, and the names of the three planes' controls. Pure, so each is tested without a
 * dialog.
 */
import { DESTRIEUX_LABELS } from '../../lib/core/catalog/destrieux-labels.ts';
import { DESTRIEUX_LABELS_FR } from '../../lib/core/catalog/destrieux-labels.fr.ts';
import { STRUCTURE_LABELS } from '../../lib/core/catalog/structure-groups.ts';
import { STRUCTURE_LABELS_FR } from '../../lib/core/catalog/structure-groups.fr.ts';
import { t, templateCopy } from '../../lib/core/i18n/index.ts';
import * as mpr from '../../lib/core/i18n/areas/mpr.ts';
import * as mri from '../../lib/core/i18n/areas/mri.ts';
import type { AgreementCategory } from '../../lib/core/catalog/segmentation-agreement.ts';
import type { MprPlane } from '../../lib/engine/api.ts';
import type { Language, Region } from '../../lib/types/index.ts';

/**
 * The Linked MRI's wording, loaded with it rather than with the page (BUILD-15); English by default.
 * On the MNI template (`mni`) the positions are its own millimetres, and named so.
 */
export function mprCopy(lang: string, mni = false): typeof mpr.en {
  const copy = lang === 'fr' ? mpr.fr : mpr.en;
  if (!mni) return copy;
  const { cuts, mprNote, mprSpace } = templateCopy(lang);
  return { ...copy, ras: cuts.at, space: mprSpace, note: () => mprNote };
}

/** The scan's tissue names, loaded with it too. */
export const mriCopy = (lang: string): typeof mri.en => (lang === 'fr' ? mri.fr : mri.en);

/** The label volume's raw name as the reader's language words it (sections.js:390-407). */
export function sampleName(raw: string, lang: Language): string {
  if (!raw) return '';
  const tissue = mriCopy(lang).tissueNames as Record<string, string>;
  if (tissue[raw]) return tissue[raw];
  const structures = lang === 'fr' ? STRUCTURE_LABELS_FR : STRUCTURE_LABELS;
  if (structures[raw]) return structures[raw].name;
  const clean = raw.replace(/^ctx_[lr]h_/, '');
  const destrieux = lang === 'fr' ? DESTRIEUX_LABELS_FR : DESTRIEUX_LABELS;
  if (destrieux[clean]) return destrieux[clean].name;
  if (raw.endsWith('_ROI')) return raw.replace(/^[LR]_/, '').replace(/_ROI$/, '');
  return raw;
}

/**
 * What is under the crosshair, then where that is (deviations/g5-unlabelled-sample.md): a sample with
 * no name is "Unlabelled". The region the stage's cut labels name there, `cutName`, worded by the
 * caller, is the name; the segmentation's structure and its aseg label number follow the position, as
 * the overlay inks that. Where agreement is shown, the voxel's category follows, so the picture's
 * colours are also said.
 */
export function readoutText(
  position: string,
  sample: {
    name: string;
    labelId: number;
    agreement: AgreementCategory | null;
    cutRegion?: Pick<Region, 'hemisphere'> | null;
  },
  lang: Language,
  cutName: string | null = null,
  mni = false,
): { name: string; details: string[] } {
  let structure = sampleName(sample.name, lang);
  const cutSide = sample.cutRegion?.hemisphere;
  const asegSide = sample.name.startsWith('Left-')
    ? 'left'
    : sample.name.startsWith('Right-')
      ? 'right'
      : null;
  if (cutName && cutSide && cutSide !== 'midline' && asegSide && cutSide !== asegSide) {
    const sides = t(lang, 'sides').words;
    cutName = `${cutName}, ${sides[cutSide]}`;
    // Only the cerebral cortex already carries its side in the translated aseg name.
    if (!sample.name.endsWith('-Cerebral-Cortex')) structure += `, ${sides[asegSide]}`;
  }
  const details = [mprCopy(lang, mni).ras(position)];
  if (structure) {
    const label = `aseg ${sample.labelId}`;
    details.push(cutName && cutName !== structure ? `${structure} (${label})` : label);
  }
  if (sample.agreement) details.push(t(lang, 'agreement').category[sample.agreement]);
  return { name: cutName ?? (structure || mriCopy(lang).tissueNames.Unknown), details };
}

const SIDES = ['top', 'right', 'bottom', 'left'] as const;

export const planeName = (plane: MprPlane, lang: Language): string => mprCopy(lang).labels[plane];

type Side = 'right' | 'left' | 'anterior' | 'posterior' | 'superior' | 'inferior';

/** The side a plane is seen from, by the letter at its panel's right edge. */
const SEEN: Record<MprPlane, Readonly<Record<string, Side>>> = {
  sagittal: { A: 'right', P: 'left' },
  coronal: { L: 'anterior', R: 'posterior' },
  axial: { R: 'superior', L: 'inferior' },
};

/**
 * The convention an axial or coronal panel is drawn in, read off the letter at its left edge: the
 * patient's left on the screen's left is neurological, their right there radiological. A sagittal
 * panel shows no left or right.
 */
export function sideConvention(edges: readonly string[]): 'neurological' | 'radiological' | null {
  const left = edges[3];
  return left === 'L' ? 'neurological' : left === 'R' ? 'radiological' : null;
}

/** The side a panel shows its plane from, read off its edge letters. */
export function seenFrom(plane: MprPlane, edges: readonly string[]): Side {
  const side = SEEN[plane][edges[1]!];
  if (!side) throw new Error(`A ${plane} panel cannot have ${edges[1]} at its right edge.`);
  return side;
}

/** The slider's visible label, and so its name (deviations/g5-slider-label-in-name.md). */
export const positionLabel = (plane: MprPlane, lang: Language): string =>
  mprCopy(lang).positionLabel(planeName(plane, lang));

/** What the Save PNG button says aloud after its visible words (deviations/g5-save-names.md). */
export const saveSuffix = (plane: MprPlane, lang: Language): string =>
  `, ${planeName(plane, lang).toLowerCase()}`;

/** Said once the PNG is handed to the browser (deviations/g5-save-announce.md). */
export const savedAnnouncement = (plane: MprPlane, lang: Language): string =>
  mprCopy(lang).saved(mprCopy(lang).adjective[plane]);

/**
 * A picture's text alternative: how to use it, and which way each edge faces, since the letters are
 * drawn into the bitmap (deviations/g5-canvas-not-interactive.md).
 */
export function canvasName(plane: MprPlane, edges: readonly string[], lang: Language): string {
  const words = mprCopy(lang);
  if (edges.length !== SIDES.length) {
    throw new RangeError(`A section has four edges, not ${edges.length}.`);
  }
  const faces = SIDES.map((side, index) => {
    const letter = edges[index] as keyof typeof words.direction;
    const direction = words.direction[letter];
    if (!direction) throw new RangeError(`Unknown orientation letter: ${letter}`);
    return `${direction} ${words.edges[side]}`;
  });
  const sentence = faces.join(', ');
  return words.canvasAria(
    lang === 'fr' ? words.adjective[plane] : planeName(plane, lang),
    sentence.charAt(0).toUpperCase() + sentence.slice(1),
  );
}

/** The exported image's file name (sections.js:310). */
export function pngFileName(
  subject: string,
  plane: MprPlane,
  offset: number,
  exact = false,
): string {
  const position = exact && !Number.isInteger(offset) ? String(offset) : offset.toFixed(1);
  return `${subject}-${plane}-${position}mm.png`;
}
