import model from '../../../../../../config/model.yaml';
import donors from '../../../../../../data/donor-sections.json' with { type: 'json' };

type Text = Record<'en' | 'fr', string>;
interface Settings {
  merged_labels: { label: number; name: string; labels: number[]; notes: Text }[];
  label_notes: { labels: number[]; notes: Text }[];
  published_atlas_note: Text;
}

const { nextbrain } = model as { nextbrain: Settings };

/** The labels drawn as one structure, under a label outside NextBrain's codes. */
export const [MERGED] = nextbrain.merged_labels as [Settings['merged_labels'][number]];

/** Said of every NextBrain region on a scan. */
const POSITION: Text = {
  en: 'Estimated by fitting an atlas to your scan. Not for diagnosis or targeting.',
  fr: 'Estimée en ajustant un atlas à votre IRM. Ni pour le diagnostic, ni pour le ciblage.',
};

const dice = donors.labels as Record<string, { same_code_dice: number }>;

/**
 * What a region's sheet says of its label: how it was placed, then what the published levels say of
 * the simplified atlas on every brain (brain_model/labels/nextbrain.py `region_notes`).
 */
export function regionNotes(code: number): Text {
  const notes = [POSITION];
  if (code === MERGED.label) notes.push(MERGED.notes);
  for (const { labels, notes: note } of nextbrain.label_notes)
    if (labels.includes(code)) notes.push(note);
  const shared = dice[code]?.same_code_dice;
  if (shared !== undefined && shared < donors.correspondence_floor) {
    const figure = shared.toFixed(2);
    const { en, fr } = nextbrain.published_atlas_note;
    notes.push({
      en: en.replace('{dice}', figure),
      fr: fr.replace('{dice}', figure.replace('.', ',')),
    });
  }
  return { en: notes.map(({ en }) => en).join(' '), fr: notes.map(({ fr }) => fr).join(' ') };
}
