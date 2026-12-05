import { describe, expect, test } from 'vitest';
import { languageColour, languageColours } from './language-network.ts';

const DISPLAY: [number, number] = [0.1, 0.9];

describe('LANG-02 a share draws red at the floor to yellow at the top, held above it, and nothing under the floor', () => {
  test('the ramp', () => {
    expect(languageColour(0.1, DISPLAY)).toEqual([255, 0, 0]);
    expect(languageColour(0.5, DISPLAY)).toEqual([255, 128, 0]);
    expect(languageColour(0.9, DISPLAY)).toEqual([255, 255, 0]);
    expect(languageColour(1, DISPLAY)).toEqual([255, 255, 0]);
    expect(languageColour(0.0999, DISPLAY)).toBeNull();
    expect(languageColour(Number.NaN, DISPLAY)).toBeNull();
  });

  test('byte k stands for the share k / 255: the floor falls between bytes 25 and 26', () => {
    const colours = languageColours({ levels: 255, display: DISPLAY });
    expect(colours).toHaveLength(255);
    // Index k - 1 holds byte k.
    expect(colours[24]).toBeNull();
    expect(colours[25]).not.toBeNull();
    expect(colours[254]).toEqual([255, 255, 0]);
  });
});
