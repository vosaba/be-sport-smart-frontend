import { describe, expect, it } from 'vitest';

import type { LatestValue } from '../../../domain/athlete';
import type { Translate } from '../../../domain/translate';
import i18nForTests from '../../../test/i18nForTests';
import {
  captionText, highlightChipText, highlightLineText, lowSharpnessText, needsText, noPlaysText, notRecommendedTip, phoneRulerLabel, phoneSubText,
  rulerAria, rulerLegend, stateText, subText, titleText,
} from '../standingsCopy';

// G2-C3's words: the English defaults in code and the static en file say the same, and the rules for the lines.

const fromFile: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;

const latest = (values: Record<string, string | null>): Record<string, LatestValue> => Object.fromEntries(Object.entries(values).map(([measure, value]) => [
  measure, { measure, value, notation: value === null ? 'NotSure' : null, measuredOn: '2026-09-12', source: 'Home' } satisfies LatestValue,
]));

const label = (m: string) => ({ height: 'height', weight: 'weight', wing_span: 'wing span', throw: 'throw speed', kick: 'kick speed' }[m] ?? m);
const atFacility = (m: string) => m === 'throw' || m === 'kick';

describe('the static en file says what the code defaults say', () => {
  const cases: [string, (t: Translate) => unknown][] = [
    ['titles', (t) => [titleText('Mia', t), titleText(null, t), subText('Mia', t), subText(null, t), phoneSubText(33, t), phoneSubText(null, t)]],
    ['captions', (t) => [captionText('Mia', 33, t), captionText(null, 33, t)]],
    ['ruler', (t) => [rulerLegend(65, true, t), rulerLegend(65, false, t), rulerAria(61, 65, true, t), rulerAria(61, 65, false, t), phoneRulerLabel(true, t), phoneRulerLabel(false, t)]],
    ['note', (t) => [lowSharpnessText(4, 5, 'five', t), lowSharpnessText(1, 1, 'one', t)]],
    ['chips', (t) => [highlightChipText('Mia', t), highlightChipText(null, t)]],
    ['highlight', (t) => [
      highlightLineText('Leo', 'Male', [{ sport: 'Volleyball', rank: 2, position: { name: 'Setter', ordinal: '1st', of: 6 } }, { sport: 'Golf', rank: null }], 33, t),
      highlightLineText(null, null, [{ sport: 'Volleyball', rank: 2, position: { name: 'Setter', ordinal: null, of: 6 } }], 33, t),
      noPlaysText('Ava', 'Female', t), noPlaysText(null, null, t),
    ]],
    ['tip', (t) => [notRecommendedTip('Mia', t), notRecommendedTip(null, t)]],
    ['needs', (t) => [
      needsText({ requires: ['height', 'throw'], latest: {}, profileWarnings: [], label, atFacility }, t),
      needsText({ requires: ['age'], latest: {}, profileWarnings: ['ageOutOfRange'], label, atFacility }, t),
    ]],
    ['states', (t) => [stateText('Mia', 'Female', t), stateText(null, null, t)]],
  ];
  it.each(cases)('%s', (_name, words) => {
    expect(words(fromFile)).toEqual(words(undefined as unknown as Translate));
  });
});

describe('needsText (Unknown rows)', () => {
  const needs = (requires: string[], values: Record<string, string | null> = {}, warnings: string[] = []) =>
    needsText({ requires, latest: latest(values), profileWarnings: warnings, label, atFacility });

  it('names up to two missing required measures, home and Combine Day forms', () => {
    expect(needs(['height', 'weight', 'wing_span'])).toBe('Needs height and weight');
    expect(needs(['height', 'weight'], { height: '148' })).toBe('Needs weight');
    expect(needs(['throw'])).toBe('Needs throw speed (Combine Day)');
    expect(needs(['height', 'kick'])).toBe('Needs height and kick speed (Combine Day)');
  });

  it('Not sure counts as missing; nothing missing gives null', () => {
    expect(needs(['wing_span'], { wing_span: null })).toBe('Needs wing span');
    expect(needs(['height'], { height: '148' })).toBeNull();
    expect(needs([])).toBeNull();
  });

  it('age past the formulas’ range, only when the sport requires age', () => {
    expect(needs(['age', 'height'], {}, ['ageOutOfRange'])).toBe('Age is past the formulas’ range');
    expect(needs(['height'], {}, ['ageOutOfRange'])).toBe('Needs height');
  });
});

describe('the highlight line', () => {
  it('names each sport with its rank, at most five', () => {
    const six = ['A', 'B', 'C', 'D', 'E', 'F'].map((sport, i) => ({ sport, rank: i + 1 }));
    expect(highlightLineText('Mia', 'Female', six, 33)).toBe(
      'Mia’s sports are marked: A, No. 1 of 33; B, No. 2 of 33; C, No. 3 of 33; D, No. 4 of 33; E, No. 5 of 33. More sports are added in her profile.',
    );
    expect(highlightLineText('Mia', 'Female', [], 33)).toBeNull();
  });
});
