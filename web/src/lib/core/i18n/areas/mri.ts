import * as viewport from './viewport.ts';

/**
 * The names the linked MRI gives its tissue labels. The orientation
 * letters it draws are the `orientation` area.
 */
export const en = {
  tissueNames: {
    Unknown: 'Unlabelled',
    '???': 'Unlabelled',
    'Left-Cerebral-White-Matter': viewport.en.cerebralWhiteMatter,
    'Right-Cerebral-White-Matter': viewport.en.cerebralWhiteMatter,
    'Left-Cerebral-Cortex': 'Left cerebral cortex',
    'Right-Cerebral-Cortex': 'Right cerebral cortex',
    CSF: 'Cerebrospinal fluid (CSF)',
    'Left-vessel': 'Cerebral vessel',
    'Right-vessel': 'Cerebral vessel',
    'WM-hypointensities': 'White matter hypointensities',
    ctx_lh_Medial_wall: 'Medial wall',
    ctx_rh_Medial_wall: 'Medial wall',
  },
};

export const fr: typeof en = {
  tissueNames: {
    Unknown: 'Non étiqueté',
    '???': 'Non étiqueté',
    'Left-Cerebral-White-Matter': viewport.fr.cerebralWhiteMatter,
    'Right-Cerebral-White-Matter': viewport.fr.cerebralWhiteMatter,
    'Left-Cerebral-Cortex': 'Cortex cérébral gauche',
    'Right-Cerebral-Cortex': 'Cortex cérébral droit',
    CSF: 'Liquide cérébro-spinal (LCS)',
    'Left-vessel': 'Vaisseau cérébral',
    'Right-vessel': 'Vaisseau cérébral',
    'WM-hypointensities': 'Hypointensités de la substance blanche',
    ctx_lh_Medial_wall: 'Paroi médiale',
    ctx_rh_Medial_wall: 'Paroi médiale',
  },
};
