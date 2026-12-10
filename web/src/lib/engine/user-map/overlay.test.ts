import assert from 'node:assert/strict';
import { test } from 'vitest';
import { COLOUR_SCALES, COLOUR_SCALE_IDS, MAP_SLOTS } from '../../core/user-map/display.ts';
import { createUserMapUniforms, setUserMapDisplay, slotUniforms } from './overlay.ts';

test("a slot's ramp holds its colour scale's ends flat: positive low and high, then negative", () => {
  const uniforms = createUserMapUniforms();
  for (let slot = 0; slot < MAP_SLOTS; slot++) {
    const { ramp } = slotUniforms(uniforms, slot);
    // Flat numbers are sent as they are; an array of vectors is copied out on every draw.
    assert.ok(ramp.value instanceof Float32Array);
    assert.deepEqual(
      [...ramp.value],
      Array.from({ length: 12 }, () => 0),
    );
    for (const colours of COLOUR_SCALE_IDS) {
      const held = ramp.value;
      setUserMapDisplay(uniforms, slot, { threshold: 1, max: 2, opacity: 1, colours });
      const { positive, negative } = COLOUR_SCALES[colours];
      assert.equal(ramp.value, held, 'the materials hold this array');
      assert.deepEqual([...ramp.value], [...positive, ...negative].flat().map(Math.fround));
    }
  }
});

test("a slot's ramp is its own, and is kept while its map is off", () => {
  const uniforms = createUserMapUniforms();
  setUserMapDisplay(uniforms, 0, { threshold: 1, max: 2, opacity: 1, colours: 'green-magenta' });
  setUserMapDisplay(uniforms, 1, { threshold: 1, max: 2, opacity: 1, colours: 'red-yellow' });
  const first = [...slotUniforms(uniforms, 0).ramp.value];
  assert.notDeepEqual(first, [...slotUniforms(uniforms, 1).ramp.value]);
  setUserMapDisplay(uniforms, 0, null);
  assert.equal(slotUniforms(uniforms, 0).on.value, false);
  assert.deepEqual([...slotUniforms(uniforms, 0).ramp.value], first);
});
