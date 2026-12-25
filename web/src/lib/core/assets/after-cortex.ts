declare global {
  var __planumCortex: Promise<void> | undefined;
}

/**
 * Settles once the cortex the head script requested has arrived or failed, for what the start needs
 * after it: at once where the script requested none (an embedded frame).
 */
export const cortexSettled = Promise.resolve(globalThis.__planumCortex);
