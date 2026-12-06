import { describe, expect, it } from 'vitest';

import ageCases from '../../../tests/fixtures/age-cases.json';
import i18nForTests from '../../test/i18nForTests';
import { ageInMonths, ageInYearsExact, ageOn } from '../age';
import {
  aboutCm, basedOnDate, changeBetween, changeText, formatAge, growthState, growthVelocity, heightPoints, monthsBetween,
  signedCm, sinceCm, sinceFirst, sinceWords, type GrowthMetrics,
} from '../growth';
import { buildGrowthData } from '../growthData';
import { numberWord } from '../numberWords';
import { remeasureDue } from '../remeasure';
import type { Translate } from '../translate';

import {
  AVA, AVA_BIRTH, AVA_HISTORY, AVA_LATEST, AVA_METRICS, clockAt, MIA, MIA_BIRTH, MIA_HISTORY, MIA_LATEST, MIA_METRICS,
  REMEASURE_AFTER_DAYS, row, TODAY,
} from './fixtures/growthFixtures';

// G3-C1: the pure growth calculations, on the design's numbers (p08 Growth C) and a fixed clock (5 Dec 2026).
// Every text goes through the static English namespace, so the JSON and the defaults are checked together.
const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;

const METRICS: GrowthMetrics = { bmi: 16.7, bmiAt18: 20.6, heightAt18: 163 };

describe('ageInMonths (G1 age.ts) at the design\'s dates, born January 2017', () => {
  it.each([
    ['2026-02-07', 109, '9 y 1 m'],
    ['2026-06-06', 113, '9 y 5 m'],
    ['2026-09-05', 116, '9 y 8 m'],
    ['2026-12-05', 119, '9 y 11 m'],
  ])('%s → %i months, "%s"', (date, months, text) => {
    expect(ageInMonths(2017, 1, clockAt(date))).toBe(months);
    expect(formatAge(months, t)).toBe(text);
    expect(formatAge(months)).toBe(text);
  });

  it('whole years are floor(ageInMonths / 12) for every row of age-cases.json', () => {
    for (const c of ageCases.cases) {
      const today = clockAt(c.today);
      expect(Math.floor(ageInMonths(c.birthYear, c.birthMonth, today) / 12), c.note).toBe(ageOn(c.birthYear, c.birthMonth, today));
      expect(Math.floor(ageInMonths(c.birthYear, c.birthMonth, today) / 12), c.note).toBe(c.ageYears);
    }
  });

  it('the exact age (the chart\'s x) adds the share of the month gone, and floors to the whole-year age', () => {
    expect(ageInYearsExact(2017, 1, clockAt('2026-09-01'))).toBeCloseTo(116 / 12, 10);
    expect(ageInYearsExact(2017, 1, clockAt('2026-09-05'))).toBeCloseTo((116 + 4 / 30) / 12, 10);
    expect(ageInYearsExact(2017, 1, clockAt('2026-12-05'))).toBeCloseTo((119 + 4 / 31) / 12, 10);
    // A week apart gives two places on the chart.
    expect(ageInYearsExact(2017, 1, clockAt('2026-09-12'))).toBeGreaterThan(ageInYearsExact(2017, 1, clockAt('2026-09-05')));
    for (const c of ageCases.cases) {
      expect(Math.floor(ageInYearsExact(c.birthYear, c.birthMonth, clockAt(c.today))), c.note).toBe(c.ageYears);
    }
  });
});

describe('formatAge', () => {
  it.each([[0, '0 y 0 m'], [12, '1 y 0 m'], [119, '9 y 11 m'], [216, '18 y 0 m'], [210, '17 y 6 m']])('%i → %s', (m, text) => {
    expect(formatAge(m, t)).toBe(text);
  });
});

describe('heightPoints', () => {
  it('the design heights, oldest first, with ages and the value as typed', () => {
    const points = heightPoints(AVA_HISTORY, AVA_BIRTH);
    expect(points.map((p) => [p.date, p.cm, p.ageMonths, p.source])).toEqual([
      ['2026-02-07', 131.9, 109, 'Home'],
      ['2026-06-06', 133.8, 113, 'Home'],
      ['2026-09-05', 135.2, 116, 'Home'],
    ]);
  });

  it('no heights → []; weight rows are not heights', () => {
    expect(heightPoints([], AVA_BIRTH)).toEqual([]);
    expect(heightPoints([row('weight', '2026-09-05', '30.5')], AVA_BIRTH)).toEqual([]);
  });

  it('skips Not sure and Didn\'t test rows and blank values', () => {
    const points = heightPoints([
      row('height', '2026-02-07', '131.9'),
      row('height', '2026-10-01', null, { notation: 'NotSure' }),
      row('height', '2026-11-01', null, { notation: 'DidntTest' }),
      row('height', '2026-11-02', '  '),
    ], AVA_BIRTH);
    expect(points.map((p) => p.date)).toEqual(['2026-02-07']);
  });

  it('keeps one row per day: the newest createdAt wins', () => {
    const points = heightPoints([
      row('height', '2026-09-05', '135.9', { createdAt: '2026-09-05T18:00:00Z' }),
      row('height', '2026-09-05', '135.2', { createdAt: '2026-09-05T09:00:00Z' }),
      row('height', '2026-06-06', '133.8'),
    ], AVA_BIRTH);
    expect(points.map((p) => [p.date, p.cm])).toEqual([['2026-06-06', 133.8], ['2026-09-05', 135.9]]);
  });

  it('sorts rows that arrive in any order', () => {
    const points = heightPoints([...AVA_HISTORY].reverse(), AVA_BIRTH);
    expect(points.map((p) => p.date)).toEqual(['2026-02-07', '2026-06-06', '2026-09-05']);
  });

  it('keeps "148" as typed (shown as "148", never "148.0") and marks coach heights', () => {
    const [p] = heightPoints([row('height', '2026-09-12', '148', { source: 'Coach' })], MIA_BIRTH);
    expect(String(p.cm)).toBe('148');
    expect(p.source).toBe('Coach');
    expect(p.ageMonths).toBe(133);
  });
});

describe('changes between heights', () => {
  const [feb, jun, sep] = heightPoints(AVA_HISTORY, AVA_BIRTH);

  it('the design log: "+1.9 cm in 4 months", "+1.4 cm in 3 months", "first height"', () => {
    expect(changeBetween(feb, jun)).toEqual({ cm: 1.9, months: 4 });
    expect(changeText(changeBetween(feb, jun), t)).toBe('+1.9 cm in 4 months');
    expect(changeText(changeBetween(jun, sep), t)).toBe('+1.4 cm in 3 months');
    expect(changeBetween(null, feb)).toBeNull();
    expect(changeText(changeBetween(null, feb), t)).toBe('first height');
  });

  it('within one month: "this month"; one month: "in 1 month"', () => {
    expect(changeText(changeBetween({ date: '2026-09-05', cm: 135.2 }, { date: '2026-09-26', cm: 135.6 }), t)).toBe('+0.4 cm this month');
    expect(changeText(changeBetween({ date: '2026-09-05', cm: 135.2 }, { date: '2026-10-02', cm: 135.7 }), t)).toBe('+0.5 cm in 1 month');
  });

  it('a fall reads plainly, with a minus sign and no warning', () => {
    expect(changeText(changeBetween({ date: '2026-07-05', cm: 135.5 }, { date: '2026-09-05', cm: 135.2 }), t)).toBe('−0.3 cm in 2 months');
    expect(changeText({ cm: 0, months: 2 }, t)).toBe('0.0 cm in 2 months');
  });

  it('the phone list\'s short form', () => {
    expect(changeText(changeBetween(jun, sep), t, { short: true })).toBe('+1.4 cm');
    expect(changeText(null, t, { short: true })).toBe('first height');
  });

  it('defaults read the same without i18n', () => {
    expect(changeText(changeBetween(jun, sep))).toBe('+1.4 cm in 3 months');
  });

  it('months are calendar months', () => {
    expect(monthsBetween('2026-02-07', '2026-09-05')).toBe(7);
    expect(monthsBetween('2025-12-31', '2026-01-01')).toBe(1);
    expect(monthsBetween('2026-09-01', '2026-09-30')).toBe(0);
  });

  it('signedCm rounds to one decimal without float noise', () => {
    expect(133.8 - 131.9).not.toBe(1.9);
    expect(signedCm(133.8 - 131.9)).toBe('+1.9');
    expect(signedCm(2)).toBe('+2.0');
    expect(signedCm(-0.04)).toBe('0.0');
  });
});

describe('sinceFirst', () => {
  it('the three design heights: "+3.3 cm", "three heights in seven months"', () => {
    const since = sinceFirst(heightPoints(AVA_HISTORY, AVA_BIRTH));
    expect(since).toEqual({ fromDate: '2026-02-07', cm: 3.3, months: 7, count: 3 });
    expect(sinceCm(since!, t)).toBe('+3.3 cm');
    expect(sinceWords(since!, t)).toBe('three heights in seven months');
  });

  it('null under two heights', () => {
    expect(sinceFirst([])).toBeNull();
    expect(sinceFirst(heightPoints(MIA_HISTORY, MIA_BIRTH))).toBeNull();
  });

  it('two heights in one month, and in the same month', () => {
    expect(sinceWords({ fromDate: '2026-09-05', cm: 0.5, months: 1, count: 2 }, t)).toBe('two heights in one month');
    expect(sinceWords({ fromDate: '2026-09-05', cm: 0.5, months: 0, count: 2 }, t)).toBe('two heights this month');
    expect(sinceWords({ fromDate: '2025-01-05', cm: 9, months: 20, count: 13 }, t)).toBe('13 heights in 20 months');
  });
});

describe('growthVelocity', () => {
  it('163 at 18 from 135.2 cm at 116 months → 3.3 cm a year (not today\'s widget\'s 3.09)', () => {
    expect(growthVelocity(163, 135.2, 116)).toBe(3.3);
  });

  it('null at 17 y 6 m and later, at 18, without a projection or a height, or below 0', () => {
    expect(growthVelocity(175, 170, 209)).not.toBeNull();
    expect(growthVelocity(175, 170, 210)).toBeNull();
    expect(growthVelocity(175, 170, 215)).toBeNull();
    expect(growthVelocity(175, 170, 216)).toBeNull();
    expect(growthVelocity(null, 135.2, 116)).toBeNull();
    expect(growthVelocity(Number.NaN, 135.2, 116)).toBeNull();
    expect(growthVelocity(163, null, 116)).toBeNull();
    expect(growthVelocity(163, 135.2, null)).toBeNull();
    expect(growthVelocity(130, 135.2, 116)).toBeNull();
    expect(growthVelocity(135.2, 135.2, 116)).toBe(0);
  });
});

describe('aboutCm and basedOnDate', () => {
  it('whole centimetres', () => {
    expect(aboutCm(163)).toBe(163);
    expect(aboutCm(162.5)).toBe(163);
    expect(aboutCm(165.4)).toBe(165);
    expect(aboutCm(null)).toBeNull();
    expect(aboutCm(Number.NaN)).toBeNull();
  });

  it('the later of the latest height and weight', () => {
    expect(basedOnDate({ date: '2026-09-05' }, { date: '2026-09-05' })).toBe('2026-09-05');
    expect(basedOnDate({ date: '2026-09-05' }, { date: '2026-10-01' })).toBe('2026-10-01');
    expect(basedOnDate({ date: '2026-11-05' }, { date: '2026-10-01' })).toBe('2026-11-05');
    expect(basedOnDate(null, { date: '2026-10-01' })).toBe('2026-10-01');
    expect(basedOnDate({ date: '2026-11-05' }, undefined)).toBe('2026-11-05');
    expect(basedOnDate(null, null)).toBeNull();
  });
});

describe('remeasure through G1\'s remeasureDue (no literal 90 in G3)', () => {
  it('Ava is due (dueOn 4 Dec 2026); Mia is not (dueOn 11 Dec 2026)', () => {
    expect(remeasureDue({ lastHeightOn: '2026-09-05', remeasureAfterDays: REMEASURE_AFTER_DAYS, today: TODAY })).toEqual({ due: true, dueOn: '2026-12-04' });
    expect(remeasureDue({ lastHeightOn: '2026-09-12', remeasureAfterDays: REMEASURE_AFTER_DAYS, today: TODAY })).toEqual({ due: false, dueOn: '2026-12-11' });
  });

  it('the built data uses the source\'s interval: 30 days moves dueOn', () => {
    const data = buildGrowthData({ athleteId: 'mia-id', athlete: MIA, latest: MIA_LATEST, metrics: MIA_METRICS, history: MIA_HISTORY, remeasureAfterDays: 30, today: TODAY });
    expect(data!.remeasure).toEqual({ due: true, dueOn: '2026-10-12' });
    const longer = buildGrowthData({ athleteId: 'mia-id', athlete: MIA, latest: MIA_LATEST, metrics: MIA_METRICS, history: MIA_HISTORY, remeasureAfterDays: 120, today: TODAY });
    expect(longer!.remeasure).toEqual({ due: false, dueOn: '2027-01-10' });
  });

  it('a newer Not sure height row does not move the last height date', () => {
    const history = [...AVA_HISTORY, row('height', '2026-11-30', null, { notation: 'NotSure' })];
    const data = buildGrowthData({ athleteId: 'ava-id', athlete: AVA, latest: AVA_LATEST, metrics: AVA_METRICS, history, remeasureAfterDays: 90, today: TODAY });
    expect(data!.remeasure).toEqual({ due: true, dueOn: '2026-12-04' });
    expect(data!.heights).toHaveLength(3);
  });
});

describe('numberWord', () => {
  it('one to twelve in words, digits otherwise', () => {
    expect(numberWord(1, t)).toBe('one');
    expect(numberWord(7, t)).toBe('seven');
    expect(numberWord(12, t)).toBe('twelve');
    expect(numberWord(13, t)).toBe('13');
    expect(numberWord(0, t)).toBe('0');
    expect(numberWord(2.5, t)).toBe('2.5');
    expect(numberWord(5)).toBe('five');
  });
});

describe('growthState', () => {
  const none = { due: false, dueOn: null };
  const base = { heights: [{ ageMonths: 113 }, { ageMonths: 116 }], hasWeight: true, metrics: METRICS, ageMonthsToday: 119, remeasure: none };

  it('no height, one height, history', () => {
    expect(growthState({ ...base, heights: [] }).kind).toBe('noHeight');
    expect(growthState({ ...base, heights: [{ ageMonths: 116 }] }).kind).toBe('oneHeight');
    expect(growthState(base)).toEqual({
      kind: 'history', noWeight: false, adult: false, remeasure: none, velocityTooClose: false,
      heightAt18Missing: false, bmiMissing: false, bmiAt18Missing: false,
    });
  });

  it('no weight', () => {
    expect(growthState({ ...base, hasWeight: false }).noWeight).toBe(true);
  });

  it('adult: 18 or older today', () => {
    expect(growthState({ ...base, ageMonthsToday: 215 }).adult).toBe(false);
    expect(growthState({ ...base, ageMonthsToday: 216 }).adult).toBe(true);
  });

  it('due: G1\'s result passes through; null for guests', () => {
    const due = { due: true, dueOn: '2026-12-04' };
    expect(growthState({ ...base, remeasure: due }).remeasure).toEqual(due);
    expect(growthState({ ...base, remeasure: null }).remeasure).toBeNull();
  });

  it('too close to 18: the latest height at 17 y 6 m or later', () => {
    expect(growthState({ ...base, heights: [{ ageMonths: 209 }], ageMonthsToday: 212 }).velocityTooClose).toBe(false);
    expect(growthState({ ...base, heights: [{ ageMonths: 211 }], ageMonthsToday: 212 }).velocityTooClose).toBe(true);
    expect(growthState({ ...base, heights: [], ageMonthsToday: 211 }).velocityTooClose).toBe(true);
  });

  it('missing metrics', () => {
    const s = growthState({ ...base, metrics: { bmi: null, bmiAt18: Number.NaN, heightAt18: null } });
    expect([s.bmiMissing, s.bmiAt18Missing, s.heightAt18Missing]).toEqual([true, true, true]);
  });
});

describe('buildGrowthData', () => {
  it('Ava, from the design: three heights, weight, metrics, velocity, since and due', () => {
    const data = buildGrowthData({ athleteId: 'ava-id', athlete: AVA, latest: AVA_LATEST, metrics: AVA_METRICS, history: AVA_HISTORY, remeasureAfterDays: 90, today: TODAY })!;
    expect(data.athleteId).toBe('ava-id');
    expect(data.subject).toEqual({ name: 'Ava', gender: 'Female', birthYear: 2017, birthMonth: 1 });
    expect(data.today).toBe('2026-12-05');
    expect(data.ageMonthsToday).toBe(119);
    expect(data.heights.map((h) => h.cm)).toEqual([131.9, 133.8, 135.2]);
    expect(data.latestWeight).toEqual({ kg: 30.5, date: '2026-09-05' });
    expect(data.metrics).toEqual({ bmi: 16.7, bmiAt18: 20.6, heightAt18: 163 });
    expect(data.velocity).toBe(3.3);
    expect(data.since).toEqual({ fromDate: '2026-02-07', cm: 3.3, months: 7, count: 3 });
    expect(data.remeasure).toEqual({ due: true, dueOn: '2026-12-04' });
    expect(data.state.kind).toBe('history');
    expect(data.basedOn).toBe('2026-09-05');
    expect(data.sample).toBeUndefined();
  });

  it('Mia: one height, not due, no since', () => {
    const data = buildGrowthData({ athleteId: 'mia-id', athlete: MIA, latest: MIA_LATEST, metrics: MIA_METRICS, history: MIA_HISTORY, remeasureAfterDays: 90, today: TODAY })!;
    expect(data.state.kind).toBe('oneHeight');
    expect(data.heights).toHaveLength(1);
    expect(String(data.heights[0].cm)).toBe('148');
    expect(data.since).toBeNull();
    expect(data.remeasure).toEqual({ due: false, dueOn: '2026-12-11' });
    expect(data.velocity).toBe(2.5); // (165.4 − 148) / (18 − 133 / 12)
  });

  it('a guest: no history, the latest height is the one point (undated → today), no remeasure', () => {
    const latest = { height: { measure: 'height', value: '135', notation: null, measuredOn: null, source: 'Home' as const } };
    const data = buildGrowthData({ athleteId: 'guest', athlete: AVA, latest, metrics: { height_at_18: 163, bmi: null, bmi_at_18: null }, history: [], remeasureAfterDays: null, today: TODAY })!;
    expect(data.heights.map((h) => [h.date, h.cm])).toEqual([['2026-12-05', 135]]);
    expect(data.remeasure).toBeNull();
    expect(data.state.noWeight).toBe(true);
    expect(data.state.bmiMissing).toBe(true);
  });

  it('no heights at all; a Not sure latest height is not a point', () => {
    const latest = { height: { measure: 'height', value: null, notation: 'NotSure' as const, measuredOn: '2026-12-01', source: 'Home' as const } };
    const data = buildGrowthData({ athleteId: 'x', athlete: AVA, latest, metrics: null, history: [row('height', '2026-12-01', null, { notation: 'NotSure' })], remeasureAfterDays: 90, today: TODAY })!;
    expect(data.heights).toEqual([]);
    expect(data.state.kind).toBe('noHeight');
    expect(data.velocity).toBeNull();
    expect(data.remeasure).toEqual({ due: false, dueOn: null });
    expect(data.basedOn).toBeNull();
  });

  it('null without birth fields (the shared link)', () => {
    expect(buildGrowthData({ athleteId: 'x', athlete: { ...AVA, birthYear: undefined, birthMonth: undefined }, latest: {}, metrics: null, history: [], remeasureAfterDays: null, today: TODAY })).toBeNull();
    expect(buildGrowthData({ athleteId: null, athlete: null, latest: {}, metrics: null, history: [], remeasureAfterDays: null, today: TODAY })).toBeNull();
  });

  it('same-day stamps: the newest replaces the day\'s height', () => {
    const history = [...AVA_HISTORY, row('height', '2026-12-05', '136.0', { createdAt: '2026-12-05T08:00:00Z' }), row('height', '2026-12-05', '136.4', { createdAt: '2026-12-05T09:00:00Z' })];
    const data = buildGrowthData({ athleteId: 'ava-id', athlete: AVA, latest: AVA_LATEST, metrics: AVA_METRICS, history, remeasureAfterDays: 90, today: TODAY })!;
    expect(data.heights.map((h) => h.cm)).toEqual([131.9, 133.8, 135.2, 136.4]);
    expect(data.remeasure).toEqual({ due: false, dueOn: '2027-03-05' });
    expect(data.basedOn).toBe('2026-12-05');
  });

  it('an adult: no velocity, flagged adult', () => {
    const adult = { ...AVA, birthYear: 2008, birthMonth: 6 };
    const data = buildGrowthData({ athleteId: 'x', athlete: adult, latest: {}, metrics: { height_at_18: 175, bmi: 21, bmi_at_18: null }, history: [row('height', '2026-11-01', '174')], remeasureAfterDays: 90, today: TODAY })!;
    expect(data.state.adult).toBe(true);
    expect(data.velocity).toBeNull();
    expect(data.state.velocityTooClose).toBe(true);
  });
});
