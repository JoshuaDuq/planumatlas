import { gpuRendererName, isCoarse } from '../../lib/engine/render/device.ts';

/** The build's entry script, which names the deploy; `main.ts` under the dev server. */
function build(): string {
  const entry = document.querySelector<HTMLScriptElement>('script[type="module"][src]');
  return entry ? new URL(entry.src).pathname.split('/').pop()! : 'unknown';
}

/**
 * What the feedback form adds about this device when the reader asks it to, as plain lines for
 * the maintainer: the limits a display fault usually comes down to, read from a WebGL 2 context
 * of its own, which is released at once.
 */
export function deviceDetails(): string {
  const gl = document.createElement('canvas').getContext('webgl2');
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const lines = [
    `Build: ${build()}`,
    `Browser: ${navigator.userAgent}`,
    ...(gl
      ? [
          `GPU: ${gpuRendererName(gl) || 'withheld by the browser'}`,
          `WebGL 2: ${gl.getParameter(gl.MAX_VERTEX_ATTRIBS)} vertex attributes, ` +
            `${gl.getParameter(gl.MAX_TEXTURE_SIZE)} px textures, ` +
            `${gl.getParameter(gl.MAX_3D_TEXTURE_SIZE)} px 3D textures, ` +
            `${gl.getParameter(gl.MAX_SAMPLES)}× MSAA`,
        ]
      : ['WebGL 2: unavailable']),
    `Window: ${innerWidth} × ${innerHeight} CSS px at ${devicePixelRatio}×, ` +
      `${isCoarse() ? 'coarse' : 'fine'} pointer`,
    `Device: ${navigator.hardwareConcurrency} cores` +
      (memory === undefined ? '' : `, ${memory} GB memory`),
  ];
  gl?.getExtension('WEBGL_lose_context')?.loseContext();
  return lines.join('\n');
}
