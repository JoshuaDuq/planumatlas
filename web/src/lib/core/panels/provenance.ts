import type { Language, Manifest } from '../../types/index.ts';
import { domainName, type NeuropsychDomains } from '../catalog/neuropsych-domains.ts';
import { decimal, grouped, withUnit } from '../format.ts';
import * as words from '../i18n/areas/provenance.ts';
import { atlasSwitchLabel, scanCopy, t, templateCopy } from '../i18n/index.ts';
import { oneBrainHref } from '../methods.ts';
import { share, warpRefusal } from '../coordinates/space-wording.ts';
import { nativeSpace } from '../coordinates/spaces.ts';
import { NEXTBRAIN_LEVEL, SCAN_ANATOMY } from '../assets/local-anatomy.ts';
import { ownTractIds } from '../diffusion/catalogs.ts';
import { checkedParcels, type LesionCheck } from './checked-parcels.ts';
import { citationOf, linkOf, type ListedWork } from './citations.ts';

export interface ProvenanceLink {
  href: string;
  text: string;
  mono?: boolean;
}

/** One fact of the provenance sheet: a name, a note under it, and the citation that backs it. */
export interface ProvenanceItem {
  text?: string;
  note?: string | null;
  mono?: boolean;
  link?: ProvenanceLink | null;
}

export interface ProvenanceRow {
  label: string;
  items: ProvenanceItem[];
}

/** The fields of a published section the sheet reads. */
interface Described {
  label?: string;
  citation?: string;
  license?: string;
  license_url?: string;
  license_file?: string;
  citations?: string[];
}

/** A URL as a reader scans it: no scheme, no trailing slash. */
export const shortUrl = (url: unknown): string =>
  String(url)
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');

const link = (href: string | undefined) => (href ? { href, text: shortUrl(href) } : null);

/** Every lesion check of a domain, as one note. */
function lesionCheck(checks: readonly LesionCheck[], lang: Language): string {
  const copy = t(lang, 'domains');
  if (!checks.length) return copy.noLesionCheck;
  return copy.lesionCheck(
    checks.map((check) =>
      copy.lesionItem(
        check.deficit_name[lang],
        check.references.join(', '),
        checkedParcels(check, lang, (mapping) => mapping.source_name),
      ),
    ),
  );
}

/** The deep-structure and cortex overlaps a template registration was scored by. */
interface TemplateChecks {
  subcortical_dice: Record<string, number>;
  cortex_dice: number;
}

const median = (values: readonly number[]) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
};

/**
 * Every group map a volume registration carries onto this brain, each with what was measured of
 * its own registration, after the benchmark that sets what a small structure may take from one.
 */
function registeredMaps(manifest: Partial<Manifest>, lang: Language): ProvenanceItem[] {
  const copy = lang === 'fr' ? words.fr : words.en;
  const dice = (value: number) => decimal(value, 2, lang);
  const mm = (value: number) => withUnit(decimal(value, 1, lang, { trim: true }), 'mm', lang);
  const mm3 = (value: number) => withUnit(grouped(value), 'mm³', lang);
  const deep = (checks: Record<string, unknown>) => {
    const { subcortical_dice, cortex_dice } = checks as unknown as TemplateChecks;
    return copy.registeredChecks.deep(
      dice(median(Object.values(subcortical_dice))),
      dice(cortex_dice),
    );
  };
  /** A map's own check under its licence and paper. */
  const map = (
    { label, license, citation }: { label: string; license: string; citation: string },
    check: string,
  ): ProvenanceItem => ({ text: label, note: `${license} · ${check}`, link: link(citation) });
  const items: ProvenanceItem[] = [];
  const landing = manifest.landing;
  const spaces = manifest.coordinate_spaces;
  if (landing) {
    const space = spaces?.spaces.find((entry) => entry.id === landing.space);
    if (!space) throw new Error(`The landing benchmark's space ${landing.space} is not published.`);
    items.push({
      text: copy.landing(space.label),
      note: [
        copy.landingNote(
          grouped(landing.structures),
          mm(landing.centroid_mm.median),
          mm(landing.centroid_mm.p90),
        ),
        copy.landingOverlap(
          landing.by_volume.map((group) =>
            copy.landingClass(
              dice(group.dice_median),
              group.under_mm3 === null ? null : mm3(group.under_mm3),
            ),
          ),
        ),
        copy.landingRule(mm3(landing.under_mm3), mm(landing.radius_mm)),
      ].join(' '),
    });
  }
  const arterial = manifest.arterial_territories;
  if (arterial) {
    const { ventricle_dice } = arterial.registration as { ventricle_dice: Record<string, number> };
    items.push(
      map(
        arterial,
        copy.registeredChecks.ventricles(
          dice(ventricle_dice['left']!),
          dice(ventricle_dice['right']!),
        ),
      ),
    );
  }
  const cerebellar = manifest.cerebellar_functions;
  if (cerebellar)
    items.push(
      map(
        cerebellar,
        copy.registeredChecks.lobules(
          dice((cerebellar.registration as { lobule_dice_mean: number }).lobule_dice_mean),
        ),
      ),
    );
  const striatal = manifest.striatal_networks;
  if (striatal)
    items.push(
      map(
        striatal,
        copy.registeredChecks.striatum(
          dice((striatal.registration as { striatum_dice_mean: number }).striatum_dice_mean),
        ),
      ),
    );
  // The reader's FreeSurfer folder registered itself; what Planum checked of it is the hemispheres.
  const scan = manifest.anatomy?.id === SCAN_ANATOMY;
  for (const space of spaces?.spaces ?? [])
    if (!space.native)
      items.push({
        text: `${spaces!.label} · ${space.label}`,
        note: scan
          ? scanCopy(lang).template.provenance(
              share(space.registration['hemisphere_agreement'] as number, lang),
            )
          : deep(space.registration),
      });
  if (spaces?.warp_refused)
    items.push({ text: spaces.label, note: warpRefusal(lang, spaces.warp_refused) });
  const strokeCases = manifest.stroke_cases;
  if (strokeCases) items.push({ text: strokeCases.label, note: deep(strokeCases.registration) });
  return items;
}

/**
 * What the loaded anatomy's own published records say about where it came from,
 * as labelled rows. Only fields present in the index entry and manifest appear.
 */
export function provenanceRows(
  manifest: Partial<Manifest>,
  {
    lang = 'en',
    manifestUrl,
    indexUrl,
    domains = null,
  }: {
    lang?: Language;
    manifestUrl?: string;
    indexUrl?: string;
    domains?: NeuropsychDomains | null;
  } = {},
): ProvenanceRow[] {
  const copy = lang === 'fr' ? words.fr : words.en;
  const names: Record<string, string | undefined> = t(lang, 'atlases');
  const anatomy = manifest.anatomy;
  const rows: ProvenanceRow[] = [];
  const add = (label: string, items: (ProvenanceItem | null | undefined | false | '')[]) => {
    const kept = items.filter((item): item is ProvenanceItem => Boolean(item));
    if (kept.length) rows.push({ label, items: kept });
  };

  // One person's brain says why it is one, what that costs, and where the methods site explains it;
  // a template says what averaging leaves out and how its own space is placed on it; the reader's
  // scan says how it was segmented and what it is not for.
  const native = nativeSpace(manifest.coordinate_spaces);
  const scan = anatomy?.id === SCAN_ANATOMY;
  add(copy.subject, [
    scan && {
      text: anatomy.display_name,
      note: scanCopy(lang)[
        manifest.scan_statistics?.cortex === 'subject' ? 'provenanceSubject' : 'provenance'
      ](
        new Intl.ListFormat(lang, { type: 'conjunction' }).format(
          (manifest.atlases ?? []).map(({ id }) => atlasSwitchLabel(id, lang)),
        ),
        ownTractIds(SCAN_ANATOMY).length > 0,
        (manifest.detail_levels ?? []).some(({ id }) => id === NEXTBRAIN_LEVEL),
      ),
    },
    !scan &&
      anatomy?.display_name && {
        text: anatomy.display_name,
        note:
          typeof anatomy.individual === 'boolean'
            ? t(lang, 'footer').kind(anatomy.individual) +
              (anatomy.individual
                ? `. ${copy.oneBrain}`
                : native
                  ? `. ${templateCopy(lang).provenance(decimal(native.scale, 2, lang, { trim: true }))}`
                  : '')
            : null,
        ...(anatomy.individual === true && {
          link: { href: oneBrainHref(), text: copy.oneBrainLink },
        }),
      },
  ]);
  add(copy.sourceData, [anatomy?.source_url && { link: link(anatomy.source_url) }]);
  // A published anatomy's reconstruction is a build stamp; a scan's says in words how it was made.
  add(copy.reconstruction, [
    anatomy?.reconstruction && { text: anatomy.reconstruction, mono: !scan },
  ]);
  // A licence the manifest publishes beside its own directory; the href resolves `..` when followed.
  const licence = (file: string | undefined) =>
    file &&
    manifestUrl && {
      link: {
        href: manifestUrl.replace(/[^/]*$/, '') + file,
        text: file.split('/').pop()!,
        mono: true,
      },
    };
  add(
    copy.atlases,
    (manifest.atlases ?? []).flatMap((atlas) => [
      {
        text: names[atlas.id] ?? atlas.label,
        note:
          [
            // Destrieux and Desikan-Killiany are the subject's own parcellations; every other surface
            // atlas is projected.
            !['destrieux', 'desikan'].includes(atlas.id) &&
              anatomy?.hcp_projected_from &&
              copy.projectedFrom(anatomy.hcp_projected_from),
            t(lang, 'header').atlasNotes[atlas.id],
          ]
            .filter(Boolean)
            .join('. ') || null,
        link: link(atlas.citation),
      },
      licence(atlas.license_file),
    ]),
  );
  const networks = manifest.networks as Described | undefined;
  const networks17 = manifest.networks_17;
  const cabNp = manifest.cab_np as Described | undefined;
  add(copy.networks, [
    networks?.label && { text: networks.label, link: link(networks.citation) },
    networks17 && { text: networks17.label, link: link(networks17.citation) },
    cabNp && { text: cabNp.label, note: cabNp.license, link: link(cabNp.citation) },
    cabNp && licence(cabNp.license_file),
  ]);
  const functional = manifest.functional_regions as Described | undefined;
  add(
    copy.functional,
    functional
      ? [
          { text: functional.label },
          ...functional.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const receptors = manifest.receptor_fingerprints as Described | undefined;
  add(
    copy.receptors,
    receptors
      ? [
          { text: receptors.label, note: receptors.license },
          ...receptors.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const layers = manifest.cortical_layers as Described | undefined;
  add(
    copy.corticalLayers,
    layers
      ? [
          { text: layers.label, note: layers.license },
          ...layers.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const stimulation = manifest.stimulation_responses as Described | undefined;
  add(
    copy.stimulation,
    stimulation
      ? [
          { text: stimulation.label, note: stimulation.license },
          ...stimulation.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const ftract = manifest.stimulation_ftract as Described | undefined;
  add(
    copy.stimulationFtract,
    ftract
      ? [
          { text: ftract.label, note: ftract.license },
          ...ftract.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const connectivity = manifest.functional_connectivity as Described | undefined;
  add(
    copy.functionalConnectivity,
    connectivity
      ? [
          { text: connectivity.label, note: connectivity.license },
          ...connectivity.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const disorders = manifest.disorder_effects as Described | undefined;
  add(
    copy.disorderEffects,
    disorders
      ? [
          { text: disorders.label, note: disorders.license },
          licence(disorders.license_file),
          ...disorders.citations!.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  const strokeCases = manifest.stroke_cases;
  add(
    copy.strokeCases,
    strokeCases
      ? [
          { text: strokeCases.label, note: strokeCases.license },
          ...strokeCases.citations.map((citation) => ({ link: link(citation) })),
        ]
      : [],
  );
  add(copy.registered, registeredMaps(manifest, lang));
  const domainCopy = t(lang, 'domains');
  const published = manifest.neuropsych_domains as Described | undefined;
  add(
    copy.domains,
    published
      ? [
          { text: published.label, note: published.license, link: link(published.license_url) },
          ...published.citations!.map((citation) => ({ link: link(citation) })),
          // Each domain's term, and how much of each lesion-mapped parcel its coloured areas cover.
          ...(domains?.domains ?? []).map((domain) => ({
            text: domainCopy.termOf(domainName(domain, lang), domain.term),
            note: lesionCheck(domains!.lesion_checks[domain.id] as LesionCheck[], lang),
          })),
        ]
      : [],
  );
  add(
    copy.supplemental,
    (manifest.supplemental_layers ?? []).flatMap((layer) => [
      {
        text: names[layer.id] ?? layer.label,
        note: [layer.license, layer.attribution].filter(Boolean).join(' · ') || null,
      },
      ...layer.citations.map((citation) => ({ link: link(citation) })),
      licence(layer.license_file),
    ]),
  );

  const sources =
    (manifest.provenance as { sources?: { sha256?: string }[] } | undefined)?.sources ?? [];
  const checksummed = sources.filter((source) => source.sha256).length;
  add(copy.files, [
    manifestUrl && {
      link: { href: manifestUrl, text: 'manifest.json', mono: true },
      note: sources.length
        ? copy.sourceFiles(sources.length, checksummed === sources.length)
        : null,
    },
    indexUrl && { link: { href: indexUrl, text: 'anatomies.json', mono: true }, note: copy.index },
  ]);
  return rows;
}

/**
 * The works behind the view as rows: what on screen each is behind, then the work as a reference
 * list cites it and its link. Works behind the same parts share a row; the HCP acknowledgement ends.
 */
export function referenceListRows(
  listed: readonly ListedWork[],
  acknowledgement: string | null,
  lang: Language = 'en',
): ProvenanceRow[] {
  const copy = lang === 'fr' ? words.fr : words.en;
  const rows: ProvenanceRow[] = [];
  for (const { work, behind } of listed) {
    const label = behind.map((part) => copy.behind[part]).join(' · ');
    const item = { text: citationOf(work), link: link(linkOf(work) ?? undefined) };
    const last = rows.at(-1);
    if (last?.label === label) last.items.push(item);
    else rows.push({ label, items: [item] });
  }
  if (acknowledgement)
    rows.push({ label: copy.acknowledgement, items: [{ text: acknowledgement }] });
  return rows;
}

/** The tract reference is another subject: its rows come from the tract panel's own links. */
export function referenceRows(
  reference: { label: string; links: readonly ProvenanceLink[] },
  lang: Language = 'en',
): ProvenanceRow[] {
  const copy = lang === 'fr' ? words.fr : words.en;
  return [
    { label: copy.tractReference, items: [{ text: reference.label }] },
    ...(reference.links.length
      ? [{ label: copy.sources, items: reference.links.map((entry) => ({ link: entry })) }]
      : []),
  ];
}
