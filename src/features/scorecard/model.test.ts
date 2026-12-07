import { describe, expect, it } from 'vitest';

import type { Measure } from '../../api/core';
import i18nForTests from '../../test/i18nForTests';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';

import {
  AVA, AVA_LATEST, coachValues, DESIGN_MEASURES, LEO, LEO_LATEST, MIA, MIA_LATEST, NOAH, NOAH_LATEST, results, row, SEP_12, TODAY,
} from './__fixtures__/designStates';
import { combineDayPhase } from './combineDayPhase';
import { boxValueText, eventCountText } from './copy';
import { EVENT_LETTERS, eventName, eventOf, groupByEvent, MEASURE } from './events';
import { buildScorecard, scoreboardTiles, type ScorecardInput, type ScorecardModel } from './model';
import type { Translate } from './translate';

const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;

const build = (over: Partial<ScorecardInput> = {}) =>
  buildScorecard({ measures: DESIGN_MEASURES, latest: MIA_LATEST, athlete: MIA, results: results(), today: TODAY, ...over });

const patches = (m: ScorecardModel) => Object.fromEntries(m.events.map((e) => [e.letter, e.patch]));
const counts = (m: ScorecardModel, name: string | null) => Object.fromEntries(m.events.map((e) => [e.letter, eventCountText(e.count, name, t)]));
const ev = (m: ScorecardModel, letter: string) => m.events.find((e) => e.letter === letter)!;
const tBoxes = (m: ScorecardModel) => ev(m, 'T').boxes;

describe('events: the box map', () => {
  it('puts the 13 measures in S M A R T, in box order, whatever order the server sends', () => {
    const groups = groupByEvent(DESIGN_MEASURES);
    expect(Object.fromEntries(EVENT_LETTERS.map((l) => [l, groups[l].map((m) => m.name)]))).toEqual({
      S: [MEASURE.age, MEASURE.gender],
      M: [MEASURE.height, MEASURE.weight, MEASURE.wingSpan],
      A: [MEASURE.bodyType, MEASURE.faceType, MEASURE.bloodType],
      R: [MEASURE.restingPulse, MEASURE.longJump],
      T: [MEASURE.shuttleRun, MEASURE.throw, MEASURE.kick],
    });
  });

  it('T takes every measure with atFacility; an unmapped home measure lands in R after its own two', () => {
    const extra: Pick<Measure, 'name' | 'atFacility'>[] = [
      { name: 'vertical_jump', atFacility: false },
      { name: 'sprint_20m', atFacility: true },
      { name: MEASURE.height, atFacility: true },
    ];
    expect(extra.map(eventOf)).toEqual(['R', 'T', 'T']);
    const groups = groupByEvent([...DESIGN_MEASURES, ...extra.map((m) => ({ ...DESIGN_MEASURES[4], ...m }))]);
    expect(groups.R.map((m) => m.name)).toEqual([MEASURE.restingPulse, MEASURE.longJump, 'vertical_jump']);
    expect(groups.T.map((m) => m.name)).toEqual([MEASURE.shuttleRun, MEASURE.throw, MEASURE.kick, 'sprint_20m', MEASURE.height]);
  });

  it('names the events', () => {
    expect(EVENT_LETTERS.map((l) => eventName(l, t))).toEqual(['Sign-in', 'Measure', 'About me', 'Ready, set', 'Timed events']);
  });
});

describe('the design sample states', () => {
  it('Mia: S M A R earned, T not earned yet (no G5); counts; T phase none', () => {
    const m = build();
    expect(patches(m)).toEqual({ S: 'earned', M: 'earned', A: 'earned', R: 'earned', T: 'notStarted' });
    expect(counts(m, 'Mia')).toEqual({
      S: 'From Mia’s profile', M: '3 of 3', A: '3 of 3 · 2 not sure', R: '2 of 2', T: 'At a facility',
    });
    expect(m.combineDay).toEqual({ phase: 'none', date: null });
    expect(tBoxes(m).map((b) => b.state)).toEqual(['atFacility', 'atFacility', 'atFacility']);
    expect(m.sharpness).toBe(61);
  });

  it('Leo: A count "3 of 3 · 1 not sure"', () => {
    const m = build({ latest: LEO_LATEST, athlete: LEO });
    expect(eventCountText(ev(m, 'A').count, 'Leo', t)).toBe('3 of 3 · 1 not sure');
    expect(eventCountText(ev(m, 'R').count, 'Leo', t)).toBe('2 of 2 · 1 not sure');
  });

  it('Ava: S M earned, A R not earned yet; 5 home boxes left, 1 not sure', () => {
    const m = build({ latest: AVA_LATEST, athlete: AVA });
    expect(patches(m)).toEqual({ S: 'earned', M: 'earned', A: 'notStarted', R: 'notStarted', T: 'notStarted' });
    expect(m.homeBoxesLeft).toBe(5);
    expect(m.notSureCount).toBe(1);
    expect(counts(m, 'Ava')).toMatchObject({ M: '3 of 3 · 1 not sure', A: '0 of 3', R: '0 of 2' });
  });

  it('filled boxes (for Standings’ "Built from {n} boxes"): profile, stamped and coach values; notations never count', () => {
    expect(build({ latest: AVA_LATEST, athlete: AVA }).filledCount).toBe(4);
    expect(build().filledCount).toBe(8);
    expect(build({ latest: LEO_LATEST, athlete: LEO }).filledCount).toBe(8);
    const coached = build({ latest: { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '10.2' }, TODAY) } });
    expect(coached.filledCount).toBe(9);
  });

  it('open timed-event boxes: every T box until a coach value fills it', () => {
    expect(build().facilityOpenCount).toBe(3);
    expect(build({ latest: { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '10.2' }, TODAY) } }).facilityOpenCount).toBe(2);
    const all = coachValues({ [MEASURE.shuttleRun]: '10.2', [MEASURE.throw]: '14', [MEASURE.kick]: '16' }, TODAY);
    expect(build({ latest: { ...MIA_LATEST, ...all } }).facilityOpenCount).toBe(0);
  });

  it('in progress when some boxes are done; "didn’t test" counted apart', () => {
    const latest = { ...AVA_LATEST, [MEASURE.bodyType]: { measure: MEASURE.bodyType, value: null, notation: 'DidntTest' as const, measuredOn: SEP_12, source: 'Home' as const } };
    const m = build({ latest, athlete: AVA });
    expect(ev(m, 'A').patch).toBe('inProgress');
    expect(eventCountText(ev(m, 'A').count, 'Ava', t)).toBe('1 of 3 · 1 didn’t test');
    expect(m.homeBoxesLeft).toBe(4);
    const both = { ...latest, [MEASURE.faceType]: { ...latest[MEASURE.bodyType], measure: MEASURE.faceType, notation: 'NotSure' as const } };
    expect(eventCountText(ev(build({ latest: both }), 'A').count, 'Ava', t)).toBe('2 of 3 · 1 not sure · 1 didn’t test');
  });

  it('box states and values as the design draws them', () => {
    const m = build();
    const box = (name: string) => m.boxesByMeasure[name];
    expect(m.boxes.map((b) => b.state)).toEqual([
      'profile', 'profile', 'filled', 'filled', 'filled', 'filled', 'notSure', 'notSure', 'filled', 'filled', 'atFacility', 'atFacility', 'atFacility',
    ]);
    expect(boxValueText(box(MEASURE.age), t)).toBe('11 yrs');
    expect(boxValueText(box(MEASURE.gender), t)).toBe('Girl');
    expect(boxValueText(box(MEASURE.height), t)).toBe('148 cm');
    expect(boxValueText(box(MEASURE.restingPulse), t)).toBe('78 bpm');
    expect(boxValueText(box(MEASURE.bodyType), t)).toBe('Medium build');
    expect(boxValueText(box(MEASURE.faceType), t)).toBeNull();
    expect(box(MEASURE.height)).toMatchObject({ points: 10, measuredOn: SEP_12, source: 'Home', stampable: true, readOnly: false, pending: false, active: false });
    expect(box(MEASURE.age)).toMatchObject({ stampable: false, notUsedForRanking: false });
    expect(box(MEASURE.shuttleRun)).toMatchObject({ atFacility: true, stampable: false, combineDay: null });

    const ava = build({ latest: AVA_LATEST, athlete: AVA });
    expect(boxValueText(ava.boxesByMeasure[MEASURE.height], t)).toBe('135.2 cm');
    expect(boxValueText(ava.boxesByMeasure[MEASURE.age], t)).toBe('9 yrs');
    const leo = build({ latest: LEO_LATEST, athlete: LEO });
    expect(boxValueText(leo.boxesByMeasure[MEASURE.age], t)).toBe('14 yrs'); // the formulas get 14.5; pages show whole years
    expect(boxValueText(leo.boxesByMeasure[MEASURE.gender], t)).toBe('Boy');
  });

  it('an option worded in the static namespace shows that wording', () => {
    const tt: Translate = (key, options) => (key === 'measures.somatotype.options.Mesomorph' ? 'Medium build' : t(key, options));
    expect(boxValueText(build().boxesByMeasure[MEASURE.bodyType], tt)).toBe('Medium build');
  });

  it('a guest card without a name reads "From the profile"', () => {
    expect(eventCountText(ev(build(), 'S').count, null, t)).toBe('From the profile');
  });
});

describe('Event S: the profile', () => {
  it('age and gender with source Profile count as filled (S earned)', () => {
    const m = build({ latest: NOAH_LATEST, athlete: NOAH });
    expect(ev(m, 'S').patch).toBe('earned');
    expect(ev(m, 'S').boxes.map((b) => b.state)).toEqual(['profile', 'profile']);
    expect(ev(m, 'M').patch).toBe('notStarted');
  });

  it('ageOutOfRange keeps the age box in the profile look and marks it "not used for ranking"', () => {
    const m = build({ latest: NOAH_LATEST, athlete: NOAH, results: results({ profileWarnings: ['ageOutOfRange'] }) });
    const age = m.boxesByMeasure[MEASURE.age];
    expect(age.state).toBe('profile');
    expect(age.notUsedForRanking).toBe(true);
    expect(boxValueText(age, t)).toBe('6 yrs'); // B2 still sends "6"
    expect(m.boxesByMeasure[MEASURE.gender].notUsedForRanking).toBe(false);
    expect(ev(m, 'S').patch).toBe('earned');
  });

  it('decides "not used for ranking" from the warnings, never from the value being there', () => {
    expect(build({ latest: NOAH_LATEST, athlete: NOAH, results: results() }).boxesByMeasure[MEASURE.age].notUsedForRanking).toBe(false);
    expect(build({ results: results({ profileWarnings: ['ageOutOfRange'] }) }).boxesByMeasure[MEASURE.age].notUsedForRanking).toBe(true);
  });

  it('before the results arrive, tells it from the birth date and today', () => {
    expect(build({ latest: NOAH_LATEST, athlete: NOAH, results: null }).boxesByMeasure[MEASURE.age].notUsedForRanking).toBe(true);
    expect(build({ results: null }).boxesByMeasure[MEASURE.age].notUsedForRanking).toBe(false);
    expect(build({ latest: NOAH_LATEST, athlete: NOAH, results: null, today: undefined }).boxesByMeasure[MEASURE.age].notUsedForRanking).toBe(false);
  });

  it('a profile box without a value stays empty and is never stampable', () => {
    const rest = { ...MIA_LATEST };
    delete rest[MEASURE.age];
    const m = build({ latest: rest });
    expect(m.boxesByMeasure[MEASURE.age]).toMatchObject({ state: 'empty', stampable: false });
    expect(ev(m, 'S').patch).toBe('inProgress');
    expect(m.homeBoxesLeft).toBe(0);
  });
});

describe('Combine Day phase (event T)', () => {
  const status = (s: Partial<CombineDayStatus>): CombineDayStatus => ({ ...NO_COMBINE_DAY, ...s });
  const shuttleAria = (m: ScorecardModel) => tBoxes(m).map((b) => [b.state, b.combineDay]);

  it('requested (5 Dec) → phase requested, T patch requested, T boxes requested with 5 Dec', () => {
    const m = build({ combineDayStatus: status({ state: 'requested', requestedOn: TODAY }) });
    expect(m.combineDay).toEqual({ phase: 'requested', date: TODAY });
    expect(ev(m, 'T').patch).toBe('requested');
    expect(shuttleAria(m)).toEqual(Array(3).fill(['requested', { phase: 'requested', date: TODAY }]));
    expect(eventCountText(ev(m, 'T').count, 'Mia', t)).toBe('Requested');
    expect(ev(m, 'T').count).toEqual({ kind: 'timed', phase: 'requested', date: TODAY, coach: 0, total: 3 });
  });

  it('the same with askedToMove', () => {
    const m = build({ combineDayStatus: status({ state: 'requested', requestedOn: TODAY, askedToMove: true }) });
    expect(m.combineDay).toEqual({ phase: 'requested', date: TODAY });
    expect(ev(m, 'T').patch).toBe('requested');
    expect(tBoxes(m).every((b) => b.state === 'requested')).toBe(true);
  });

  it('a missing requestedOn gives no date', () => {
    expect(build({ combineDayStatus: status({ state: 'requested' }) }).combineDay).toEqual({ phase: 'requested', date: null });
  });

  it('confirmed (13 Mar) → booked, boxes with 13 Mar', () => {
    const m = build({ combineDayStatus: status({ state: 'confirmed', requestedOn: TODAY, scheduledOn: '2027-03-13' }) });
    expect(m.combineDay).toEqual({ phase: 'booked', date: '2027-03-13' });
    expect(ev(m, 'T').patch).toBe('requested');
    expect(shuttleAria(m)).toEqual(Array(3).fill(['requested', { phase: 'booked', date: '2027-03-13' }]));
    expect(eventCountText(ev(m, 'T').count, 'Mia', t)).toBe('Booked');
  });

  it('confirmed with resultsPending → resultsPending, boxes with 13 Mar, T patch still requested', () => {
    const m = build({ combineDayStatus: status({ state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true }) });
    expect(m.combineDay).toEqual({ phase: 'resultsPending', date: '2027-03-13' });
    expect(ev(m, 'T').patch).toBe('requested');
    expect(shuttleAria(m)).toEqual(Array(3).fill(['requested', { phase: 'resultsPending', date: '2027-03-13' }]));
    expect(eventCountText(ev(m, 'T').count, 'Mia', t)).toBe('Results on their way');
  });

  it('results with three coach values → coach boxes, T earned, phase results dated by the newest coach value', () => {
    const latest = {
      ...MIA_LATEST,
      ...coachValues({ [MEASURE.shuttleRun]: '11.8', [MEASURE.throw]: '14.2' }, '2027-03-13'),
      ...coachValues({ [MEASURE.kick]: '17.5' }, '2027-03-14'),
    };
    const m = build({ latest, combineDayStatus: status({ state: 'results', scheduledOn: '2027-03-13' }) });
    expect(m.combineDay).toEqual({ phase: 'results', date: '2027-03-14' });
    expect(tBoxes(m).map((b) => b.state)).toEqual(['coach', 'coach', 'coach']);
    expect(boxValueText(m.boxesByMeasure[MEASURE.shuttleRun], t)).toBe('11.8 sec');
    expect(ev(m, 'T').patch).toBe('earned');
    expect(eventCountText(ev(m, 'T').count, 'Mia', t)).toBe('3 of 3 · by a coach');
    expect(m.anyCoachValue).toBe(true);
  });

  it('results with some coach values: the rest read "At a facility", T in progress', () => {
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '11.8' }, '2027-03-13') };
    const m = build({ latest, combineDayStatus: status({ state: 'results' }) });
    expect(tBoxes(m).map((b) => b.state)).toEqual(['coach', 'atFacility', 'atFacility']);
    expect(ev(m, 'T').patch).toBe('inProgress');
    expect(eventCountText(ev(m, 'T').count, 'Mia', t)).toBe('1 of 3 · by a coach');
  });

  it('state none with a coach value → phase results', () => {
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.throw]: '14.2' }, '2027-03-13') };
    expect(combineDayPhase(NO_COMBINE_DAY, latest)).toEqual({ phase: 'results', date: '2027-03-13' });
    expect(build({ latest }).combineDay.phase).toBe('results');
  });

  it('none → none; no status passed → NO_COMBINE_DAY', () => {
    expect(build({ combineDayStatus: status({ state: 'none' }) }).combineDay).toEqual({ phase: 'none', date: null });
    expect(build({ combineDayStatus: undefined }).combineDay).toEqual({ phase: 'none', date: null });
    expect(build({ combineDayStatus: null }).combineDay).toEqual({ phase: 'none', date: null });
    expect(combineDayPhase(undefined, MIA_LATEST)).toEqual({ phase: 'none', date: null });
    expect(NO_COMBINE_DAY).toEqual({ state: 'none', askedToMove: false, resultsPending: false });
  });

  it('a coach value while requested keeps that box coach and the others requested', () => {
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.throw]: '14.2' }, '2027-03-13') };
    const m = build({ latest, combineDayStatus: status({ state: 'requested', requestedOn: TODAY }) });
    expect(m.combineDay).toEqual({ phase: 'requested', date: TODAY });
    expect(tBoxes(m).map((b) => b.state)).toEqual(['requested', 'coach', 'requested']);
    expect(m.boxesByMeasure[MEASURE.throw].combineDay).toBeNull();
    expect(ev(m, 'T').patch).toBe('requested');
    expect(ev(m, 'T').count).toMatchObject({ phase: 'requested', coach: 1, total: 3 });
  });

  it('every T box with a coach value while still confirmed: T earned', () => {
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '11.8', [MEASURE.throw]: '14.2', [MEASURE.kick]: '17.5' }, '2027-03-13') };
    const m = build({ latest, combineDayStatus: status({ state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true }) });
    expect(ev(m, 'T').patch).toBe('earned');
  });
});

describe('points', () => {
  it('homeMax and facilityPoints from the given points', () => {
    const m = build();
    expect(m.homeMax).toBe(65);
    expect(m.facilityPoints).toBe(35);
    expect(m.boxesByMeasure[MEASURE.shuttleRun].points).toBe(13);
  });

  it('reads points from the server: other numbers give other totals; missing points count 0', () => {
    const equal = DESIGN_MEASURES.map((m, i) => ({ ...m, points: i < 9 ? 8 : 7 }));
    const m = build({ measures: equal });
    expect(m.boxes.reduce((s, b) => s + b.points, 0)).toBe(100);
    expect(m.homeMax).toBe(equal.filter((x) => !x.atFacility).reduce((s, x) => s + (x.points ?? 0), 0));
    expect(m.facilityPoints).toBe(100 - m.homeMax);
    const none = build({ measures: DESIGN_MEASURES.map((x) => ({ ...x, points: null })) });
    expect(none.homeMax).toBe(0);
    expect(none.facilityPoints).toBe(100);
    expect(none.topMovers).toEqual([]);
  });

  it('topMovers with the design’s points (age, height and long jump 10 each) → Height, Long jump, Wing span', () => {
    expect(build().topMovers).toEqual([MEASURE.height, MEASURE.longJump, MEASURE.wingSpan]);
  });

  it('topMovers: ties broken by event and box order, facility and read-only boxes left out', () => {
    const flat = DESIGN_MEASURES.map((m) => ({ ...m, points: m.atFacility ? 20 : 5 }));
    expect(build({ measures: flat }).topMovers).toEqual([MEASURE.height, MEASURE.weight, MEASURE.wingSpan]);
    const readOnlyHeight = DESIGN_MEASURES.map((m) => (m.name === MEASURE.height ? { ...m, availability: 'UserReadonly' as const } : m));
    expect(build({ measures: readOnlyHeight }).topMovers).toEqual([MEASURE.longJump, MEASURE.wingSpan, MEASURE.weight]);
  });
});

describe('read-only, queued and active boxes', () => {
  it('a UserReadonly measure keeps its value, is not stampable and does not count as a box left', () => {
    const measures = DESIGN_MEASURES.map((m) => (m.name === MEASURE.longJump ? { ...m, availability: 'UserReadonly' as const } : m));
    const m = build({ measures, latest: AVA_LATEST, athlete: AVA });
    expect(m.boxesByMeasure[MEASURE.longJump]).toMatchObject({ state: 'empty', readOnly: true, stampable: false });
    expect(m.boxesByMeasure[MEASURE.height].readOnly).toBe(false);
    expect(m.homeBoxesLeft).toBe(4);
  });

  it('a queued stamp shows its value with pending; a newer saved value wins', () => {
    const m = build({
      latest: AVA_LATEST, athlete: AVA,
      pending: [
        { measure: MEASURE.restingPulse, value: '80', measuredOn: '2026-12-04' },
        { measure: MEASURE.restingPulse, value: '82', measuredOn: TODAY },
        { measure: MEASURE.faceType, notation: 'NotSure', measuredOn: TODAY },
        { measure: MEASURE.height, value: '130', measuredOn: '2026-09-01' },
        { measure: MEASURE.age, value: '20', measuredOn: TODAY },
      ],
    });
    expect(m.boxesByMeasure[MEASURE.restingPulse]).toMatchObject({ state: 'filled', value: '82', pending: true, measuredOn: TODAY });
    expect(boxValueText(m.boxesByMeasure[MEASURE.restingPulse], t)).toBe('82 bpm');
    expect(m.boxesByMeasure[MEASURE.faceType]).toMatchObject({ state: 'notSure', pending: true });
    expect(m.boxesByMeasure[MEASURE.height]).toMatchObject({ value: '135.2', pending: false });
    expect(m.boxesByMeasure[MEASURE.age]).toMatchObject({ state: 'profile', value: '9.5', pending: false });
    expect(m.homeBoxesLeft).toBe(3);
    expect(m.notSureCount).toBe(2);
    expect(ev(m, 'A').patch).toBe('inProgress');
  });

  it('marks the box whose slip is open', () => {
    const m = build({ active: MEASURE.height });
    expect(m.boxes.filter((b) => b.active).map((b) => b.measure)).toEqual([MEASURE.height]);
  });

  it('with no measures loaded there are five empty events', () => {
    const m = build({ measures: [] });
    expect(m.events.map((e) => [e.letter, e.boxes.length, e.patch])).toEqual(EVENT_LETTERS.map((l) => [l, 0, 'notStarted']));
    expect(m.homeMax).toBe(0);
  });
});

describe('the top 5 (B4 topSports)', () => {
  const ranked = [
    row('volleyball', 1, 1.71), row('tennis', 2, 1.84), row('basketball', 3, 1.9), row('team_handball', 4, 2.02),
    row('swimming', 5, 2.1), row('rowing', 5, 2.1), row('golf', 7, 2.5), row('archery', null, null),
  ];

  it('a tie at No. 5 gives six rows, in rank order', () => {
    const m = build({ results: results({ rows: [...ranked].reverse() }) });
    expect(m.board.tiles).toHaveLength(6);
    expect(m.board.tiles.map((x) => x.rank)).toEqual([1, 2, 3, 4, 5, 5]);
    expect(m.board.tiles.slice(0, 4).map((x) => x.key)).toEqual(['volleyball', 'tennis', 'basketball', 'team_handball']);
    expect(new Set(m.board.tiles.slice(4).map((x) => x.key))).toEqual(new Set(['swimming', 'rowing']));
    expect(m.board.total).toBe(33);
  });

  it('tiles carry the slug, score and tier; the total comes from the catalogue', () => {
    const m = build({ results: results({ rows: ranked, total: 34 }) });
    expect(m.board.tiles[3]).toMatchObject({ key: 'team_handball', slug: 'team-handball', score: 2.02, tier: 'top4' });
    expect(m.board.total).toBe(34);
  });

  it('fewer ranked rows → fewer tiles', () => {
    expect(build({ results: results({ rows: ranked.slice(0, 3) }) }).board.tiles).toHaveLength(3);
    expect(build({ results: results({ rows: [] }) }).board.tiles).toEqual([]);
    expect(build({ results: null }).board).toEqual({ tiles: [], total: null });
  });

  it('no tiles while all results are equal (ranks null, architect decision 15)', () => {
    const equal = ['volleyball', 'tennis', 'golf'].map((k) => row(k, null, 0));
    expect(build({ results: results({ rows: equal }) }).board.tiles).toEqual([]);
  });

  it('"Plays" from the plays keys: volleyball_setter marks Volleyball', () => {
    const tiles = scoreboardTiles(ranked, LEO.plays);
    expect(tiles.filter((x) => x.plays).map((x) => x.key)).toEqual(['volleyball']);
    expect(build({ athlete: AVA, latest: AVA_LATEST, results: results({ rows: ranked }) }).board.tiles.filter((x) => x.plays).map((x) => x.key)).toEqual(['swimming']);
    expect(scoreboardTiles(ranked, []).some((x) => x.plays)).toBe(false);
    expect(scoreboardTiles(ranked, undefined, 3)).toHaveLength(3);
  });
});

describe('private boxes (G6-C6, the shared link)', () => {
  const hidden: typeof LEO_LATEST = { ...LEO_LATEST, [MEASURE.weight]: { measure: MEASURE.weight, value: null, notation: null, measuredOn: null, source: 'Home' as const, hidden: true } };
  const leo = (latest = hidden) => buildScorecard({ measures: DESIGN_MEASURES, latest, athlete: LEO, results: results(), today: TODAY });

  it('a hidden value is a "private" box with no value, counted as filled', () => {
    const open = leo(LEO_LATEST);
    const m = leo();
    const weight = m.events.flatMap((e) => e.boxes).find((b) => b.measure === MEASURE.weight)!;
    expect(weight.state).toBe('private');
    expect(weight.value).toBeNull();
    expect(m.filledCount).toBe(open.filledCount);
  });

  it('any other box keeps its state', () => {
    const states = leo().events.flatMap((e) => e.boxes).filter((b) => b.state === 'private');
    expect(states).toHaveLength(1);
  });
});
