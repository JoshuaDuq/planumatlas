import model from '../../../../../../config/model.yaml';

export type Text = Record<'en' | 'fr', string>;

/** NextBrain labels drawn as one solid, under a label outside NextBrain's codes, coloured as the first. */
interface Group {
  label: number;
  name: string;
  labels: number[];
}

interface Settings {
  merged_labels: [Group & { notes: Text }];
  fields: { notes: Text; groups: Group[] };
  whole_shapes: {
    minimum_main_piece: number;
    agreement_distance_mm: number;
    minimum_agreement: number;
    minimum_shape_on_label: number;
    /** By NextBrain label, SuperSynth's left and right ones. */
    tissue_labels: Record<string, [number, number]>;
  };
  label_notes: { labels: number[]; notes: Text }[];
  published_atlas_note: Text;
}

/** The published levels' rules. */
export const { nextbrain: SETTINGS } = model as { nextbrain: Settings };
