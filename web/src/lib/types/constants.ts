/** Camera presets, in the order the legacy `VIEW_DIRECTIONS` declares them. */
export const VIEW_NAMES = [
  'oblique',
  'left',
  'right',
  'anterior',
  'posterior',
  'superior',
  'inferior',
] as const;

/** Section modes. */
export const CUTS = ['off', 'sagittal', 'coronal', 'axial', 'oblique'] as const;

/**
 * What the cortical surface is coloured by.
 * The legacy code declares this list twice; there is one here.
 */
export const SURFACE_COLORS = [
  'tissue',
  'mri',
  'lobe',
  'atlas',
  'lobe-regions',
  'network',
  'network-17',
  'cab-np',
  'territory',
  'striatal',
  'cerebellar',
  'thickness',
  'sulc',
] as const;

export const FUNCTIONAL_LEVELS = ['named', 'sections'] as const;

export const HEMISPHERES = ['both', 'left', 'right'] as const;

/** The workspace's explorers. */
export const EXPLORERS = ['anatomy', 'functions', 'deficits', 'circuits', 'diffusion'] as const;

/** The workspace's modes: the same list as the explorers. */
export const MODES = EXPLORERS;

/** What colours the brain beside a placed lesion: nothing, its functions' territories, or its findings' regions. */
export const LESION_MODES = ['lesion', 'functions', 'deficits'] as const;

/** The reader's highlight colours, as links name them: the deficits' six finding colours, in their order. */
export const HIGHLIGHT_COLORS = ['blue', 'raspberry', 'green', 'amber', 'violet', 'pink'] as const;

/** The movements the body map tells apart, in the order of their published codes (1, 2, 3). */
export const BODY_PARTS = ['foot', 'hand', 'tongue'] as const;

/** The most regions a reader can highlight at once. */
export const MAX_HIGHLIGHTS = 12;

/** A placed lesion's radius slider, in millimetres. */
export const LESION_RADIUS = { min: 3, max: 30, initial: 10 } as const;

/** A region's functions listed before "Show all N", in the Functions tab and the region inspector. */
export const REGION_ROWS_SHOWN = 8;

/**
 * The compact interface. CSS cannot share it (custom media is not native), so
 * the literal is repeated in the stylesheets and components;
 * a test keeps them in step.
 */
export const PHONE_QUERY = '(max-width: 800px), (max-height: 480px) and (orientation: landscape)';

/** The narrower phone device profile, kept apart from the layout query. */
export const PHONE_DEVICE_QUERY =
  '(max-width: 640px), (max-height: 480px) and (orientation: landscape)';

/** A finger rather than a mouse. */
export const COARSE_POINTER_QUERY = '(pointer: coarse)';
