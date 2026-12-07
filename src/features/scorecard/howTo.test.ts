import { describe, expect, it } from 'vitest';

import { howToFor } from './howTo';
import type { Translate } from './translate';

const t: Translate = (_key, options) => String(options?.defaultValue ?? '').replace('{{measure}}', String(options?.measure ?? ''));
const runtime = (values: Record<string, string>) => (key: string) => values[key] ?? null;
const noStatic = () => undefined;

describe('how to measure', () => {
  it('height: the brand illustration with the design’s alt text, three steps, the phone paragraph, the video id', () => {
    const how = howToFor('height', 'Height', t, {
      staticLookup: noStatic,
      runtime: runtime({ 'measures.height.image': 'https://files/height.png', 'measures.height.youtubeEmbdedId': 'abc' }),
    });
    expect(how.picture).toEqual({ src: '/assets/vh/measure-height.svg', alt: 'How to measure height: back to the wall, a book flat on the head, measure to the mark' });
    expect(how.steps).toHaveLength(3);
    expect(how.paragraph).toBe('Back to the wall, a book flat on the head, measure from the floor to the mark.');
    expect(how.videoId).toBe('abc');
  });

  it('long jump and wing span: their illustrations', () => {
    expect(howToFor('long_jump', 'Long jump', t, { staticLookup: noStatic, runtime: runtime({}) }).picture?.src).toBe('/assets/vh/measure-long-jump.svg');
    expect(howToFor('wing_span', 'Wing span', t, { staticLookup: noStatic, runtime: runtime({}) }).picture?.src).toBe('/assets/vh/measure-wingspan.svg');
  });

  it('another measure: the runtime picture ("How to measure weight"), its description in place of steps; nothing without them', () => {
    const how = howToFor('weight', 'Weight', t, {
      staticLookup: noStatic,
      runtime: runtime({ 'measures.weight.image': 'https://files/weight.png', 'measures.weight.description': 'Morning, no shoes.' }),
    });
    expect(how).toEqual({ picture: { src: 'https://files/weight.png', alt: 'How to measure weight' }, steps: [], paragraph: 'Morning, no shoes.', description: 'Morning, no shoes.', videoId: null });
    expect(howToFor('resting_hr', 'Resting pulse', t, { staticLookup: noStatic, runtime: runtime({}) })).toEqual({ picture: null, steps: [], paragraph: null, description: null, videoId: null });
  });

  it('static keys win over the built-in copy', () => {
    const how = howToFor('weight', 'Weight', t, {
      staticLookup: (key) => ({ 'scorecard.howTo.weight.steps': ['One.', 'Two.'], 'scorecard.howTo.weight.alt': 'A scale' } as Record<string, unknown>)[key],
      runtime: runtime({ 'measures.weight.image': 'https://files/weight.png' }),
    });
    expect(how.steps).toEqual(['One.', 'Two.']);
    expect(how.paragraph).toBe('One. Two.');
    expect(how.picture?.alt).toBe('A scale');
  });
});
