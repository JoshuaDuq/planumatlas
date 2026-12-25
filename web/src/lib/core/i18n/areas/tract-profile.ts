/** What a tract's profile says beyond its numbers. The keys are tract ids without their side. */
export const en = {
  shared: (tract: string, left: string, right: string) =>
    `Streamlines also in ${tract}: ${left} left, ${right} right.`,
  tracts: {
    af: 'the arcuate fasciculus',
    slf: 'the superior longitudinal fasciculus',
    ilf: 'the inferior longitudinal fasciculus',
    mdlf: 'the middle longitudinal fasciculus',
  },
  notes: {
    cst: 'On the motor strip, most streamlines end in the leg area, few in the hand area and almost none in the face area. Tractography resolves the lateral corticospinal fibres poorly where they cross other bundles.',
    cg: 'Almost only the dorsal cingulum: few streamlines reach the parahippocampal gyrus. The MNI template’s bundle includes the parahippocampal parts.',
    mcp: 'Its streamlines run from one cerebellar hemisphere to the other through the pons. Pontocerebellar fibres start in the pontine nuclei, and most cross to the opposite hemisphere. The streamlines do not show where they start.',
  },
};

export const fr: typeof en = {
  shared: (tract: string, left: string, right: string) =>
    `Trajectoires aussi présentes dans ${tract}\u202f: ${left} à gauche, ${right} à droite.`,
  tracts: {
    af: 'le faisceau arqué',
    slf: 'le faisceau longitudinal supérieur',
    ilf: 'le faisceau longitudinal inférieur',
    mdlf: 'le faisceau longitudinal moyen',
  },
  notes: {
    cst: 'Sur la bande motrice, la plupart des trajectoires se terminent dans l’aire de la jambe, peu dans l’aire de la main et presque aucune dans l’aire du visage. La tractographie résout mal les fibres corticospinales latérales là où elles croisent d’autres faisceaux.',
    cg: 'Presque uniquement la partie dorsale du cingulum\u202f: peu de trajectoires atteignent le gyrus parahippocampique. Le faisceau du gabarit MNI comprend les parties parahippocampiques.',
    mcp: 'Ses trajectoires vont d’un hémisphère cérébelleux à l’autre en passant par le pont. Les fibres pontocérébelleuses partent des noyaux du pont, et la plupart croisent vers l’hémisphère opposé. Les trajectoires ne montrent pas ce point de départ.',
  },
};
