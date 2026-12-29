import type { DiffusionErrorCode } from '../i18n/diffusion.ts';

export type DiffusionInputCode = 'empty' | 'dimensions' | 'scalar' | 'units' | 'transform';

export class DiffusionInputError extends Error {
  code: DiffusionInputCode;

  constructor(code: DiffusionInputCode, message: string) {
    super(message);
    this.name = 'DiffusionInputError';
    this.code = code;
  }
}

/**
 * Bundles asked for together that did not load; the others are drawn. The cause is the failure to
 * explain: an updated site, which only a reload helps, before any other.
 */
export class TractLoadError extends AggregateError {
  readonly ids: readonly string[];
  readonly code: unknown;

  constructor(failures: readonly { id: string; error: unknown }[]) {
    const errors = failures.map(({ error }) => error);
    const cause =
      errors.find((error) => diffusionErrorCode(error) === 'asset-updated') ?? errors[0];
    const ids = failures.map(({ id }) => id);
    super(errors, `Tract bundles not loaded: ${ids.join(', ')}`, { cause });
    this.name = 'TractLoadError';
    this.ids = ids;
    this.code = (cause as { code?: unknown } | undefined)?.code;
  }
}

/** The stable code a diffusion-panel failure is shown by; the English detail stays in the console. */
export function diffusionErrorCode(error: unknown): DiffusionErrorCode {
  if (error instanceof TractLoadError) return diffusionErrorCode(error.cause);
  const code = (error as { code?: unknown } | null | undefined)?.code;
  if (code === 'asset-fetch' || code === 'asset-updated') return code;
  return error instanceof DiffusionInputError ? 'invalid-data' : 'failed';
}
