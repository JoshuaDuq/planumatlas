/**
 * FreeSurfer aseg structures in standard French anatomical nomenclature,
 * with French navigation systems.
 */
import type { StructureLabel } from './structure-groups.ts';

export const STRUCTURE_LABELS_FR: Record<string, StructureLabel> = {
  'Left-Lateral-Ventricle': { name: 'Ventricule latéral', system: 'Ventricules et LCR' },
  'Right-Lateral-Ventricle': { name: 'Ventricule latéral', system: 'Ventricules et LCR' },
  'Left-Inf-Lat-Vent': {
    name: 'Corne temporale du ventricule latéral',
    system: 'Ventricules et LCR',
  },
  'Right-Inf-Lat-Vent': {
    name: 'Corne temporale du ventricule latéral',
    system: 'Ventricules et LCR',
  },
  '3rd-Ventricle': { name: 'Troisième ventricule', system: 'Ventricules et LCR' },
  '4th-Ventricle': { name: 'Quatrième ventricule', system: 'Ventricules et LCR' },
  'Left-choroid-plexus': { name: 'Plexus choroïde', system: 'Ventricules et LCR' },
  'Right-choroid-plexus': { name: 'Plexus choroïde', system: 'Ventricules et LCR' },

  'Left-Caudate': { name: 'Noyau caudé', system: 'Ganglions de la base' },
  'Right-Caudate': { name: 'Noyau caudé', system: 'Ganglions de la base' },
  'Left-Putamen': { name: 'Putamen', system: 'Ganglions de la base' },
  'Right-Putamen': { name: 'Putamen', system: 'Ganglions de la base' },
  'Left-Pallidum': { name: 'Globus pallidus', system: 'Ganglions de la base' },
  'Right-Pallidum': { name: 'Globus pallidus', system: 'Ganglions de la base' },
  'Left-Accumbens-area': { name: 'Noyau accumbens', system: 'Ganglions de la base' },
  'Right-Accumbens-area': { name: 'Noyau accumbens', system: 'Ganglions de la base' },

  'Left-Hippocampus': { name: 'Hippocampe', system: 'Limbique' },
  'Right-Hippocampus': { name: 'Hippocampe', system: 'Limbique' },
  'Left-Amygdala': { name: 'Amygdale', system: 'Limbique' },
  'Right-Amygdala': { name: 'Amygdale', system: 'Limbique' },

  'Left-Thalamus-Proper': { name: 'Thalamus', system: 'Diencéphale' },
  'Right-Thalamus-Proper': { name: 'Thalamus', system: 'Diencéphale' },
  'Left-VentralDC': { name: 'Diencéphale ventral', system: 'Diencéphale' },
  'Right-VentralDC': { name: 'Diencéphale ventral', system: 'Diencéphale' },
  'Optic-Chiasm': { name: 'Chiasma optique', system: 'Diencéphale' },

  'Left-Cerebellum-Cortex': { name: 'Cortex cérébelleux', system: 'Cervelet' },
  'Right-Cerebellum-Cortex': { name: 'Cortex cérébelleux', system: 'Cervelet' },
  'Left-Cerebellum-White-Matter': { name: 'Substance blanche cérébelleuse', system: 'Cervelet' },
  'Right-Cerebellum-White-Matter': { name: 'Substance blanche cérébelleuse', system: 'Cervelet' },

  'Brain-Stem': { name: 'Tronc cérébral', system: 'Tronc cérébral' },

  CC_Anterior: { name: 'Corps calleux, antérieur', system: 'Corps calleux' },
  CC_Mid_Anterior: { name: 'Corps calleux, médio-antérieur', system: 'Corps calleux' },
  CC_Central: { name: 'Corps calleux, central', system: 'Corps calleux' },
  CC_Mid_Posterior: { name: 'Corps calleux, médio-postérieur', system: 'Corps calleux' },
  CC_Posterior: { name: 'Corps calleux, postérieur', system: 'Corps calleux' },

  'Left-Lesion': { name: 'Lésion', system: 'Lésion' },
  'Right-Lesion': { name: 'Lésion', system: 'Lésion' },
};
