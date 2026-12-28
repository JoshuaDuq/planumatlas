import { App, applyDocumentTheme, applyHostStyleVariables } from '@modelcontextprotocol/ext-apps';
import { drawSection, pointAt, sectionEdges } from './picture.ts';
import { regionOf } from './lookup.ts';
import type { Catalogue } from './regions.ts';
import { colorOf, readTracts } from './tracts.ts';
import { PLANES, type Section, STEP_MM, surrounds } from './section.ts';
import type { Shown } from './server.ts';
import { COLORS, createStage, DIRECTIONS, type Edges, type Letter, TAPPED } from './stage.ts';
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
    retry: 'Try again',
    notes: 'About these structures',
    left: 'left hemisphere',
    right: 'right hemisphere',
    both: 'both hemispheres',
    midline: 'midline',
    labels: (names: string) => `${names} labels`,
    streamlines: (names: string) => `${names} streamlines`,
    source: (what: string[], subject: string) =>
      `${what.join(' and ')} from one person’s MRI (MGH CDMD ${subject}). Not clinical anatomy.`,
    canvas: (names: string) =>
      `3D brain with ${names} in colour. Drag or use the arrow keys to turn it. Enter names the part at the centre.`,
    missing: (names: string) => `Not drawn, not in this atlas: ${names}.`,
    shared: (parts: string, one: string, other: string) =>
      `Common to ${one} and ${other}, in the colour of ${other}: ${parts}.`,
    planes: {
      sagittal: 'Sagittal MRI section',
      coronal: 'Coronal MRI section',
      axial: 'Axial MRI section',
    },
    line: (section: string) => `${section} (teal line)`,
    absent: (names: string) => `Does not cross: ${names}`,
    noSection: 'The MRI section did not load.',
    move: 'Move the MRI section',
    tap: 'Tap the brain or the MRI to name a part.',
    unnamed: 'No name in this atlas.',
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
    retry: 'Réessayer',
    notes: 'À propos de ces structures',
    left: 'hémisphère gauche',
    right: 'hémisphère droit',
    both: 'deux hémisphères',
    midline: 'ligne médiane',
    labels: (names: string) => `Régions ${names}`,
    streamlines: (names: string) => `trajectoires ${names}`,
    source: (what: string[], subject: string) =>
      `${capital(what.join(' et '))} tirées de l’IRM d’une personne (MGH CDMD ${subject}). Anatomie non clinique.`,
    canvas: (names: string) =>
      `Cerveau en 3D avec ${names} en couleur. Glissez ou utilisez les flèches pour le tourner. Entrée nomme la partie au centre.`,
    missing: (names: string) => `Non affiché, absent de cet atlas : ${names}.`,
    shared: (parts: string, one: string, other: string) =>
      `Commun à ${one} et ${other}, dans la couleur de ${other} : ${parts}.`,
    planes: {
      sagittal: 'Coupe IRM sagittale',
      coronal: 'Coupe IRM coronale',
      axial: 'Coupe IRM axiale',
    },
    line: (section: string) => `${section} (ligne turquoise)`,
    absent: (names: string) => `Ne traverse pas : ${names}`,
    noSection: 'La coupe IRM n’a pas pu être chargée.',
    move: 'Déplacer la coupe IRM',
    tap: 'Touchez le cerveau ou l’IRM pour nommer une partie.',
    unnamed: 'Sans nom dans cet atlas.',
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
let copy = navigator.language.startsWith('fr') ? COPY.fr : COPY.en;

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

/** The bytes as a glTF file. */
const inflate = (bytes: Uint8Array<ArrayBuffer>) =>
  new Response(
    new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')),
  ).arrayBuffer();

function letter(container: HTMLElement, edges: Edges) {
  container.replaceChildren(
    ...(Object.entries(edges) as [string, Letter][]).map(([edge, name]) => {
      const mark = document.createElement('span');
      mark.dataset.edge = edge;
      mark.textContent = copy.letters[name];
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

async function readSection(shown: Shown, at: number) {
  const { plane } = shown.section;
  const result = await app.callServerTool({
    name: 'read_mri_section',
    arguments: {
      plane,
      at,
      members: shown.regions.flatMap(({ members }) => members),
    },
  });
  const section = result.structuredContent?.section as Section | undefined;
  if (result.isError || !section) throw new Error(`No ${plane} section at ${at} mm.`);
  return section;
}

async function showSection(shown: Shown, sent: Section | null, current: () => boolean) {
  const { plane, at: start, reach } = shown.section;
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
  element('#section').hidden = false;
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
    slider.hidden = true;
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
    caption(
      [copy.line(copy.planes[plane]), list(false) && copy.absent(list(false))]
        .filter(Boolean)
        .join('. '),
    );
    // What a see-through structure holds goes over it.
    const layers = cuts.toSorted((a, b) => Number(b.open) - Number(a.open));
    redraw = () => drawSection(picture, section, pixels!, layers, tapped);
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
  [slider.min, slider.max] = reach.map(String) as [string, string];
  const place = (at: number) => {
    slider.value = String(at);
    slider.ariaValueText = `${'xyz'[normal]} = ${String(at).replace('-', '−')} mm`;
  };
  place(start);
  const read = new Map(sent ? [[sent.at, sent]] : []);
  let drawn: number | null = null;
  let busy = false;
  let asked = 0;
  let point: [number, number] | null = null;
  const travel = async (to: [number, number] | null) => {
    point = to;
    asked++;
    // One request at a time, then the place asked for since.
    if (busy) return;
    busy = true;
    for (let done = 0; done !== asked && current();) {
      done = asked;
      const at = Number(slider.value);
      try {
        if (!read.has(at)) read.set(at, await readSection(shown, at));
        if (done !== asked || !current()) continue;
        await draw(read.get(at)!, point);
        drawn = at;
        element('#section').dataset.at = String(at);
      } catch (error) {
        console.error(error);
        if (done !== asked || !current()) continue;
        // The slider stays with the picture.
        if (drawn !== null) place(drawn);
        caption(copy.noSection, () => {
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
  const label = part
    ? [part.region.name[language], part.side ? copy[part.side] : copy.midline].join(' · ')
    : otherwise;
  const own = part ? shown.regions.findIndex(({ members }) => members.includes(id!)) : -1;
  const swatch = element('#tapped i');
  swatch.hidden = !part;
  swatch.style.background = own === 0 && shown.byDirection ? DIRECTIONS : (COLORS[own] ?? TAPPED);
  element('#tapped span').textContent = label;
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
  if (definition)
    element('#about').scrollTop = element('#place').offsetTop - element('#about').offsetTop;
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

/** Counts the results, so that a slow one does not draw over the next. */
let results = 0;

async function show(shown: Shown, section: Section | null) {
  const result = ++results;
  const current = () => result === results;
  copy = COPY[shown.language];
  document.documentElement.lang = shown.language;
  const side = shown.sides.length === 2 ? copy.both : copy[shown.sides[0]!];
  const several = shown.regions.length > 1;
  const paired = shown.regions.some(({ midline }) => !midline);
  element('#side').textContent = several && paired ? side : '';
  element('#key').replaceChildren(
    ...shown.regions.map(({ name, system, midline, notes }, index) => {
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
      fill('p', several ? '' : notes.join(' '));
      return row;
    }),
  );
  const noted = several ? shown.regions.filter(({ notes }) => notes.length) : [];
  element('#notes').hidden = !noted.length && !shown.common.length;
  element('#notes summary').textContent = copy.notes;
  element('#notes div').replaceChildren(
    ...noted.map(({ name, notes }) => {
      const line = document.createElement('p');
      const title = document.createElement('strong');
      title.textContent = `${name}. `;
      line.append(title, notes.join(' '));
      return line;
    }),
    ...shown.common.map((note) => {
      const line = document.createElement('p');
      line.textContent = note;
      return line;
    }),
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
  try {
    await seen(canvas);
    stage ??= createStage(
      canvas,
      inflate(scene),
      inflate(tracts).then((bytes) => readTracts(bytes, catalogue.tracts)),
      (edges) => letter(element('#stage .edges'), edges),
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
    fail(copy.failed, () => {
      say(copy.loading);
      void show(shown, section);
    });
    console.error(error);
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
  size.hidden = !status.hidden || !context?.availableDisplayModes?.includes('fullscreen');
  size.title = size.ariaLabel = full ? copy.reduce : copy.enlarge;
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
function refuse(message: string) {
  results++;
  element('#about').hidden = true;
  fail(message);
}
app.ontoolcancelled = () => refuse(copy.cancelled);
app.ontoolresult = ({ isError, structuredContent, content, _meta }) => {
  if (isError || !structuredContent) {
    const [first] = content;
    refuse(first?.type === 'text' ? first.text : copy.failed);
  } else {
    void show(
      structuredContent as unknown as Shown,
      (_meta?.section as Section | undefined) ?? null,
    );
  }
};
await app.connect();
dress(app.getHostContext());
