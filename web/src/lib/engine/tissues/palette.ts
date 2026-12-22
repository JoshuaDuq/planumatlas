import { Color, SRGBColorSpace } from 'three';
import type {
  DisplaySettings,
  ModelState,
  Region,
  RegionHemisphere,
  Rgb,
} from '../../types/index.ts';
import { MAP_ATLASES } from '../../core/catalog/cut-labels.ts';
import { familyColor } from '../../core/catalog/lobe-families.ts';
import { lobeColor } from '../../core/catalog/lobes.ts';
import { dominantNetwork } from '../../core/catalog/networks.ts';
import type { CabNpPartition } from '../../core/catalog/networks.ts';
import type { Networks17Shares } from '../../core/catalog/networks-17.ts';
import { belongsToDetail, internalSystemAllows } from '../../core/catalog/visibility.ts';
import { ghostColor, greyed, stageLegible, tissueColor } from '../render/materials.ts';
import type { TissuePalette } from '../render/materials.ts';
import { majorityTerritoryColor } from '../render/network-colors.ts';
import type { NetworkMetadata } from '../render/network-colors.ts';

/** One entry of a cut atlas's label table (`tissue-labels.json`). */
export interface Label {
  source_label_id: number;
  region_id: string | null;
  kind: string;
  hemisphere: RegionHemisphere;
  color: Rgb;
  name?: string;
}

/** The display settings a label's colour and visibility depend on, and the selection a focus holds. */
export type PaletteState = DisplaySettings & Pick<ModelState, 'selectedRegion'>;

type GhostState = Pick<PaletteState, 'focused' | 'ghostedAround' | 'selectedRegion' | 'paint'>;

/** Whether any region is drawn as a grey ghost: under Focus, or around a whole route or Tracts. */
export const ghosting = (state: Pick<GhostState, 'focused' | 'ghostedAround'>) =>
  state.focused || Boolean(state.ghostedAround);

/** What decides which regions are ghosts, as one value; a cut repaints when it changes. */
export const ghostKey = (state: GhostState) =>
  ghosting(state)
    ? JSON.stringify([
        state.focused,
        state.ghostedAround && [...state.ghostedAround].sort(),
        state.selectedRegion?.id ?? null,
      ])
    : null;

/** Whether a ghost greys this region: never the selection, its constituents or a paint's regions. */
export function ghosted(regionId: string | null | undefined, state: GhostState): boolean {
  if (!ghosting(state)) return false;
  if (!regionId) return true;
  if (state.paint?.colors.has(regionId)) return false;
  const selection = state.selectedRegion;
  if (regionId === selection?.id || selection?.constituent_regions?.includes(regionId)) {
    return false;
  }
  return state.focused || !state.ghostedAround!.has(regionId);
}

/** Yeo's 17 networks' published colours and each region's shares of them (`networks-17.json`). */
export interface Networks17Colours {
  colors: Readonly<Record<string, Rgb>>;
  shares: Networks17Shares;
}

/** The catalog data a label's colour can come from. */
export interface PaletteLookup {
  regions?: ReadonlyMap<string, Region>;
  networks?: Pick<NetworkMetadata, 'colors'>;
  /** Present once the 17 networks' counts have downloaded, which their colouring waits for. */
  networks17?: Networks17Colours;
  cabNp?: CabNpPartition;
  /** The arterial territories' palette, by territory id. */
  territories?: readonly { id: string; color: Rgb }[];
  /** `gatherersAt` the detail level shown. */
  gatherers?: ReadonlyMap<string, string>;
}

/** By label region, the solid a detail level draws over several of them: CA1 over its layers. */
export function gatherersAt(
  regions: ReadonlyMap<string, Region>,
  detail: string,
): Map<string, string> {
  const gatherers = new Map<string, string>();
  for (const region of regions.values()) {
    if (!region.constituent_regions || !belongsToDetail(region, detail)) continue;
    for (const part of region.constituent_regions) gatherers.set(part, region.id);
  }
  return gatherers;
}

/** A number for each region that gathers others, from 2: a palette's alpha, 1 for any other label. */
export function gathererNumbers(regions: ReadonlyMap<string, Region>): Map<string, number> {
  const numbers = new Map<string, number>();
  for (const { id, constituent_regions } of regions.values()) {
    if (constituent_regions) numbers.set(id, numbers.size + 2);
  }
  return numbers;
}

const gathererOf = (label: Label, lookup?: PaletteLookup) =>
  label.region_id == null ? undefined : lookup?.gatherers?.get(label.region_id);

export function labelVisible(label: Label, state: PaletteState, lookup?: PaletteLookup): boolean {
  if (label.region_id != null && state.hiddenRegions?.has(label.region_id)) return false;
  const gatherer = gathererOf(label, lookup);
  if (gatherer && state.hiddenRegions?.has(gatherer)) return false;
  const region = label.region_id == null ? undefined : lookup?.regions?.get(label.region_id);
  if (region && !internalSystemAllows(region, state)) return false;
  if (label.source_label_id === 0 && label.kind !== 'cortex') return false;
  if (state.isolatedRegion) {
    return label.region_id === state.isolatedRegion || gatherer === state.isolatedRegion;
  }
  if (
    state.hemisphere !== 'both' &&
    label.hemisphere !== 'midline' &&
    label.hemisphere !== state.hemisphere
  )
    return false;
  // Aseg cerebral white matter has no region id. Map regions can reuse its source numbers.
  if (label.kind === 'cortex' || (!label.region_id && [2, 41].includes(label.source_label_id))) {
    return state.cortexVisible && state.cortexOpacity > 0;
  }
  return true;
}

/** Whether a cut face shows the parcellation's own published colours. */
export const usesAtlasColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'atlas';

/** Whether a cut face carries the network colours the surface is carrying. */
export const usesNetworkColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'network';

/** Whether a cut face carries the colours of Yeo's 17 networks the surface is carrying. */
export const usesNetwork17Colors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'network-17';

/** Whether a cut face carries the arterial territory colours the surface is carrying. */
export const usesTerritoryColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'territory';

/** Whether a cut face carries the striatal networks, voxel by voxel, and nothing else. */
export const usesStriatalColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'striatal';

/** Whether a cut face carries the cerebellar functional regions, voxel by voxel, and nothing else. */
export const usesCerebellarColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'cerebellar';

/** Whether a cut face carries CAB-NP's colours, which only HCP-MMP's areas have. */
export const usesCabNpColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'cab-np';

/** Whether a cut face carries the lobe colours the surface is carrying. */
export const usesLobeColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'lobe';

/** Whether a cut face carries the lobe-family region colours the surface is carrying. */
export const usesFamilyColors = (state: Pick<PaletteState, 'surfaceColor'>) =>
  state.surfaceColor === 'lobe-regions';

/** Whether a panel's paint is drawn over the surface colour, on a cut face as on the surface. */
export const usesPaint = (state: Pick<PaletteState, 'paint'>) => Boolean(state.paint);

/** A published sRGB colour, converted the way the surfaces' glTF factors are. */
export const setPublished = (color: Color, [red, green, blue]: Rgb) =>
  color.setRGB(red / 255, green / 255, blue / 255, SRGBColorSpace);

/*
 * The network a cut voxel is painted with.
 *
 * The surface field is per vertex; a label volume has one code per parcel, so
 * a cut can only be coloured by the network that holds most of that parcel.
 * A region split between two networks therefore reads as one colour on the
 * cut and as both on the surface — the cut status says so.
 *
 * Kind is not the test: NextBrain cortical parcels are cut-only tissue
 * labels, but they still have a region record and, when the build has
 * measured them, the same network shares. A region in no network — nuclei,
 * white matter, the medial wall — keeps its tissue colour.
 */
function networkColor(label: Label, { regions, networks }: PaletteLookup = {}): Rgb | null {
  if (!label.region_id) return null;
  const name = dominantNetwork(regions?.get(label.region_id) ?? {});
  return name ? (networks?.colors?.[name] ?? null) : null;
}

/** As `networkColor`, for Yeo's 17 networks: the one holding most of the label's region. */
function network17Color(label: Label, { networks17 }: PaletteLookup = {}): Rgb | null {
  if (!label.region_id || !networks17) return null;
  const name = dominantNetwork({ networks: networks17.shares.get(label.region_id) });
  return name ? (networks17.colors[name] ?? null) : null;
}

/*
 * The territory a cut voxel is painted with. The arterial cut labels are territories themselves
 * and keep their own colour, and with them on the cut nothing else is recoloured: a voxel the atlas
 * leaves out, or a fluid space, shows its tissue. With other cut labels a region is painted, like
 * networks, with the territory holding most of it, and only when one holds a majority.
 */
function territoryColor(
  label: Label,
  state: PaletteState,
  { regions, territories }: PaletteLookup = {},
): Rgb | null {
  if (!label.region_id || !territories) return null;
  const region = regions?.get(label.region_id);
  if (region?.atlas === 'arterial') return label.color;
  if (state.cutAtlas === 'arterial') return null;
  return majorityTerritoryColor(region, territories);
}

/**
 * What one label looks like, whether a voxel cut or a solid cap paints it.
 *
 * Both paths read this, so a parcel cannot come out one colour on a sampled
 * cut face and another on a geometric one.
 */
export function labelAppearance(
  label: Label,
  state: PaletteState,
  tissuePalette: TissuePalette,
  lookup?: PaletteLookup,
  color = new Color(),
): { color: Color; visible: boolean } {
  // Published colours are sRGB; the surfaces' glTF factors decode to the same, and both are drawn lifted.
  const region = label.region_id ? lookup?.regions?.get(label.region_id) : undefined;
  const family = usesFamilyColors(state) && region ? familyColor(region) : null;
  stageLegible(setPublished(color, family ?? label.color));
  const tissue = {
    ...label,
    kind: corticalLabel(label) ? 'cortex' : label.kind,
    source_name: label.name,
  };
  if (!usesAtlasColors(state) && !usesFamilyColors(state)) {
    color.set(tissueColor(tissue, tissuePalette));
  }
  if (usesNetworkColors(state)) {
    const channels = networkColor(label, lookup);
    // Published sRGB, converted the same way the surface converts it, so a
    // parcel reads as one colour whether it is met on the cut or the surface.
    if (channels) setPublished(color, channels);
  }
  if (usesNetwork17Colors(state)) {
    const channels = network17Color(label, lookup);
    if (channels) setPublished(color, channels);
  }
  if (usesTerritoryColors(state)) {
    const channels = territoryColor(label, state, lookup);
    if (channels) setPublished(color, channels);
  }
  // A volumetric map's own labels keep their colour; every other label keeps its tissue.
  if ((usesStriatalColors(state) || usesCerebellarColors(state)) && label.region_id) {
    const map = MAP_ATLASES[state.surfaceColor as 'striatal' | 'cerebellar'];
    if (region?.atlas === map) setPublished(color, label.color);
  }
  const cabNpNetwork =
    usesCabNpColors(state) && label.region_id ? lookup?.cabNp?.regions[label.region_id] : null;
  if (cabNpNetwork) {
    setPublished(color, lookup!.cabNp!.colors[cabNpNetwork]!);
  }
  // A cut label of a lobe atlas takes its region's lobe; any other label keeps its tissue.
  if (usesLobeColors(state) && label.region_id) {
    const lobe = region ? lobeColor(region) : null;
    if (lobe) setPublished(color, lobe);
  }
  if (state.paint) {
    const painted =
      state.paint.colors.get(label.region_id ?? '') ??
      state.paint.colors.get(gathererOf(label, lookup) ?? '');
    if (painted) setPublished(color, painted);
    else color.set(tissueColor(tissue, tissuePalette));
  }
  if (label.kind === 'cortex' && !label.region_id) color.set(tissuePalette.unlabelled);
  if (ghosted(label.region_id, state)) {
    ghostColor(tissue, tissuePalette, color);
  }
  return { color, visible: labelVisible(label, state, lookup) };
}

/**
 * Whether a label is cerebral cortex in FreeSurfer's naming: Destrieux's parcels, and the
 * Desikan-Killiany block (`ctx-`) NextBrain reuses for its cortex.
 */
export const corticalLabel = (label: Label): boolean =>
  label.kind === 'cortex' || Boolean(label.name?.includes('ctx-'));

/**
 * Palette is independent of slice position, so dragging never rebuilds it. Where the surface
 * atlas's parcels cap the ribbon (`ribbonCapped`), a voxel the sampled atlas calls cortex lies
 * inside the white surface, which makes it white matter, as the cut's surfaces draw it.
 * Alpha is 0 for a hidden label, else its gatherer's number, which the highlight compares.
 */
export function createPalette(
  labels: readonly Label[],
  state: PaletteState,
  tissuePalette: TissuePalette,
  lookup?: PaletteLookup,
  ribbonCapped = false,
): Float32Array {
  const palette = new Float32Array(labels.length * 4);
  const numbers = lookup?.gatherers && gathererNumbers(lookup.regions!);
  const color = new Color();
  for (const [code, label] of labels.entries()) {
    const { visible } = labelAppearance(label, state, tissuePalette, lookup, color);
    if (ribbonCapped && corticalLabel(label)) {
      color.set(tissuePalette.white);
      if (ghosting(state)) greyed(color);
    }
    const alpha = numbers?.get(gathererOf(label, lookup) ?? '') ?? 1;
    palette.set([color.r, color.g, color.b, visible ? alpha : 0], code * 4);
  }
  return palette;
}
