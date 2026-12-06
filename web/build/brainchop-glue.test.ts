import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { withoutNodeThreadCheck } from './brainchop-glue.ts';

const glue = (name: string) =>
  readFileSync(
    fileURLToPath(new URL(`../node_modules/@brainchop/core/dist/${name}`, import.meta.url)),
    'utf8',
  );

/** What follows Emscripten's `Module` function, the only code the glue runs at the top of the module. */
const afterModule = (code: string) => {
  const end = code.lastIndexOf('export default Module;');
  expect(end).toBeGreaterThan(0);
  return code.slice(end);
};

describe('brainchop glue (BUILD-15)', () => {
  it('leaves the pthread glue no await at the top of the module', () => {
    const published = glue('brainchop-mindsnap.js');
    expect(afterModule(published)).toContain('await');
    const browser = withoutNodeThreadCheck(published)!;
    expect(afterModule(browser)).not.toContain('await');
    // Only the Node branch is gone: a thread still starts the module.
    expect(afterModule(browser)).toContain('isPthread&&Module();');
    expect(published.length - browser.length).toBe(85);
  });

  it('leaves the WebGL glue, which has none, as published', () => {
    const published = glue('brainchop-mindsnap-gl.js');
    expect(afterModule(published)).not.toContain('await');
    expect(withoutNodeThreadCheck(published)).toBeNull();
  });
});
