import type { Language, Region, Rgb } from '../../types/index.ts';
import { percent } from '../format.ts';
import { CAB_NP_NAMES_FR, NETWORK_NAMES_FR } from './networks.fr.ts';

/** The published CAB-NP partition (`cab-np.json`). */
export interface CabNpPartition {
  id: string;
  atlas: string;
  networks: string[];
  colors: Record<string, Rgb>;
  regions: Record<string, string>;
}

/**
 * Yeo's seven networks: the names readers see, and what a region belongs to.
 *
 * The keys are the published abbreviations the manifest carries. Spelled out
 * here so a reader meets "Somatomotor" rather than "SomMot"; these are the
 * published names, not expansions invented for this viewer.
 */
const NETWORK_NAMES: Record<string, string> = {
  Vis: 'Visual',
  SomMot: 'Somatomotor',
  DorsAttn: 'Dorsal attention',
  SalVentAttn: 'Salience / ventral attention',
  Limbic: 'Limbic',
  Cont: 'Frontoparietal control',
  Default: 'Default mode',
};

/** The three of Yeo's 17 networks that are not one of the seven and a letter. */
const NETWORK_17_NAMES: Record<string, Record<Language, string>> = {
  VisCent: { en: 'Visual central', fr: 'Visuel central' },
  VisPeri: { en: 'Visual peripheral', fr: 'Visuel périphérique' },
  TempPar: { en: 'Temporal parietal', fr: 'Temporo-pariétal' },
};

/**
 * CAB-NP's twelve networks as Ji et al. (2019) name them. Keys are the
 * network names in its published label key, which the partition file carries.
 */
const CAB_NP_NAMES: Record<string, string> = {
  Visual1: 'Primary visual',
  Visual2: 'Secondary visual',
  Somatomotor: 'Somatomotor',
  'Cingulo-Opercular': 'Cingulo-opercular',
  'Dorsal-Attention': 'Dorsal attention',
  Language: 'Language',
  Frontoparietal: 'Frontoparietal',
  Auditory: 'Auditory',
  Default: 'Default mode',
  'Posterior-Multimodal': 'Posterior multimodal',
  'Ventral-Multimodal': 'Ventral multimodal',
  'Orbito-Affective': 'Orbito-affective',
};

/*
 * Hide small contributions to keep the chart readable. This display threshold
 * does not establish whether a contribution is registration error. Shares are
 * never renormalised, so the displayed contributions need not total 100%.
 */
export const MINIMUM_SHARE = 0.05;

export function networkName(key: string, lang: Language = 'en'): string {
  const table = lang === 'fr' ? NETWORK_NAMES_FR : NETWORK_NAMES;
  return table[key] ?? NETWORK_NAMES[key] ?? key;
}

/**
 * One of Yeo's 17 networks under Schaefer's key, as CBIG's table names it: one of the seven's names
 * and a letter (`DefaultA`), or a name of its own; null for a key that is neither.
 */
export function network17Name(key: string, lang: Language = 'en'): string | null {
  if (NETWORK_17_NAMES[key]) return NETWORK_17_NAMES[key][lang];
  const lettered = /^(SomMot|DorsAttn|SalVentAttn|Limbic|Cont|Default)([ABC])$/.exec(key);
  return lettered ? `${networkName(lettered[1]!, lang)} ${lettered[2]}` : null;
}

export function cabNpName(key: string, lang: Language = 'en'): string {
  const name = (lang === 'fr' ? CAB_NP_NAMES_FR : CAB_NP_NAMES)[key];
  if (!name) throw new Error(`Unknown CAB-NP network: ${key}`);
  return name;
}

/** The published CAB-NP partition, checked against the regions it assigns. */
export function validateCabNp(
  partition: CabNpPartition,
  regions: ReadonlyMap<string, Region>,
): CabNpPartition {
  if (partition?.id !== 'cab-np' || !Array.isArray(partition.networks)) {
    throw new Error('Invalid CAB-NP partition.');
  }
  for (const network of partition.networks) {
    cabNpName(network);
    if (partition.colors?.[network]?.length !== 3)
      throw new Error(`CAB-NP network has no colour: ${network}`);
  }
  for (const [id, network] of Object.entries(partition.regions ?? {})) {
    if (regions.get(id)?.atlas !== partition.atlas || !partition.networks.includes(network)) {
      throw new Error(`Invalid CAB-NP assignment: ${id}`);
    }
  }
  return partition;
}

/** A region's networks, largest share first, below-threshold shares hidden. */
export function networksOf(
  region: Pick<Region, 'networks'> | null | undefined,
  minimum = MINIMUM_SHARE,
) {
  return (region?.networks ?? []).filter((share) => share.fraction >= minimum);
}

/** A striatal structure's network shares (Choi et al. 2012), largest first, below-threshold shares hidden. */
export function striatalNetworksOf(
  region: Pick<Region, 'striatal_networks'> | null | undefined,
  minimum = MINIMUM_SHARE,
) {
  return (region?.striatal_networks ?? []).filter((share) => share.fraction >= minimum);
}

/**
 * A region's network in a few words: its largest cortical or striatal share with its percentage, else
 * the one CAB-NP network that assigns the whole HCP-MMP area; null for a region in none.
 */
export function networkHeadline(
  region: Region | null,
  cabNp: CabNpPartition | null,
  lang: Language,
): string | null {
  type Share = NonNullable<Region['networks']>[number];
  const top = [...networksOf(region), ...striatalNetworksOf(region)].reduce<Share | null>(
    (best, share) => (best && best.fraction >= share.fraction ? best : share),
    null,
  );
  if (top) {
    const share = `${networkName(top.network, lang)} ${percent(top.fraction, lang)}`;
    // These atlases can group the same area under CAB-NP or Yeo 17 in the heading.
    return region?.atlas === 'hcp-mmp' || region?.atlas === 'schaefer' ? `Yeo 7 · ${share}` : share;
  }
  const assigned = region ? (cabNp?.regions[region.id] ?? null) : null;
  return assigned ? cabNpName(assigned, lang) : null;
}

/** The samples counted by the build, excluding samples assigned to no network. */
export function networkBasis(region: {
  id?: string;
  atlas?: string;
  kind?: string;
}): 'vertices' | 'voxels' | 'territory' {
  if (['destrieux', 'desikan', 'hcp-mmp', 'julich', 'schaefer'].includes(region.atlas ?? ''))
    return 'vertices';
  if (region.atlas === 'nextbrain' && region.kind === 'tissue-region') return 'voxels';
  // A striatal network region is that network's striatal territory, whole.
  if (region.atlas === 'choi') return 'territory';
  throw new Error(`Unknown network composition basis for ${region.id ?? region.atlas}.`);
}

/** The network a region mostly belongs to, or null if it belongs to none. */
export function dominantNetwork(region: Pick<Region, 'networks'>): string | null {
  return networksOf(region)[0]?.network ?? null;
}

/** The published colour as CSS. The manifest holds sRGB, which is what CSS wants. */
export const networkCss = (channels: Rgb) => `rgb(${channels[0]} ${channels[1]} ${channels[2]})`;
