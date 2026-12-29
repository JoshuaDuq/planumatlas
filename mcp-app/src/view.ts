import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { drawSection, lettersAt, pointAt, sectionEdges, sliderEnds } from './picture.ts';
import { regionOf } from './lookup.ts';
import type { Catalogue } from './regions.ts';
import { colorOf, readTracts } from './tracts.ts';
import { FORMAT, PLANES, type Section, sideAt, STEP_MM, surrounds } from './section.ts';
import type { Shown } from './server.ts';
import { COLORS, createStage, DIRECTIONS, type Edges, TAPPED } from './stage.ts';
import catalogue from '../dist/regions.json' with { type: 'json' };
import scene from '../dist/scene.glb.gz';
import tracts from '../dist/tracts.gz';

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
/** How near a tap must be to a streamline on the section. */
const REACH_MM = 1;

const COPY = {
  en: {
    loading: 'Loading the brain…',
    cancelled: 'The request was cancelled.',
    failed: 'The 3D view could not be drawn.',
    outdated: 'This picture is from an earlier version of Planum. Ask again to see it.',
    retry: 'Try again',
    notes: 'About these structures',
    note: 'About this structure',
    left: 'left hemisphere',
    right: 'right hemisphere',
    both: 'both hemispheres',
    midline: 'midline',
    labels: (names: string) => `${names} labels`,
    streamlines: (names: string) => `${names} streamlines`,
    source: (what: string[], subject: string, tilt: number) =>
      `${what.join(' and ')} from one person’s MRI (MGH CDMD ${subject}), the head about ${tilt}° nose-up as it lay in the scanner. Not for diagnosis.`,
    canvas: (names: string) =>
      `3D brain with ${names} in colour. Drag or use the arrow keys to turn it. Enter names the part at the centre.`,
    missing: (names: string) => `Not available in this view: ${names}.`,
    shared: (parts: string, one: string, other: string) =>
      `Common to ${one} and ${other}, in the colour of ${other}: ${parts}.`,
    planes: {
      sagittal: 'Sagittal MRI section',
      coronal: 'Coronal MRI section',
      axial: 'Axial MRI section',
    },
    through: {
      left: ', left hemisphere',
      right: ', right hemisphere',
      midline: ' near the midline',
    },
    line: 'Teal line on the brain',
    position: (at: string) => `${at}, surface RAS`,
    absent: (names: string) => `Does not cross: ${names}`,
    absentAll: 'Crosses none of these structures.',
    noSection: 'The MRI section did not load.',
    noMove: 'That section did not load. The previous one is shown.',
    move: 'Move the MRI section',
    tap: 'Tap the brain or the MRI to name a part.',
    unnamed: 'No name for this point.',
    open: 'Open in Planum',
    unopened: (url: string) => `The link did not open: ${url}`,
    enlarge: 'Full screen',
    reduce: 'Exit full screen',
    letters: { R: 'R', L: 'L', S: 'S', I: 'I', A: 'A', P: 'P' },
  },
  fr: {
    loading: 'Chargement du cerveau…',
    cancelled: 'La demande a été annulée.',
    failed: 'La vue 3D n’a pas pu être affichée.',
    outdated:
      'Cette image vient d’une version antérieure de Planum. Refaites la demande pour l’afficher.',
    retry: 'Réessayer',
    notes: 'À propos de ces structures',
    note: 'À propos de cette structure',
    left: 'hémisphère gauche',
    right: 'hémisphère droit',
    both: 'deux hémisphères',
    midline: 'ligne médiane',
    labels: (names: string) => `Régions ${names}`,
    streamlines: (names: string) => `trajectoires ${names}`,
    source: (what: string[], subject: string, tilt: number) =>
      `${capital(what.join(' et '))} tirées de l’IRM d’une personne (MGH CDMD ${subject}), la tête inclinée d’environ ${tilt}° vers l’arrière, comme dans le scanner. Pas pour le diagnostic.`,
    canvas: (names: string) =>
      `Cerveau en 3D avec ${names} en couleur. Glissez ou utilisez les flèches pour le tourner. Entrée nomme la partie au centre.`,
    missing: (names: string) => `Non disponible dans cette vue : ${names}.`,
    shared: (parts: string, one: string, other: string) =>
      `Commun à ${one} et ${other}, dans la couleur de ${other} : ${parts}.`,
    planes: {
      sagittal: 'Coupe IRM sagittale',
      coronal: 'Coupe IRM coronale',
      axial: 'Coupe IRM axiale',
    },
    through: {
      left: ', hémisphère gauche',
      right: ', hémisphère droit',
      midline: ' près de la ligne médiane',
    },
    line: 'Ligne turquoise sur le cerveau',
    position: (at: string) => `${at}, coordonnées RAS de surface`,
    absent: (names: string) => `Ne traverse pas : ${names}`,
    absentAll: 'Ne traverse aucune de ces structures.',
    noSection: 'La coupe IRM n’a pas pu être chargée.',
    noMove: 'Cette coupe n’a pas pu être chargée. La précédente reste affichée.',
    move: 'Déplacer la coupe IRM',
    tap: 'Touchez le cerveau ou l’IRM pour nommer une partie.',
    unnamed: 'Aucun nom pour ce point.',
    open: 'Ouvrir dans Planum',
    unopened: (url: string) => `Le lien ne s’est pas ouvert : ${url}`,
    enlarge: 'Plein écran',
    reduce: 'Quitter le plein écran',
    letters: { R: 'D', L: 'G', S: 'S', I: 'I', A: 'A', P: 'P' },
  },
};

const element = <T extends HTMLElement>(selector: string) => document.querySelector<T>(selector)!;
const canvas = element<HTMLCanvasElement>('canvas');
const status = element('#status');
/** Of the last question. */
let asking: 'en' | 'fr' = navigator.language.startsWith('fr') ? 'fr' : 'en';
let input: Record<string, unknown> | undefined;
let copy = COPY[asking];

function say(message: string | null) {
  status.textContent = message;
  status.hidden = message === null;
  document.body.classList.remove('message');
  element('#retry').hidden = true;
}

/** In place of the pictures, with a way to ask for them again where that can help. */
function fail(message: string, again?: () => void) {
  say(message);
  document.body.classList.add('message');
  const retry = element('#retry');
  retry.hidden = !again;
  retry.textContent = copy.retry;
  retry.onclick = again ?? null;
}

const app = new App({ name: 'Planum region view', version: '0.0.0' });
let stage: ReturnType<typeof createStage> | undefined;
let link = '';

const inflate = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();

function letter(container: HTMLElement, edges: Edges) {
  container.replaceChildren(
    ...Object.entries(edges).map(([edge, [first, second]]) => {
      const mark = document.createElement('span');
      mark.dataset.edge = edge;
      mark.textContent = copy.letters[first!];
      if (second) {
        const next = document.createElement('small');
        next.textContent = copy.letters[second];
        mark.append(next);
      }
      return mark;
    }),
  );
}

const unpack = async (packed: string) =>
  new Uint8Array(await inflate(Uint8Array.from(atob(packed), (char) => char.charCodeAt(0))));

/** The view cannot open a page itself. */
async function openLink(url: string) {
  const { isError } = await app.openLink({ url }).catch(() => ({ isError: true }));
  element('#unopened').textContent = isError ? copy.unopened(url) : '';
}

let redraw = () => {};
/** Takes the mark of the last tap off the section. */
let unmark = () => {};
/** Moves the section to a point of the scan, in R, A, S millimetres, and marks it there. */
let visit = async (_ras: [number, number, number]) => {};
new ResizeObserver(() => redraw()).observe(element('#section canvas'));

/** A section that this page cannot read, however often it asks. */
class Outdated extends Error {}

async function readSection(shown: Shown, at: number) {
  const { plane } = shown.section;
  const result = await app.callServerTool(
    {
      name: 'read_mri_section',
      arguments: {
        plane,
        at,
        members: shown.regions.flatMap(({ members }) => members),
      },
    },
    { timeout: 10_000 },
  );
  const { format, section } = (result.structuredContent ?? {}) as {
    format?: number;
    section?: Section;
  };
  if (result.isError || !section) throw new Error(`No ${plane} section at ${at} mm.`);
  if (format !== FORMAT) throw new Outdated(`A section of format ${format}, not ${FORMAT}.`);
  return section;
}

async function showSection(shown: Shown, sent: Section | null, current: () => boolean) {
  const { plane, surfaceRasMm: start, reach } = shown.section;
  const { normal, across, up } = PLANES[plane];
  const picture = element<HTMLCanvasElement>('#section canvas');
  const slider = element<HTMLInputElement>('#section input');
  const again = element('#section button');
  const caption = (text: string, retry?: () => void) => {
    element('#section p').textContent = text;
    again.hidden = !retry;
    again.textContent = copy.retry;
    again.onclick = retry ?? null;
  };
  const { cut, dots, nameable, moveTo } = await stage!;
  const served = Boolean(app.getHostCapabilities()?.serverTools);
  redraw = unmark = () => {};
  visit = async () => unmark();
  picture.onclick = null;
  // Clears what an earlier result drew.
  picture.width = 0;
  delete element('#section').dataset.at;
  picture.ariaLabel = copy.planes[plane];
  letter(element('#section .edges'), sectionEdges(plane));
  // Some clients keep `_meta` from the view, which then reads the section itself.
  if (!sent && !served) {
    slider.hidden = element('#ends').hidden = true;
    caption(copy.noSection);
    return;
  }

  const draw = async (section: Section, tapped: [number, number] | null) => {
    const [pixels, parcels, ...cortical] = await Promise.all(
      [section.pixels, section.parcels, ...Object.values(section.cuts)].map(unpack),
    );
    if (!current()) return;
    const solid = new Map(
      Object.keys(section.cuts).map((id, index) => [
        id,
        Array.from(new Int16Array(cortical[index]!.buffer), (step) => step * STEP_MM),
      ]),
    );
    const cuts = shown.regions.map(({ members, open }, index) => ({
      open,
      color: COLORS[index]!,
      segments: members.flatMap((id) => solid.get(id) ?? cut(id, section)),
      dots: members.flatMap((id) =>
        dots(id, section).map(({ x, y, direction }) => ({
          x,
          y,
          color: shown.byDirection
            ? `rgb(${colorOf(direction).map((share) => share * 255)})`
            : COLORS[index]!,
        })),
      ),
    }));
    const list = (crossed: boolean) =>
      shown.regions
        .filter((_, index) => {
          const { segments, dots } = cuts[index]!;
          return segments.length + dots.length > 0 === crossed;
        })
        .map(({ name }) => name)
        .join('; ');
    picture.ariaLabel = [copy.planes[plane], list(true)].filter(Boolean).join(': ');
    const title = plane === 'sagittal' ? copy.through[sideAt(section.at) ?? 'midline'] : '';
    caption(copy.planes[plane] + title);
    const line = document.createElement('i');
    line.role = 'img';
    line.title = line.ariaLabel = copy.line;
    const absent = document.createElement('span');
    if (list(false))
      absent.textContent =
        shown.regions.length > 1 && !list(true) ? copy.absentAll : copy.absent(list(false));
    element('#section p').prepend(line);
    element('#section p').append(absent);
    // What a see-through structure holds goes over it.
    const layers = cuts.toSorted((a, b) => Number(b.open) - Number(a.open));
    redraw = () => {
      drawSection(picture, section, pixels!, layers, tapped);
      const foot = element('#section').clientHeight - picture.clientHeight;
      element('#section').style.setProperty('--foot', `${foot}px`);
      const { top, left } = lettersAt(picture, section);
      element('#section').style.setProperty('--letters-down', `${top}px`);
      element('#section').style.setProperty('--letters-in', `${left}px`);
    };
    unmark = () => {
      tapped = null;
      redraw();
    };
    picture.onclick = ({ clientX, clientY }) => {
      const point = pointAt(picture, section, clientX, clientY);
      if (!point) return;
      const [x, y] = point;
      const asked = shown.regions
        .toSorted((a, b) => Number(a.open) - Number(b.open))
        .flatMap(({ members }) => members);
      const inside = (id: string) => surrounds(solid.get(id) ?? cut(id, section), x, y);
      const beside = (id: string) =>
        dots(id, section).some((dot) => Math.hypot(dot.x - x, dot.y - y) < REACH_MM);
      const column = Math.round(x) - section.across[0];
      const row = section.up[1] - Math.round(y);
      const parcel = parcels![column + row * (section.across[1] - section.across[0] + 1)];
      const id =
        asked.find(beside) ??
        asked.find(inside) ??
        nameable.find(inside) ??
        (parcel ? catalogue.parcels[parcel - 1]! : null);
      void name(id, copy.unnamed, shown);
      tapped = point;
      redraw();
    };
    moveTo(section);
    redraw();
  };

  slider.hidden = !served || reach[0] === reach[1];
  slider.ariaLabel = copy.move;
  element('#ends').hidden = slider.hidden;
  element('#ends').replaceChildren(
    ...sliderEnds(plane).map((end) => {
      const mark = document.createElement('span');
      mark.textContent = copy.letters[end];
      return mark;
    }),
  );
  [slider.min, slider.max] = reach.map(String) as [string, string];
  const place = (at: number) => {
    slider.value = String(at);
    slider.ariaValueText = copy.position(`${'xyz'[normal]} = ${String(at).replace('-', '−')} mm`);
  };
  place(start);
  const read = new Map(sent ? [[sent.at, sent]] : []);
  let drawn: number | null = null;
  let busy = false;
  let asked = 0;
  let point: [number, number] | null = null;
  const travel = async (next: [number, number] | null) => {
    point = next;
    asked++;
    // One request at a time, then the place asked for since.
    if (busy) return;
    busy = true;
    for (let done = 0; done !== asked && current();) {
      done = asked;
      // A later move takes the mark with it.
      const [at, to] = [Number(slider.value), point];
      try {
        if (!read.has(at)) read.set(at, await readSection(shown, at));
        if (done !== asked || !current()) continue;
        await draw(read.get(at)!, to);
        drawn = at;
        element('#section').dataset.at = String(at);
      } catch (error) {
        console.error(error);
        if (done !== asked || !current()) continue;
        // The slider stays with the picture.
        if (drawn !== null) place(drawn);
        if (error instanceof Outdated) {
          caption(copy.outdated);
          continue;
        }
        caption(drawn === null ? copy.noSection : copy.noMove, () => {
          place(at);
          void travel(to);
        });
      }
    }
    busy = false;
  };
  slider.oninput = () => {
    place(Number(slider.value));
    void travel(null);
  };
  if (served) {
    visit = (ras) => {
      const at = Math.round(ras[normal]!);
      slider.min = String(Math.min(at, Number(slider.min)));
      slider.max = String(Math.max(at, Number(slider.max)));
      place(at);
      return travel([across[1] * ras[across[0]]!, up[1] * ras[up[0]]!]);
    };
  }
  await travel(null);
}

/** The smallest named structure a mesh belongs to, on its side. */
function named(id: string) {
  const region = regionOf(catalogue as unknown as Catalogue, id);
  if (!region) return null;
  const side = (['left', 'right'] as const).find((each) => region.members[each].includes(id));
  return {
    region,
    side,
    ids: side ? region.members[side] : region.members.midline,
  };
}

/** Names a part here, and to the model for the person's next question. */
async function name(id: string | null, otherwise: string, shown: Shown) {
  const { mark } = await stage!;
  const part = id ? named(id) : null;
  mark(part?.ids ?? []);
  const { language } = shown;
  const own = part ? shown.regions.findIndex(({ members }) => members.includes(id!)) : -1;
  const swatch = element('#tapped i');
  swatch.hidden = !part;
  swatch.style.background = own === 0 && shown.byDirection ? DIRECTIONS : (COLORS[own] ?? TAPPED);
  const title = document.createElement('strong');
  title.textContent = part?.region.name[language] ?? '';
  element('#tapped span').replaceChildren(
    ...(part ? [title, ` · ${part.side ? copy[part.side] : copy.midline}`] : [otherwise]),
  );
  // The answer to a tap goes under the pictures, before what does not change.
  element('#about').classList.toggle('named', otherwise !== copy.tap);
  const definition = part?.region.definition;
  element('#definition span').textContent = definition?.text[language] ?? '';
  element('#definition').hidden = !definition;
  element('#definition small').replaceChildren(
    ...(definition?.sources ?? []).map(({ label, href }) => {
      const paper = document.createElement('a');
      Object.assign(paper, { href, textContent: label });
      paper.onclick = (event) => {
        event.preventDefault();
        void openLink(href);
      };
      return paper;
    }),
  );
  // In full screen the text scrolls, and the pictures keep their size.
  element('#about').scrollTop = 0;
  if (!app.getHostCapabilities()?.updateModelContext) return;
  const text = part
    ? `In the Planum view the reader last tapped: ${part.region.name.en}${part.side ? `, ${part.side} hemisphere` : ', midline'}. "This" may mean it.`
    : 'In the Planum view the reader has no part selected.';
  await app.updateModelContext({ content: [{ type: 'text', text }] });
}

/** Waits until the reader has scrolled to it: a long conversation opens every view at once. */
const seen = (target: Element) =>
  new Promise<void>((resolve) => {
    const watch = new IntersectionObserver((entries) => {
      if (!entries.some(({ isIntersecting }) => isIntersecting)) return;
      watch.disconnect();
      resolve();
    });
    watch.observe(target);
  });

function write(shown: Shown) {
  document.documentElement.lang = shown.language;
  // Over whatever an earlier result left, a refusal included.
  say(copy.loading);
  // In place from the start, so that the text under it does not move when it is drawn.
  element('#section').hidden = false;
  element<HTMLDetailsElement>('#notes').open = false;
  element('#about').classList.remove('named');
  element('#about').scrollTop = 0;
  const side = shown.sides.length === 2 ? copy.both : copy[shown.sides[0]!];
  const several = shown.regions.length > 1;
  const paired = shown.regions.some(({ midline }) => !midline);
  element('#side').textContent = several && paired ? side : '';
  element('#key').replaceChildren(
    ...shown.regions.map(({ name, system, midline, limits }, index) => {
      const row = element<HTMLTemplateElement>('template').content.cloneNode(true) as Element;
      const fill = (selector: string, text: string) => {
        row.querySelector(selector)!.textContent = text;
      };
      row.querySelector<HTMLElement>('i')!.style.background = shown.byDirection
        ? DIRECTIONS
        : COLORS[index]!;
      fill('strong', name);
      const place = midline ? copy.midline : side;
      fill(
        '.quiet',
        several ? (midline ? place : '') : [system, place].filter(Boolean).join(' · '),
      );
      fill('p', limits.join(' '));
      return row;
    }),
  );
  element('#limits').textContent = shown.commonLimits.join(' ');
  const noted = shown.regions.filter(({ notes }) => notes.length);
  element('#notes').hidden = !noted.length && !shown.common.length;
  element('#notes summary').textContent = several ? copy.notes : copy.note;
  element('#notes div').replaceChildren(
    ...noted.map(({ name, notes }) => {
      const line = document.createElement('p');
      const title = document.createElement('strong');
      title.textContent = `${name}. `;
      line.append(...(several ? [title] : []), notes.join(' '));
      return line;
    }),
    ...(shown.common.length
      ? [Object.assign(document.createElement('p'), { textContent: shown.common.join(' ') })]
      : []),
  );
  element('#missing').textContent = shown.missing.length
    ? copy.missing(shown.missing.join('; '))
    : '';
  element('#shared').textContent = shown.shared
    .map(({ parts, regions }) => copy.shared(parts.join('; '), ...regions))
    .join(' ');
  element('#unopened').textContent = '';
  element('#source').textContent = copy.source(
    (['labels', 'streamlines'] as const)
      .filter((kind) => shown.sources[kind].length)
      .map((kind) => copy[kind](shown.sources[kind].join(', '))),
    shown.subject,
    shown.noseUp,
  );
  element('#open').textContent = copy.open;
  element('#about').hidden = false;
  canvas.ariaLabel = copy.canvas(shown.regions.map(({ name }) => name).join(', '));
  link = shown.link;
  element('#tapped i').hidden = true;
  element('#tapped span').textContent = copy.tap;
  element('#definition').hidden = true;
  let down = [0, 0];
  canvas.onpointerdown = ({ clientX, clientY }) => (down = [clientX, clientY]);
  const tap = async (x: number, y: number) => {
    const part = (await stage!).partAt(x, y);
    void name(part?.id ?? null, part ? copy.unnamed : copy.tap, shown);
    if (part) await visit(part.ras);
    else unmark();
  };
  canvas.onclick = ({ clientX, clientY }) => {
    // The end of a turn is not a tap.
    if (Math.hypot(clientX - down[0]!, clientY - down[1]!) < 6) void tap(clientX, clientY);
  };
  canvas.onkeydown = ({ key }) => {
    const { x, y, width, height } = canvas.getBoundingClientRect();
    if (key === 'Enter') void tap(x + width / 2, y + height / 2);
  };
}

/** Counts the results, so that a slow one does not draw over the next. */
let results = 0;

async function show(shown: Shown, section: Section | null) {
  const result = ++results;
  const current = () => result === results;
  copy = COPY[shown.language];
  try {
    write(shown);
    await seen(canvas);
    stage ??= createStage(
      canvas,
      inflate(scene),
      inflate(tracts).then((bytes) => readTracts(bytes, catalogue.tracts)),
      (edges, marked) => {
        letter(element('#stage .edges'), edges);
        element('#section').classList.toggle('unmarked', !marked);
      },
    );
    // A stage that could not start is started anew by the next attempt.
    stage.catch(() => (stage = undefined));
    const { show } = await stage;
    if (!current()) return;
    show(shown);
    await showSection(shown, section, current);
    if (!current()) return;
    say(null);
    dress(app.getHostContext());
  } catch (error) {
    if (!current()) return;
    fail(copy.failed, () => void show(shown, section));
    console.error(error);
  }
}

const meshes = new Set(
  (catalogue as unknown as Catalogue).regions.flatMap(({ members }) =>
    Object.values(members).flat(),
  ),
);
/** Whether this page can read an answer, which the conversation may have kept from another version. */
const fits = ({ format, regions }: Shown) =>
  format === FORMAT && regions.every(({ members }) => members.every((id) => meshes.has(id)));

/** Asks the tool again, for an answer of this version. */
async function renew() {
  const result = ++results;
  const current = () => result === results;
  if (!input || !app.getHostCapabilities()?.serverTools) return refuse(COPY[asking].outdated);
  copy = COPY[asking];
  document.documentElement.lang = asking;
  element('#about').hidden = true;
  say(copy.loading);
  try {
    await seen(canvas);
    const answer = await app.callServerTool({ name: 'show_brain_regions', arguments: input });
    if (current()) receive(answer, true);
  } catch (error) {
    if (!current()) return;
    fail(copy.failed, () => void renew());
    console.error(error);
  }
}

/** `renewed`: the answer to `renew`, which is not asked for twice. */
function receive({ isError, structuredContent, content, _meta }: CallToolResult, renewed = false) {
  const shown = structuredContent as unknown as Shown | undefined;
  if (isError || !shown) {
    const [first] = content;
    // A refusal is written for the reader, a protocol error for the model.
    if (first?.type === 'text' && !first.text.startsWith('MCP error')) refuse(first.text);
    else refuse(COPY[asking].failed, renewed ? () => void renew() : undefined);
  } else if (fits(shown)) {
    void show(shown, (_meta?.section as Section | undefined) ?? null);
  } else if (renewed) {
    refuse(COPY[asking].outdated);
  } else {
    void renew();
  }
}

function dress(context: ReturnType<App['getHostContext']>) {
  if (context?.theme) applyDocumentTheme(context.theme);
  if (context?.styles?.variables) applyHostStyleVariables(context.styles.variables);
  const { top = 0, right = 0, bottom = 0, left = 0 } = context?.safeAreaInsets ?? {};
  document.body.style.padding = `${top}px ${right}px ${bottom}px ${left}px`;
  const full = context?.displayMode === 'fullscreen';
  document.body.classList.toggle('full', full);
  const size = element('#size');
  size.hidden =
    (!full && !status.hidden) || !context?.availableDisplayModes?.includes('fullscreen');
  size.title = size.ariaLabel = full ? copy.reduce : copy.enlarge;
  size
    .querySelector('path')!
    .setAttribute(
      'd',
      full ? 'M2 6h4V2M14 6h-4V2M2 10h4v4M14 10h-4v4' : 'M6 2H2v4M10 2h4v4M6 14H2v-4M10 14h4v-4',
    );
  void stage?.then(
    ({ zoomable }) => zoomable(full),
    () => {},
  );
}

say(copy.loading);
element('#open').addEventListener('click', () => void openLink(link));
element('#size').addEventListener('click', () => {
  const mode = document.body.classList.contains('full') ? 'inline' : 'fullscreen';
  app.requestDisplayMode({ mode }).catch(console.error);
});
app.onhostcontextchanged = () => dress(app.getHostContext());
/** The answer has no picture: nothing of an earlier one may stand for it. */
function refuse(message: string, again?: () => void) {
  results++;
  copy = COPY[asking];
  document.documentElement.lang = asking;
  element('#about').hidden = true;
  fail(message, again);
}
app.ontoolinput = (asked) => {
  input = asked.arguments;
  asking = String(input?.language ?? 'en').startsWith('fr') ? 'fr' : 'en';
};
app.ontoolcancelled = () => refuse(COPY[asking].cancelled);
app.ontoolresult = (answer) => receive(answer);
await app.connect();
dress(app.getHostContext());
