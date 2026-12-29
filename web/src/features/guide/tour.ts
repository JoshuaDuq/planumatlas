// How to use Planum, as a driver.js tour over the live interface.
import { driver, type DriveStep } from 'driver.js';
import { t } from '../../lib/core/i18n/index.ts';
// The tour's wording comes with the tour's own chunk, not the first visit's.
import * as guide from '../../lib/core/i18n/areas/guide.ts';
import type { GuideStop, GuideTopic } from '../../lib/core/i18n/areas/guide.ts';
import { CAMERA_KEYS } from '../../lib/engine/held-view.ts';
import { decodeState, encodeState } from '../../lib/core/state/url-state.ts';
import { PREF_KEYS, writePref } from '../../lib/state/prefs.ts';
import { SIDEWAYS_QUERY } from '../../lib/state/media.svelte.ts';
import { HOME_PARAMS, SEEN, parameters } from './first-launch.ts';
import { PHONE_QUERY } from '../../lib/types/index.ts';
import type { Language, Vec3 } from '../../lib/types/index.ts';
import { hasMriDockRoom } from '../sections/mpr-layout.ts';
import './tour.css';

const dock = (tool: string) => `.stage-tool[data-tool="${tool}"]`;
// Add, where it holds this choice: a stage with no Overlay to offer has no Overlay stop.
const add = (choice: string) => `${dock('place')}[data-offers~="${choice}"]`;
const STAGE = '#viewport canvas';
const tab = (id: string) => `#workspace-tab-${id}`;
const MRI_DOCK = '.mpr-dock';
const DATA_TOGGLE = '#masthead .data-toggle';
const DATA_LISTS = '#masthead .masthead-data[data-open]';
/** A list of the masthead's data popover (DataLists.svelte). */
type DataList = 'atlas' | 'colour' | 'subject' | 'detail';
/** The list in the open popover, which is fetched and drawn when the popover first opens. */
const list = (name: DataList) => `#masthead .masthead-data[data-open] [data-field="${name}"]`;
/** The summary, where its popover holds this list: one subject, or one level, offers no list of them. */
const offers = (name: DataList) => `${DATA_TOGGLE}[data-offers~="${name}"]`;
const PRECENTRAL = 'destrieux:left:29';
/** The link's camera: an exact one, or a named view. */
const CAMERA = ['cam', 'view'];
/** What the basics follow from stop to stop: the reader's brain, region and camera. */
const FOLLOWED = [...HOME_PARAMS, 'region', ...CAMERA];
/** What the reader works in above the dock: a stage tool's menu, and the bar that moves the cut. */
const STAGE_PANELS = '.popover.stage-popover, .section-bar';
const CUT_SLIDER = '.section-bar input[type="range"]';
const PANEL_GAP = 8;
/** How far a press on the brain moves before it is a drag, not a click. */
const DRAG_PX = 12;
/** How long a card that saw the reader do what it asked shows so before moving on. */
const DONE_MS = 700;

interface Edges {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const overlaps = (a: Edges, b: Edges) =>
  a.right > b.left && a.left < b.right && a.bottom > b.top && a.top < b.bottom;

/** The panels over the dock stack in one column: the card clears them as one. */
function panelsBox(): Edges | null {
  const shown = [...document.querySelectorAll(STAGE_PANELS)]
    .filter((panel) => panel.getClientRects().length)
    .map((panel) => panel.getBoundingClientRect());
  if (!shown.length) return null;
  return {
    left: Math.min(...shown.map((r) => r.left)),
    right: Math.max(...shown.map((r) => r.right)),
    top: Math.min(...shown.map((r) => r.top)),
    bottom: Math.max(...shown.map((r) => r.bottom)),
  };
}

/** Keep both ends of the card within reach when the preferred seat has too little room. */
function setAside(card: HTMLElement, box: ReturnType<typeof placedBox>, left: number, top: number) {
  const x = Math.max(PANEL_GAP, Math.min(left, innerWidth - PANEL_GAP - box.width)) - box.left;
  const y = Math.max(PANEL_GAP, Math.min(top, innerHeight - PANEL_GAP - box.height)) - box.top;
  const translate = Math.abs(x) < 0.01 && Math.abs(y) < 0.01 ? '' : `${x}px ${y}px`;
  if (card.style.translate !== translate) card.style.translate = translate;
}

/** Where driver.js placed the card: its box less the step it is part-way through. */
function placedBox(card: HTMLElement) {
  const [x = 0, y = 0] = getComputedStyle(card)
    .translate.split(' ')
    .map((value) => parseFloat(value) || 0);
  const box = card.getBoundingClientRect();
  return { left: box.left - x, top: box.top - y, width: box.width, height: box.height };
}

/** The space a card in the stage takes off its right: the card and a gap either side. */
const stageBand = (card: HTMLElement) => card.offsetWidth + 2 * PANEL_GAP;

/** The top of the dock marks the bottom of the usable stage. */
const dockTop = () => document.querySelector('.stage-dock')?.getBoundingClientRect().top;

/** In landscape the phone's list and model sit side by side. Leave the working side free. */
function landscapeColumn(at?: Seat) {
  if (at !== 'foot' && at !== 'sheetFoot' && at !== 'regionChoice') return null;
  if (!matchMedia(SIDEWAYS_QUERY).matches) return null;
  const rail = document.getElementById('sheet')?.getBoundingClientRect();
  if (!rail?.width || rail.right >= innerWidth) return null;
  const overList = at === 'foot';
  return {
    overList,
    left: overList ? rail.left : rail.right,
    width: overList ? rail.width : innerWidth - rail.right,
    top: rail.top,
  };
}

function placeInColumn(card: HTMLElement, column: NonNullable<ReturnType<typeof landscapeColumn>>) {
  const c = placedBox(card);
  const left = column.left + (column.width - c.width) / 2;
  // Leave room for a pick above the card while the reader can also reach the tree and search.
  const top = column.overList
    ? (column.top + innerHeight - c.height) / 2
    : innerHeight - PANEL_GAP - c.height;
  setAside(card, c, left, top);
}

/** Puts the card in its seat (`Seat`), and keeps it inside the window. */
function placeAtSeat(card: HTMLElement, at: Seat, selector?: string) {
  const c = placedBox(card);
  const sheet = document.getElementById('sheet');
  const middle = (innerWidth - c.width) / 2;
  if (at === 'foot' || at === 'sheetFoot') {
    const safeArea = sheet ? parseFloat(getComputedStyle(sheet).paddingBottom) : 0;
    setAside(card, c, middle, innerHeight - safeArea - PANEL_GAP - c.height);
    return;
  }
  if (at === 'regionChoice') {
    const edge = sheet!.getBoundingClientRect().top - PANEL_GAP - c.height;
    if (sheet!.dataset.panel !== 'shown') {
      // The collapsed sheet's search stays in reach.
      setAside(card, c, middle, edge);
      return;
    }
    // Leave both the brain and the search field available at half. Once the reader raises the
    // list, give the sheet to the results, including the first one just below the field.
    const field = sheet!.querySelector('.search-box')?.getBoundingClientRect();
    const belowField =
      sheet!.dataset.detent === 'half' && field?.height ? field.bottom + PANEL_GAP : Infinity;
    const stageTop = document.querySelector(STAGE)!.getBoundingClientRect().top + PANEL_GAP;
    const fits = belowField + c.height + PANEL_GAP <= innerHeight;
    setAside(card, c, middle, fits ? belowField : Math.min(stageTop, edge));
    return;
  }
  if (at === 'byTabs') {
    const { top, bottom } = document.querySelector(selector!)!.getBoundingClientRect();
    const fits = bottom + 2 * PANEL_GAP + c.height <= innerHeight;
    setAside(card, c, middle, fits ? bottom + PANEL_GAP : top - PANEL_GAP - c.height);
    return;
  }
  const top = dockTop();
  const stage = document.querySelector(STAGE)?.getBoundingClientRect();
  if (top === undefined || !stage) return;
  const cardTop = top - PANEL_GAP - c.height;
  if (at === 'stageCorner') {
    // A window too narrow to seat the card right of the list it points at seats it left of that list.
    const pointed = document.querySelector(selector!)?.getBoundingClientRect();
    let left = stage.right - PANEL_GAP - c.width;
    if (pointed && left < pointed.right + PANEL_GAP && cardTop < pointed.bottom)
      left = Math.max(stage.left + PANEL_GAP, pointed.left - PANEL_GAP - c.width);
    setAside(card, c, left, cardTop);
    return;
  }
  setAside(card, c, stage.left + PANEL_GAP, cardTop);
}

/** The band a card takes off the bottom of the stage above the dock; one on the sheet takes none. */
function bottomBand(card: HTMLElement) {
  const top = dockTop();
  const stage = document.querySelector(STAGE)?.getBoundingClientRect();
  if (top === undefined || !stage) return 0;
  const [, y = 0] = card.style.translate.split(' ').map((value) => parseFloat(value) || 0);
  const { top: placed, height } = placedBox(card);
  const cardTop = placed + y;
  // A card at the stage's top, over raised search results, is no band at its foot.
  if (cardTop + height / 2 < (stage.top + top) / 2) return 0;
  return Math.max(0, Math.round(top - cardTop + PANEL_GAP));
}

/**
 * The card at the stage's right edge, in the band the anatomy is framed clear of: centred in its
 * height, or under a colour key that reaches that far.
 */
function placeInStage(card: HTMLElement) {
  const stage = document.querySelector(STAGE)!.getBoundingClientRect();
  const c = placedBox(card);
  const left = stage.right - PANEL_GAP - c.width;
  let top = stage.top + (stage.height - c.height) / 2;
  const key = document.querySelector('.stage-keys')?.getBoundingClientRect();
  if (key?.height && key.right > left) top = Math.max(top, key.bottom + PANEL_GAP);
  // A short window's section bar reaches the card's column.
  const panel = panelsBox();
  if (panel && overlaps({ left, top, right: left + c.width, bottom: top + c.height }, panel))
    top = panel.top - PANEL_GAP - c.height;
  setAside(card, c, left, top);
}

/**
 * Where a card sits rather than over the anatomy. A phone's card keeps one seat, the foot of the
 * screen over the lowered sheet (`foot`, `sheetFoot`: beside a landscape phone's list, over it or
 * over the model). It leaves it to keep the search in reach (`regionChoice`) or a tab in sight
 * (`byTabs`). A card about a list of the data popover sits in the stage's far corner over the dock's
 * line, so the lists stay whole and the anatomy the choice changed is framed between them and the
 * card (`stageCorner`); one beside the docked MRI sits over the dock (`overDock`). Every other card
 * keeps the stage's right edge (`placeInStage`).
 */
type Seat = 'foot' | 'sheetFoot' | 'regionChoice' | 'byTabs' | 'stageCorner' | 'overDock';

/** What the reader does for a card that waits: turn the brain, open a region, or move the cut. */
type Try = 'turn' | 'pick' | 'cut';

/** The scan's download, when the cut before has not already brought it, or the data lists' chunk. */
const OPEN_WAIT_MS = 10_000;

/** Marks a card rendered but not yet placed (tour.css). */
const ENTERING = 'data-entering';
/** Marks a card that saw the reader do what it asked (tour.css). */
const DONE = 'data-done';

/**
 * Where each stop points, and the view it opens, as link parameters over the tour's own home view:
 * each stop shows its feature on the brain rather than describing it.
 */
const STOPS: Record<
  GuideStop['id'],
  {
    selector: string;
    /** What a phone points at instead, where the desktop's target has no box. */
    phoneSelector?: string;
    view?: string;
    /**
     * What the stop keeps of the scene the reader is following, over its atlases: their region,
     * their camera. A stop without it opens over the home view.
     */
    follows?: readonly string[];
    /** Never without a region: the one the reader chose, else the left precentral gyrus. */
    onRegion?: true;
    /** The card waits for the reader to do what it says, then moves on. */
    tries?: Try;
    /** A 10 mm lesion centred on this region's anchor on the loaded anatomy. */
    lesionIn?: string;
    /** A phone's sheet rises to show what the stop points at, and comes down after it. */
    raisesSheet?: true;
    /** The Linked MRI opens on the region the tour follows. */
    opensMri?: true;
    /** The Linked MRI opens beside the stop on the deficit its view paints, as the profile's own does. */
    paintsMri?: true;
    /** The masthead's data popover opens for the stop, which points at this list in it. */
    opensData?: DataList;
    /** Where a phone's card sits, rather than over the anatomy. */
    phone: Seat;
  }
> = {
  // The brain is the welcome: the card sits beside it, and nothing is dimmed.
  welcome: {
    selector: STAGE,
    follows: CAMERA,
    tries: 'turn',
    phone: 'foot',
  },
  openRegion: {
    selector: STAGE,
    follows: [...CAMERA, 'region'],
    tries: 'pick',
    phone: 'regionChoice',
  },
  // On the region the reader opened; one who went on without opening one sees the left precentral gyrus.
  regionDetail: {
    selector: '#workspace-panel',
    phoneSelector: '#sheet',
    view: 'focus=1',
    follows: [...CAMERA, 'region'],
    onRegion: true,
    raisesSheet: true,
    phone: 'sheetFoot',
  },
  // The top bar is rung, and the brain takes the colours the card names. The lists stay closed: open,
  // they would cover the brain they change on a narrow window.
  masthead: {
    selector: DATA_TOGGLE,
    view: 'colors=network',
    follows: [...CAMERA, 'region'],
    onRegion: true,
    phone: 'foot',
  },
  // The plane is the tour's to place, through the region it follows (`cutThrough`).
  section: {
    selector: dock('section'),
    follows: ['region'],
    onRegion: true,
    tries: 'cut',
    phone: 'foot',
  },
  // The function is the followed region's own, else language (`leadingFunction`).
  functions: {
    selector: tab('functions'),
    // A function is painted on HCP-MMP; opening one in the app switches the atlas and cuts too.
    view: 'atlas=hcp-mmp&cuts=hcp-mmp&tab=functions&function=language',
    follows: CAMERA,
    phone: 'byTabs',
  },
  // The list of topics, over the view the tour leaves the reader with.
  topics: { selector: STAGE, phone: 'foot' },
  // What is drawn is chosen in the masthead's lists: each stop opens them, points at one and makes
  // a choice in it, as its link would, so the reader sees on the brain what the list changes.
  atlas: {
    selector: list('atlas'),
    view: 'atlas=hcp-mmp&cuts=hcp-mmp',
    opensData: 'atlas',
    phone: 'foot',
  },
  colour: {
    selector: list('colour'),
    view: 'colors=lobe',
    opensData: 'colour',
    phone: 'foot',
  },
  // Another subject is another page, which would end the tour: the stop shows the choice, not a switch.
  subject: {
    selector: list('subject'),
    opensData: 'subject',
    phone: 'foot',
  },
  // aseg is the smallest level to fetch, and unlike the teaching set at a glance; one hemisphere
  // from its inner side shows the structures the level divides.
  internalAnatomy: {
    selector: list('detail'),
    view: 'detail=aseg&hemi=left&view=right',
    opensData: 'detail',
    phone: 'foot',
  },
  directions: {
    selector: '.orientation-gizmo',
    view: 'view=superior',
    phone: 'foot',
  },
  // The panel is not part of a link: the stop opens it.
  linkedMri: {
    selector: MRI_DOCK,
    view: 'cut=coronal',
    follows: ['region'],
    onRegion: true,
    opensMri: true,
    phone: 'foot',
  },
  medial: {
    selector: dock('display'),
    view: 'hemi=left&view=right',
    phone: 'foot',
  },
  // The brain comes apart as the stop opens, seen from the front; every other stop's view leaves
  // the explode out, so moving on, going back or closing puts it back together.
  explode: {
    selector: dock('display'),
    view: 'explode=1&view=anterior',
    phone: 'foot',
  },
  deficits: {
    selector: tab('deficits'),
    view: 'tab=deficits&deficit=aphasia',
    paintsMri: true,
    phone: 'byTabs',
  },
  circuits: {
    selector: tab('circuits'),
    view: 'tab=circuits&circuit=vision',
    phone: 'byTabs',
  },
  tracts: {
    selector: tab('diffusion'),
    view: 'tab=diffusion',
    phone: 'byTabs',
  },
  // Surface RAS differs between anatomies, so the centre is read from the one loaded.
  lesion: {
    selector: add('lesion'),
    lesionIn: PRECENTRAL,
    phone: 'foot',
  },
  // Fox et al. 2012 (Biol Psychiatry, PMID 22658708): the left DLPFC stimulation target that
  // connectivity with the subgenual cingulate optimises, in MNI. The paper names no MNI template,
  // so the stop reads it as not stated and the report gives the other templates' offsets. On this
  // brain it lands in cortex, half its 5 mm sphere in the middle frontal gyrus.
  coordinate: {
    selector: add('coordinate'),
    view: 'coord=-38,44,26&space=unstated',
    phone: 'foot',
  },
  // A reader's map is their own file and never in a link: the stop points at the tool to try.
  overlay: { selector: add('overlay'), phone: 'foot' },
};

/**
 * The basics follow one region from the surface inwards: turn the brain, choose a region, read it,
 * recolour it, cut through it, paint what it does. A first visit runs these, then the list.
 */
const TOPICS: Record<GuideTopic, readonly GuideStop['id'][]> = {
  basics: ['welcome', 'openRegion', 'regionDetail', 'masthead', 'section', 'functions', 'topics'],
  drawn: ['atlas', 'colour', 'subject', 'internalAnatomy'],
  inside: ['directions', 'linkedMri', 'medial', 'explode'],
  findings: ['deficits', 'circuits', 'tracts'],
  adding: ['lesion', 'coordinate', 'overlay'],
};

/** The basics' stops that show the followed region on the surface: the scene is taken up as each is left. */
const LEADS: ReadonlySet<GuideStop['id']> = new Set([
  'welcome',
  'openRegion',
  'regionDetail',
  'masthead',
]);

/**
 * A coronal cut through a region's anchor. Behind `REAR_MM` it is seen from the back, which leaves
 * the larger part of the brain behind the cut face.
 */
const REAR_MM = -45;
const cutThrough = (anchor: Vec3 | null) =>
  encodeState({
    cut: 'coronal',
    ...(anchor && { cutOffset: anchor[1], cutReverse: anchor[1] < REAR_MM }),
  });

/** A topic's stops, or the list of topics alone, as the settings menu opens it. */
type Kind = GuideTopic | 'list';

/** The topics this page has shown to their end, ticked in the list. */
const seen = new Set<GuideTopic>();

/** The deficit a stop's view paints. */
function deficitOf(view: string): string {
  const id = new Map(parameters(view)).get('deficit');
  if (!id) throw new Error(`A stop that opens the MRI on its paint paints nothing: ${view}`);
  return id;
}

/** Two links that set the same parameters, in whatever order. */
const sameLink = (a: string, b: string) => {
  const sorted = (hash: string) =>
    parameters(hash)
      .map((pair) => pair.join('='))
      .sort()
      .join('&');
  return sorted(a) === sorted(b);
};

/**
 * Shows a view as a link would, without a history entry per stop: the app restores the hash it
 * finds on `hashchange` (links.onHashChange). A view the page already shows is left alone, so a
 * stop that keeps the reader's camera does not move it.
 */
function showHash(hash: string) {
  if (sameLink(location.hash, hash)) return;
  history.replaceState(history.state, '', `${location.pathname}${location.search}${hash}`);
  dispatchEvent(new HashChangeEvent('hashchange'));
}

/** The scene with its camera's distance from its target scaled, the heading kept. */
function atScale(scene: [string, string][], scale: number): [string, string][] {
  if (!(scale > 0 && Number.isFinite(scale))) return scene;
  const orbit = decodeState(hashOf(scene)).state.orbit;
  if (!orbit) return scene;
  const { position, target } = orbit;
  const away = (axis: 0 | 1 | 2) => target[axis] + (position[axis] - target[axis]) * scale;
  const cam = parameters(
    encodeState({ orbit: { ...orbit, position: [away(0), away(1), away(2)] } }),
  );
  return [...scene.filter(([key]) => key !== 'cam'), ...cam];
}

/** Keys the card answers, claimed from the page's keymap; elsewhere on the page they stay the page's. */
const CARD_KEYS = new Set(['Escape', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown']);

const SHOWING = 'data-guide-showing';

const HIGHLIGHT_ARIA = ['aria-haspopup', 'aria-expanded', 'aria-controls'];

/** The tour on screen, closed by its own way out when another starts. */
let current: { finish(options?: { restore?: boolean }): void } | null = null;

const rendered = (selector: string) =>
  (document.querySelector(selector)?.getClientRects().length ?? 0) > 0;

/**
 * Builds the stops from what the layout shows now: a control it hides is left out, so the count
 * stays true. Each stop keeps its selector, not the element: the masthead re-renders as the
 * settings menu closes, and a detached element measures as an empty box at the corner. Every stop
 * leaves the page live, so the reader can try what it shows. Closing the tour, however it closes,
 * puts the reader's own view back.
 */
export interface GuideOptions {
  animate: boolean;
  /**
   * `pointer`: the last press that ended the tour was a pointer's, so focus returns without a ring.
   * `kept`: the region the reader chose stays open, as they had nothing open before.
   */
  onClose: (closed: { pointer: boolean; kept: boolean }) => void;
  /** The settings menu's language choice, offered on the first card. */
  onLanguage: (next: Language) => void;
  /**
   * The Linked MRI, docked beside the stage: opened on a region it selects, or on a deficit's paint
   * as its profile opens it.
   */
  mri: {
    open(region: string, signal: AbortSignal): unknown;
    openDeficit(deficit: string, signal: AbortSignal): unknown;
    close(): void;
  };
  /** The page's hash, first brought up to date with the picture: the app writes it a moment late. */
  link: () => string;
  /** How far off the camera stands for the brain to fill the room it has now; 0 when unknown. */
  fit: () => number;
  /** A region's name, with the function its detail lists first where it lists any. */
  describe: (region: string, lang: Language) => GuideRegion | null;
  /** A region the reader opened from the brain, tree or search. Returns the unsubscribe function. */
  onPick: (listener: (region: string) => void) => () => void;
  /** Hands focus to the live atlas, without requiring a character shortcut. */
  focusExercise: (target: 'brain' | 'search') => void;
  /** A phone's sheet: raised to show a region's detail, lowered to give the stage its room back. */
  sheet: { raise(): void; lower(): void };
  /** Keeps bands this wide on the stage's right and above its dock clear of anatomy; 0 gives one back. */
  reserve: (band: { right: number; bottom: number }) => void;
  /** The region's own voxel nearest its centroid on the loaded anatomy, surface RAS mm. */
  anchorOf: (region: string) => Vec3 | null;
  /** A first visit's: the basics at once, rather than the list of topics. */
  short?: boolean;
}

export interface GuideRegion {
  name: string;
  /** It lies on the cortex, which Focus then keeps opaque around it. */
  cortical: boolean;
  leading: { id: string; name: string } | null;
}

/** What one visit carries from topic to topic. */
interface Visit {
  /** The reader's own view, which closing puts back. */
  reader: string;
  /** They came on the plain opening view: nothing is lost if the region they chose stays open. */
  plain: boolean;
  chosen: string | null;
  /** The brain, region and camera the basics follow (`FOLLOWED`). */
  scene: [string, string][];
  /** The whole view the reader chose their region in. */
  found: [string, string][];
  /** A topic has been opened: the list then asks what comes next. */
  toured: boolean;
}

/** The presses that say whether the reader is using a pointer or the keyboard. */
const INPUTS = ['pointerdown', 'keydown'] as const;

/** What moving the cut is made of, on its slider. */
const SLIDES = ['input', 'keydown', 'wheel'] as const;
const SLIDER_KEYS = /^(Arrow|Page|Home$|End$)/;

/** What turning the brain is made of: a drag, a wheel, or a camera key on the canvas. */
const TURNS = [
  'pointerdown',
  'pointermove',
  'pointerup',
  'pointercancel',
  'wheel',
  'keyup',
] as const;

/** The languages the first card offers, each named in itself. */
const LANGUAGES: readonly { value: Language; name: string }[] = [
  { value: 'en', name: 'English' },
  { value: 'fr', name: 'Français' },
];

/** The reader's link in another language: a link that names none keeps the app's own. */
const inLanguage = (hash: string, next: Language) =>
  hash.replace(/([#&])lang=[^&]*/, `$1lang=${next}`);

const homeOf = (hash: string) => parameters(hash).filter(([key]) => HOME_PARAMS.includes(key));

const hashOf = (pairs: Iterable<readonly [string, string]>) =>
  `#${[...new Map(pairs)].map((pair) => pair.join('=')).join('&')}`;

/** The list of topics, from the settings menu; a first visit passes `short` and starts on the basics. */
export function startGuide(lang: Language, options: GuideOptions): void {
  current?.finish();
  writePref(PREF_KEYS.guide, SEEN);
  const reader = location.hash;
  const plain = parameters(reader).every(([key]) => [...HOME_PARAMS, ...CAMERA].includes(key));
  const visit: Visit = {
    reader,
    plain,
    chosen: null,
    scene: homeOf(reader),
    found: [],
    toured: false,
  };
  drive(lang, options, visit, options.short ? 'basics' : 'list');
}

/** What a stop points at in this layout. */
const targetOf = (id: GuideStop['id'], phone: boolean) =>
  (phone && STOPS[id].phoneSelector) || STOPS[id].selector;

/** The stops a layout can show now: a control it hides is left out, so the count stays true. */
function shownStops(lang: Language, kind: Kind, docksMri: boolean, phone: boolean): GuideStop[] {
  const { stops } = lang === 'fr' ? guide.fr : guide.en;
  const ids = kind === 'list' ? (['topics'] as const) : TOPICS[kind];
  return ids
    .filter((id) => {
      const { opensMri, opensData } = STOPS[id];
      return opensMri ? docksMri : rendered(opensData ? offers(opensData) : targetOf(id, phone));
    })
    .map((id) => stops.find((stop) => stop.id === id)!);
}

/** One topic in one language, over the reader's view, which closing puts back. */
function drive(lang: Language, options: GuideOptions, visit: Visit, kind: Kind): void {
  const { animate, onClose, onLanguage, mri, onPick, sheet, reserve, anchorOf } = options;
  const copy = lang === 'fr' ? guide.fr : guide.en;
  // The reader's colour gives way to the stops' own.
  const home = homeOf(visit.reader);
  const isMniTemplate = home.some(([key, value]) => key === 'anatomy' && value === 'mni152');
  const regionIn = (pairs: [string, string][]) => new Map(pairs).get('region');
  /** The region the basics follow. */
  const followed = () => regionIn(visit.scene) ?? visit.chosen ?? PRECENTRAL;
  /** Takes up the scene as the reader leaves it, before the next stop changes the picture. */
  const follow = (from: GuideStop['id']) => {
    // The list is over the view the tour leaves: what the reader does to it there is theirs too.
    if (!LEADS.has(from) && !(from === 'topics' && keeps())) return;
    const live = parameters(options.link());
    visit.scene = live.filter(([key]) => FOLLOWED.includes(key));
    if (from === 'openRegion') visit.found = live;
  };
  const keeps = () => visit.plain && visit.chosen !== null && Boolean(regionIn(visit.scene));
  /** The view the tour leaves behind: the reader's own, or theirs with the region they chose. */
  const resting = () => (keeps() ? hashOf(visit.scene) : visit.reader);
  /** Whether a phone's sheet may be up for the tour's region stops (a second pick of a region raises it too). */
  let sheetUp = false;
  const lowerSheet = () => {
    if (!sheetUp) return;
    sheetUp = false;
    sheet.lower();
  };
  /** The view a stop opens, as a link. */
  const viewOf = (id: GuideStop['id']) => {
    if (id === 'topics') return resting();
    const { view = '', follows, onRegion, lesionIn } = STOPS[id];
    const own = parameters(view);
    if (!follows) {
      if (lesionIn) {
        const centre = anchorOf(lesionIn);
        if (!centre) throw new Error(`The anatomy has no ${lesionIn} to centre the lesion on.`);
        own.push(...parameters(encodeState({ lesion: { centre: [...centre], radius: 10 } })));
      }
      return hashOf([...home, ...own]);
    }
    const kept = visit.scene.filter(([key]) => HOME_PARAMS.includes(key) || follows.includes(key));
    if (onRegion) kept.push(['region', followed()]);
    if (id === 'regionDetail') {
      const found = regionIn(visit.found) === followed() ? visit.found : [];
      const has = (name: string) => found.some(([key]) => key === name);
      // As the app's own Focus draws it; a search that focused the region has settled that already.
      if (!has('focus') && options.describe(followed(), lang)?.cortical) {
        own.push(['keepcortex', '1']);
      }
      // A search result may have opened a cut or changed what is drawn to show itself: the detail
      // keeps that view. A region seen on its cut would lose it to the focus.
      return hashOf([...found, ...kept, ...(has('cut') ? [] : own)]);
    }
    if (id === 'section') own.push(...parameters(cutThrough(anchorOf(followed()))));
    const leading = id === 'functions' && options.describe(followed(), lang)?.leading;
    if (leading) own.push(['function', leading.id]);
    return hashOf([...kept, ...own]);
  };
  // Whether the tour opened the panel, so leaving its stops closes only what the tour opened.
  let openedMri = false;
  let mriRequest: AbortController | null = null;
  let keepScene: GuideStop['id'] | null = null;
  // The link the view writes is applied later, so the MRI is opened on what the stop names.
  const openMri = (id: GuideStop['id'], open: (signal: AbortSignal) => unknown) => {
    mriRequest?.abort();
    mriRequest = new AbortController();
    openedMri ||= !document.querySelector(MRI_DOCK);
    if (!keepScene) showHash(viewOf(id));
    open(mriRequest.signal);
  };
  const leaveMri = () => {
    mriRequest?.abort();
    mriRequest = null;
    if (!openedMri) return;
    openedMri = false;
    mri.close();
    // The stage widens back: the next card is placed against the settled layout.
    requestAnimationFrame(() => tour.refresh());
  };
  // The popover stays open under a press on the card (DataBar.svelte), so stops on its lists follow
  // one another without it closing; a press elsewhere closes it, and the next of its stops reopens it.
  let openedData = false;
  const dataOpen = () =>
    document.querySelector(DATA_TOGGLE)!.getAttribute('aria-expanded') === 'true';
  const openData = () => {
    leaveMri();
    if (dataOpen()) return;
    openedData = true;
    document.querySelector<HTMLElement>(DATA_TOGGLE)!.click();
  };
  const leaveData = () => {
    if (!openedData) return;
    openedData = false;
    if (dataOpen()) document.querySelector<HTMLElement>(DATA_TOGGLE)!.click();
  };
  const phoneSize = matchMedia(PHONE_QUERY);
  let phone = phoneSize.matches;
  // A guide card can sit beside the dock. A native MRI dialog would make that card inert.
  const canDock = () =>
    rendered(STAGE) && !phoneSize.matches && !document.fullscreenElement && hasMriDockRoom();
  let docksMri = canDock();
  let stops = shownStops(lang, kind, docksMri, phone);
  // What a stop does before it is shown; the card waits for the panel it opens.
  const enter: ((() => void) | null)[] = [];
  // Whether a stop's card sits in the stage; a phone's stage is under the sheet, so it keeps its own.
  const inStage: boolean[] = [];
  // Where each stop's card sits on a phone, if not where driver.js puts it.
  const seats: { at?: Seat; selector?: string }[] = [];
  let ownAria: (string | null)[] = [];
  const buildSteps = (): DriveStep[] => {
    enter.length = 0;
    inStage.length = 0;
    seats.length = 0;
    return stops.map(({ id, title, body }, index) => {
      const { view = '', opensMri, paintsMri, opensData } = STOPS[id];
      const selector = targetOf(id, phone);
      const paintDocked = Boolean(paintsMri) && docksMri;
      const beside = paintDocked || Boolean(opensMri);
      enter.push(
        opensMri
          ? () => openMri(id, (signal) => mri.open(followed(), signal))
          : paintDocked
            ? () => openMri(id, (signal) => mri.openDeficit(deficitOf(view), signal))
            : opensData
              ? openData
              : null,
      );
      // Beside the docked MRI the stage is too narrow for a band down its right: the card sits over
      // the dock instead, and the anatomy is framed above it.
      inStage.push(!phone && !beside && !opensData);
      seats.push(
        phone
          ? { at: STOPS[id].phone, selector }
          : beside
            ? { at: 'overDock' }
            : opensData
              ? { at: 'stageCorner', selector }
              : {},
      );
      return {
        element: selector,
        ...((opensMri || opensData) && { waitForElement: OPEN_WAIT_MS }),
        popover: {
          title,
          description:
            isMniTemplate && (id === 'welcome' || id === 'tracts') ? copy.template[id] : body,
          side: 'left',
          align: 'center',
          // The first card has no way back: the button goes rather than sitting greyed out.
          ...(index === 0 && { showButtons: ['next', 'close'] }),
          doneBtnText: id !== 'topics' ? copy.allTopics : options.short ? copy.explore : copy.done,
        },
        onHighlightStarted: (element) => {
          ownAria = HIGHLIGHT_ARIA.map((name) => element?.getAttribute(name) ?? null);
          if (keepScene !== id) showHash(viewOf(id));
          keepScene = null;
          if (phone && STOPS[id].raisesSheet) {
            sheet.raise();
            sheetUp = true;
          } else lowerSheet();
          // driver.js's class on the body dims the page and makes it inert around the target.
          document.body.classList.remove('driver-active');
        },
      };
    });
  };
  let steps = buildSteps();
  // A missing dock can still be loading before driver.js reports its new active index.
  let requestedStop = stops[0]!.id;
  let doneTimer = 0;
  const move = (index: number, keep = false) => {
    clearTimeout(doneTimer);
    if (!keep) follow(requestedStop);
    requestedStop = stops[index]!.id;
    keepScene = keep ? requestedStop : null;
    const opening = enter[index];
    if (!STOPS[stops[index]!.id].opensData) leaveData();
    if (opening) {
      // Recomputing the same stop must not restart its in-flight scan.
      if (!keep || !mriRequest) opening();
    } else leaveMri();
    tour.moveTo(index);
  };
  const tries = (index: number | undefined) =>
    index === undefined ? undefined : STOPS[stops[index]!.id].tries;
  // The reader did what the card asked: it says so, then moves on. A cut is left to be moved further.
  const tried = (what: Try) => {
    const index = tour.getActiveIndex();
    if (tries(index) !== what || !card?.isConnected || card.hasAttribute(DONE)) return;
    card.setAttribute(DONE, '');
    card.querySelector('.guide-try')!.textContent = copy.didIt;
    if (what === 'cut') return;
    doneTimer = window.setTimeout(() => {
      if (tour.getActiveIndex() === index) move(index! + 1);
    }, DONE_MS);
  };
  // A drag that moves the brain, a wheel over it or a camera key on it turns it; a click opens a region.
  let press: { x: number; y: number; turned: boolean } | null = null;
  const turning = (event: Event) => {
    const onStage = event.target instanceof Element && event.target.matches(STAGE);
    if (event.type === 'pointerdown') {
      const { clientX: x, clientY: y } = event as PointerEvent;
      press = onStage ? { x, y, turned: false } : null;
    } else if (event.type === 'pointermove') {
      const { clientX, clientY } = event as PointerEvent;
      if (press) press.turned ||= Math.hypot(clientX - press.x, clientY - press.y) > DRAG_PX;
    } else if (event.type === 'pointerup' || event.type === 'pointercancel') {
      if (press?.turned) tried('turn');
      press = null;
    } else if (
      onStage &&
      (event.type === 'wheel' || CAMERA_KEYS.has((event as KeyboardEvent).key))
    ) {
      tried('turn');
    }
  };
  for (const type of TURNS)
    document.addEventListener(type, turning, { capture: true, passive: true });
  // The slider steps itself on its keys and wheel, which raise no input event.
  const sliding = (event: Event) => {
    const { target, type } = event;
    if (!(target instanceof Element && target.matches(CUT_SLIDER))) return;
    if (type !== 'keydown' || SLIDER_KEYS.test((event as KeyboardEvent).key)) tried('cut');
  };
  for (const type of SLIDES)
    document.addEventListener(type, sliding, { capture: true, passive: true });
  // A list choice or a repeat pick on the brain can raise the sheet. Lowering it at peek is a no-op.
  const unpick = onPick((region) => {
    if (LEADS.has(requestedStop)) visit.chosen = region;
    sheetUp ||= phone;
    tried('pick');
  });
  // A panel opens, closes or settles from its entrance: the card is placed against it again.
  let card: HTMLElement | null = null;
  let focusAfterLayout: (() => HTMLElement | null) | null = null;
  let closingMri: HTMLDialogElement | null = null;
  let completedOnResize: GuideStop['id'] | null = null;
  let placing = 0;
  const placeCard = () => {
    placing ||= requestAnimationFrame(() => {
      placing = 0;
      if (!card?.isConnected) return;
      const index = tour.getActiveIndex() ?? -1;
      // The top bar's lists, opened by the reader, take the stage's left: the card leaves the brain
      // the rest, from the far corner.
      const overLists = !phone && requestedStop === 'masthead' && rendered(DATA_LISTS);
      // Its card had them opened, so they close with it.
      openedData ||= overLists;
      const seat: (typeof seats)[number] | undefined = overLists
        ? { at: 'stageCorner', selector: DATA_LISTS }
        : seats[index];
      const seatedInStage = inStage[index] && !overLists;
      const column = phone ? landscapeColumn(seat?.at) : null;
      // Fit the column first. The narrower lines may make the footer sticky.
      if (column) card.style.maxWidth = `${column.width - 2 * PANEL_GAP}px`;
      else card.style.removeProperty('max-width');
      const fillsHeight = card.offsetHeight >= innerHeight - 2 * PANEL_GAP;
      card.toggleAttribute('data-scrollable', fillsHeight && card.scrollHeight > card.clientHeight);
      if (card.hasAttribute('data-scrollable')) {
        const footer = card.querySelector<HTMLElement>('.driver-popover-footer')!;
        card.style.scrollPaddingBottom = `${footer.offsetHeight + PANEL_GAP}px`;
      } else card.style.removeProperty('scroll-padding-bottom');
      // Once picked, a card stays put and gives its band back: on a phone a second pick raises the
      // sheet, which would otherwise carry the card up over the anatomy and squeeze it under the card.
      const picked = card.hasAttribute(DONE) && tries(index) === 'pick';
      if (!picked) {
        if (column) placeInColumn(card, column);
        else if (seatedInStage) placeInStage(card);
        else if (seat?.at) placeAtSeat(card, seat.at, seat.selector);
      }
      if (seatedInStage) reserve({ right: stageBand(card), bottom: 0 });
      else reserve({ right: 0, bottom: picked || column?.overList ? 0 : bottomBand(card) });
      if (card.hasAttribute(ENTERING)) {
        // The native dialog returns focus to its opener in its close event, after it leaves the top layer.
        if (closingMri) return;
        // Read once so the first seat is taken without the transition, then shown; a hidden card
        // cannot hold focus. Next stays in view even when the reader scrolls the description.
        void getComputedStyle(card).translate;
        card.removeAttribute(ENTERING);
        const target =
          focusAfterLayout?.() ?? card.querySelector<HTMLElement>('.driver-popover-next-btn');
        focusAfterLayout = null;
        target?.focus({ preventScroll: true });
      }
    });
  };
  const menus = new MutationObserver(placeCard);
  // A sheet can move between half and full without adding or removing any elements.
  const sheetSize = new ResizeObserver(() => {
    if (STOPS[requestedStop].selector === STAGE || requestedStop === 'regionDetail') placeCard();
  });
  const panel = document.getElementById('sheet');
  if (panel) sheetSize.observe(panel);
  function onMriClosed(event: Event) {
    if (!closingMri || event.currentTarget !== closingMri || closingMri.open) return;
    closingMri.removeEventListener('close', onMriClosed);
    closingMri = null;
    placeCard();
  }
  menus.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['aria-expanded'],
  });
  const settled = ['transitionend', 'animationend'] as const;
  for (const type of settled) document.addEventListener(type, placeCard, true);
  let layoutFrame = 0;
  const reconcileLayout = () => {
    layoutFrame = 0;
    const fits = canDock();
    const sameShell = phone === phoneSize.matches && docksMri === fits;
    // A scan temporarily narrows the stage. Its Add menu recovers when the dock closes.
    if (sameShell && (mriRequest || document.querySelector(MRI_DOCK))) {
      placeCard();
      return;
    }
    const available = shownStops(lang, kind, fits, phoneSize.matches);
    if (
      sameShell &&
      available.length === stops.length &&
      available.every((stop, i) => stop.id === stops[i]?.id)
    ) {
      placeCard();
      return;
    }
    const oldStops = stops;
    phone = phoneSize.matches;
    docksMri = fits;
    stops = available;
    // If the current target disappeared, continue at the next surviving stop in the original order.
    const from = oldStops.findIndex(({ id }) => id === requestedStop);
    const next =
      oldStops.slice(from).find((old) => stops.some((stop) => stop.id === old.id)) ??
      stops[stops.length - 1]!;
    const index = stops.findIndex(({ id }) => id === next.id);
    const same = next.id === requestedStop;
    if (openedMri && !fits) {
      const modal = document.querySelector<HTMLDialogElement>(
        'dialog[data-variant="imaging"]:modal',
      );
      if (modal) {
        closingMri = modal;
        modal.addEventListener('close', onMriClosed);
      }
    }
    const active = document.activeElement;
    if (same && active instanceof HTMLElement && active !== document.body) {
      if (card?.contains(active)) {
        const name = active.getAttribute('aria-label') ?? active.textContent;
        focusAfterLayout = () =>
          [...(card?.querySelectorAll('button') ?? [])].find(
            (b) => (b.getAttribute('aria-label') ?? b.textContent) === name,
          ) ?? null;
      } else if (!active.closest('dialog,.mpr-dock')) {
        focusAfterLayout = () => (active.isConnected && active.checkVisibility() ? active : null);
      }
    }
    completedOnResize = same && card?.hasAttribute(DONE) ? next.id : null;
    steps = buildSteps();
    tour.setConfig({ ...tour.getConfig(), steps });
    move(index, same);
  };
  const resizeGuide = () => {
    // The stage's ResizeObserver reports its new rectangle after this frame. The dock then
    // publishes which Add choices fit, before the guide reads them on the following frame.
    cancelAnimationFrame(layoutFrame);
    layoutFrame = requestAnimationFrame(() => {
      layoutFrame = requestAnimationFrame(reconcileLayout);
    });
  };
  addEventListener('resize', resizeGuide);
  document.addEventListener('fullscreenchange', resizeGuide);
  // How the reader last acted, so the close hands focus back the way it came (WCAG 2.4.7 asks for a
  // ring after the keyboard, not after a tap that ended the tour).
  let pointer = false;
  const pressed = (event: Event) => (pointer = event.type === 'pointerdown');
  for (const type of INPUTS) document.addEventListener(type, pressed, true);
  document.documentElement.setAttribute(SHOWING, '');
  const tour = driver({
    steps,
    animate,
    showProgress: true,
    nextBtnText: copy.next,
    prevBtnText: copy.previous,
    doneBtnText: copy.done,
    closeBtnLabel: copy.close,
    popoverClass: 'guide-card',
    overlayColor: 'var(--overlay-halo-core)',
    overlayOpacity: 0.5,
    stagePadding: 6,
    stageRadius: 6,
    popoverOffset: 8,
    // The reader tries what a stop points at; a click outside the card never ends the tour.
    disableActiveInteraction: false,
    overlayClickBehavior: 'none',
    // The card answers its keys itself, so Escape in an open menu closes the menu, not the tour.
    allowKeyboardControl: false,
    onNextClick: () => {
      const index = tour.getActiveIndex()! + 1;
      if (index < steps.length) move(index);
      else if (requestedStop === 'topics') finish();
      else {
        seen.add(kind as GuideTopic);
        go('list');
      }
    },
    onPrevClick: () => move(tour.getActiveIndex()! - 1),
    onPopoverRender: ({
      wrapper,
      title,
      description,
      progress,
      footerButtons,
      nextButton,
      previousButton,
    }) => {
      const index = tour.getActiveIndex()!;
      const { id } = stops[index]!;
      wrapper.lang = lang;
      wrapper.dataset.stop = id;
      const counted = stops.filter((stop) => stop.id !== 'topics').length;
      progress.textContent = id === 'topics' ? '' : copy.progress(index + 1, counted);
      if (id === 'regionDetail') title.textContent = regionName() ?? title.textContent;
      const leading = id === 'functions' && options.describe(followed(), lang)?.leading;
      if (leading) {
        title.textContent = leading.name;
        description.textContent = copy.leadingFunction;
      }
      card = wrapper;
      // A new card waits unseen for its seat, rather than drawing where driver.js put it and sliding over.
      wrapper.setAttribute(ENTERING, '');
      // The anatomy eases out of the band first; the card follows the stage once it has.
      if (!phone) reserve({ right: inStage[index] ? stageBand(wrapper) : 0, bottom: 0 });
      placeCard();
      if (id === 'welcome') footerButtons.prepend(languageButton());
      if (id === 'topics') {
        if (kind === 'basics') seen.add('basics');
        else if (!visit.toured) title.textContent = copy.topicsTitle;
        description.replaceChildren(...topicList());
        // driver.js hides a description it was given no words for.
        description.style.display = 'block';
      }
      if (phone && STOPS[id].opensData)
        document.querySelector(STOPS[id].selector)?.scrollIntoView({ block: 'start' });
      const handsOn = tries(index);
      if (handsOn) {
        title.before(yourTurn(handsOn));
        if (completedOnResize === id) tried(handsOn);
      }
      completedOnResize = null;
      title.setAttribute('role', 'heading');
      title.setAttribute('aria-level', '2');
      wrapper.addEventListener('keydown', (event) => {
        if (event.defaultPrevented || event.isComposing || !CARD_KEYS.has(event.key)) return;
        if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
        if (
          wrapper.hasAttribute('data-scrollable') &&
          (event.key === 'ArrowUp' || event.key === 'ArrowDown')
        ) {
          // Leave native scrolling to the card and keep the arrow out of the atlas keymap.
          event.stopPropagation();
          return;
        }
        event.preventDefault();
        if (event.key === 'Escape') finish();
        // On the list Next closes the tour, which is no step to the right.
        else if (event.key === 'ArrowRight' && id !== 'topics') nextButton.click();
        else if (event.key === 'ArrowLeft' && tour.hasPreviousStep()) previousButton.click();
      });
    },
    // driver.js marks the target as opening the card, which a canvas, toolbar or tab list may not
    // carry, and which a control that opens something of its own already says of that.
    onHighlighted: (element) => {
      HIGHLIGHT_ARIA.forEach((name, i) => {
        const own = ownAria[i] ?? null;
        if (own === null) element?.removeAttribute(name);
        else element?.setAttribute(name, own);
      });
    },
    // Done and the close button pass here; `onDestroyed` is skipped when the tour ends before a
    // stop's first frame.
    onDestroyStarted: () => finish(),
  });
  /** Over a card that waits for the reader: it asks, and says when they have done it. */
  function yourTurn(exercise: Try) {
    const row = document.createElement('div');
    row.className = 'guide-exercise';
    const line = document.createElement('p');
    line.className = 'guide-try';
    line.setAttribute('aria-live', 'polite');
    line.textContent = copy.yourTurn;
    // The arrows on a card change stops. Give the reader a Tab stop that takes them to
    // the real controls. Only using those completes the exercise.
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'guide-focus';
    button.toggleAttribute('data-keys', exercise !== 'pick');
    button.textContent = exercise === 'pick' ? t(lang, 'navigator').searchLabel : copy.useArrows;
    button.addEventListener('click', () => {
      if (exercise === 'cut') document.querySelector<HTMLElement>(CUT_SLIDER)?.focus();
      else options.focusExercise(exercise === 'turn' ? 'brain' : 'search');
    });
    row.append(line, button);
    return row;
  }
  const regionName = () => options.describe(followed(), lang)?.name;
  /** Another topic, or the list, over the same visit: the reader's view waits for the close. */
  function go(next: Kind, language = lang) {
    self.finish({ restore: false });
    visit.toured = true;
    drive(language, options, visit, next);
  }
  /** Each topic with what its stops cover on this layout, ticked once seen. */
  function topicList() {
    const list = document.createElement('ul');
    list.className = 'guide-topics';
    list.setAttribute('role', 'list');
    for (const topic of Object.keys(TOPICS) as GuideTopic[]) {
      const covers = shownStops(lang, topic, docksMri, phone).flatMap(({ label }) => label ?? []);
      // A first visit has just come from the basics.
      if (!covers.length || (topic === 'basics' && options.short)) continue;
      const button = document.createElement('button');
      button.type = 'button';
      const name = document.createElement('span');
      name.className = 'guide-topic-name';
      name.textContent = copy.topics[topic];
      const detail = document.createElement('span');
      detail.className = 'guide-topic-covers';
      const line = covers.join(', ');
      detail.textContent = line.charAt(0).toUpperCase() + line.slice(1);
      button.append(name, ' ', detail);
      if (seen.has(topic)) {
        const tick = document.createElement('span');
        tick.className = 'guide-topic-seen';
        tick.textContent = copy.topicSeen;
        button.append(' ', tick);
      }
      button.addEventListener('click', () => go(topic));
      const item = document.createElement('li');
      item.append(button);
      list.append(item);
    }
    if (!options.short) return [list];
    const kept = document.createElement('p');
    kept.className = 'guide-kept';
    kept.textContent = copy.topicsKept;
    return [list, kept];
  }
  /** The first card's way into the other language: the tour starts again in it. */
  function languageButton() {
    const { value, name } = LANGUAGES.find((language) => language.value !== lang)!;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'driver-popover-footer-btn guide-language';
    button.lang = value;
    button.textContent = name;
    button.addEventListener('click', () => {
      onLanguage(value);
      visit.reader = inLanguage(visit.reader, value);
      visit.scene = homeOf(visit.reader);
      go(kind, value);
    });
    return button;
  }
  const self = {
    /** Ends the tour; a restart in another language keeps the reader's view for its own close. */
    finish({ restore = true } = {}) {
      if (current !== self) return;
      current = null;
      if (restore) follow(requestedStop);
      menus.disconnect();
      sheetSize.disconnect();
      closingMri?.removeEventListener('close', onMriClosed);
      cancelAnimationFrame(placing);
      clearTimeout(doneTimer);
      unpick();
      for (const type of TURNS) document.removeEventListener(type, turning, true);
      for (const type of SLIDES) document.removeEventListener(type, sliding, true);
      for (const type of settled) document.removeEventListener(type, placeCard, true);
      for (const type of INPUTS) document.removeEventListener(type, pressed, true);
      removeEventListener('resize', resizeGuide);
      document.removeEventListener('fullscreenchange', resizeGuide);
      cancelAnimationFrame(layoutFrame);
      // The next topic's card takes its own band: the brain does not go out to the full stage between.
      if (restore) {
        // A link's camera holds its distance, which was for the room beside the card.
        const beside = options.fit();
        reserve({ right: 0, bottom: 0 });
        visit.scene = atScale(visit.scene, options.fit() / beside);
      }
      leaveMri();
      leaveData();
      lowerSheet();
      tour.destroy();
      document.documentElement.removeAttribute(SHOWING);
      if (!restore) return;
      showHash(resting());
      onClose({ pointer, kept: keeps() });
    },
  };
  const finish = () => self.finish();
  current = self;
  // A topic that starts on a list or a panel opens it as any stop does.
  enter[0]?.();
  tour.drive();
}
