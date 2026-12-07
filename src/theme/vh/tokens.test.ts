import { describe, expect, it } from 'vitest';

import { contrastRatio } from './contrast';
import { contrastPairs } from './contrastPairs';
import { athleteColourNames, athleteColours, palette, rankColours, statusColours } from './tokens';
import css from './tokens.css?raw';

function cssVar(name: string): string | undefined {
  // First (light, :root) declaration of the variable.
  return new RegExp(`--${name}:\\s*(#[0-9A-Fa-f]{6})`).exec(css)?.[1]?.toUpperCase();
}

describe('contrast helper', () => {
  it('matches known WCAG values', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 5);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1, 5);
    // The validators' figure for the design's orange.
    expect(contrastRatio('#FFFFFF', '#B5630A')).toBeCloseTo(4.42, 2);
  });
});

describe('every token pair used for text or control edges passes AA', () => {
  it.each(contrastPairs.map((p) => [p.use, p] as const))('%s', (_use, p) => {
    expect(contrastRatio(p.fg, p.bg)).toBeGreaterThanOrEqual(p.min);
  });
});

describe('athlete colours', () => {
  it('are the six named colours', () => {
    expect([...athleteColourNames]).toEqual(['blue', 'red', 'green', 'purple', 'orange', 'teal']);
  });

  it.each(athleteColourNames.map((c) => [c]))('white text on %s passes AA (4.5:1)', (c) => {
    expect(contrastRatio('#FFFFFF', athleteColours[c])).toBeGreaterThanOrEqual(4.5);
  });

  it('uses the darkened orange, not the design value that fails', () => {
    expect(athleteColours.orange).toBe('#AD5F0A');
    expect(contrastRatio('#FFFFFF', '#B5630A')).toBeLessThan(4.5);
  });
});

describe('tokens.css and tokens.ts hold the same values', () => {
  it.each(Object.entries(palette))('--%s', (name, hex) => {
    expect(cssVar(name)).toBe(hex.toUpperCase());
  });

  it.each(athleteColourNames.map((c) => [c]))('--athlete-%s', (c) => {
    expect(cssVar(`athlete-${c}`)).toBe(athleteColours[c].toUpperCase());
  });

  it('rank and status colours', () => {
    const rankVar = (k: string) => (k === 'unknown' ? 'rank-unknown' : `rank-${k.slice(3)}`);
    for (const [k, v] of Object.entries(rankColours)) {
      expect(cssVar(`${rankVar(k)}-bg`)).toBe(v.bg.toUpperCase());
      expect(cssVar(`${rankVar(k)}-fg`)).toBe(v.fg.toUpperCase());
    }
    for (const [k, v] of Object.entries(statusColours)) {
      expect(cssVar(`status-${k}-bg`)).toBe(v.bg.toUpperCase());
      expect(cssVar(`status-${k}-fg`)).toBe(v.fg.toUpperCase());
    }
  });
});
