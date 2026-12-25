import donors from '../../../../../../data/donor-sections.json' with { type: 'json' };
import { SETTINGS, type Text } from './settings.ts';

const NOT_CLINICAL: Text = {
  en: 'Not for diagnosis or targeting.',
  fr: 'Ni pour le diagnostic, ni pour le ciblage.',
};
/** Said of every region NextBrain places. */
const POSITION: Text = {
  en: `Estimated by fitting an atlas to your scan. ${NOT_CLINICAL.en}`,
  fr: `Estimée en ajustant un atlas à votre IRM. ${NOT_CLINICAL.fr}`,
};
const TISSUE: Text = {
  en: 'Shape from SuperSynth’s automatic segmentation of your scan, in the same folder: NextBrain’s atlas holds too little of the fornix. It can overlap its neighbours. A 3D cut shows this shape; the outline on the linked MRI is NextBrain’s own label, estimated from the atlas.',
  fr: 'Forme tirée de la segmentation automatique de votre IRM par SuperSynth, dans le même dossier : l’atlas NextBrain contient trop peu du fornix. Elle peut chevaucher ses voisines. Une coupe 3D montre cette forme ; le contour sur l’IRM liée est l’étiquette de NextBrain, estimée d’après l’atlas.',
};
const NO_TISSUE: Text = {
  en: 'Drawn from NextBrain’s own label, which holds only part of the fornix. On each side, the label must be large enough to draw and the SuperSynth shape must be sufficiently intact and close to it.',
  fr: 'Représenté d’après l’étiquette de NextBrain, qui ne contient qu’une partie du fornix. De chaque côté, l’étiquette doit être assez grande pour être représentée et la forme de SuperSynth doit être suffisamment intacte et proche de celle-ci.',
};
const IN_PIECES: Text = {
  en: 'Drawn in separate pieces, because NextBrain’s label breaks up here. The gaps may come from the segmentation rather than the anatomy.',
  fr: 'Représentée en morceaux séparés, parce que l’étiquette de NextBrain se fragmente ici. Les interruptions peuvent venir de la segmentation plutôt que de l’anatomie.',
};

const dice = donors.labels as Record<string, { same_code_dice: number }>;

/**
 * What a region's sheet says of its label: how it was placed and `drawn`, then what the published
 * levels say of the simplified atlas on every brain (brain_model/labels/nextbrain.py `region_notes`).
 */
export function regionNotes(code: number, drawn?: { tissue: boolean; broken: boolean }): Text {
  const { merged_labels, fields, whole_shapes, label_notes, published_atlas_note } = SETTINGS;
  const isTissue = code in whole_shapes.tissue_labels;
  const notes = [isTissue && drawn?.tissue ? NOT_CLINICAL : POSITION];
  for (const { label, notes: note } of merged_labels) if (label === code) notes.push(note);
  if (fields.groups.some(({ label }) => label === code)) notes.push(fields.notes);
  if (drawn && isTissue) notes.push(drawn.tissue ? TISSUE : NO_TISSUE);
  if (drawn?.broken) notes.push(IN_PIECES);
  for (const { labels, notes: note } of label_notes) if (labels.includes(code)) notes.push(note);
  const shared = dice[code]?.same_code_dice;
  if (shared !== undefined && shared < donors.correspondence_floor) {
    const figure = shared.toFixed(2);
    notes.push({
      en: published_atlas_note.en.replace('{dice}', figure),
      fr: published_atlas_note.fr.replace('{dice}', figure.replace('.', ',')),
    });
  }
  return { en: notes.map(({ en }) => en).join(' '), fr: notes.map(({ fr }) => fr).join(' ') };
}
