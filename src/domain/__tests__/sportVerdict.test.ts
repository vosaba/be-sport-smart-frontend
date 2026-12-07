import { describe, expect, it } from 'vitest';

import en from '../../../public/locales/en/translate.json';
import i18nForTests from '../../test/i18nForTests';
import type { LatestValue } from '../athlete';
import {
  isCombineDayPending, knownHomeMeasures, listText, missingRequired, openLeanMeasures, sportVerdict, type SportVerdictInput,
  VERDICT_TEXT,
} from '../sportVerdict';
import type { Translate } from '../translate';

import { AVA_ST, DESIGN_ORDER, label, latestOf, LEO_ST, MIA_ST, USES } from './fixtures/sportVerdictFixtures';

// G2-C4: the sport detail's verdict copy table, on the design's made-up levels (d_g2.py USES) and values (d_card.py
// MIA_ST, LEO_ST, AVA_ST, age and gender from the profile). The design cases reproduce p06 A word for word.

const input = (over: Partial<SportVerdictInput>): SportVerdictInput => ({
  name: 'Mia', gender: 'Female', sport: 'Volleyball', played: true, score: 1.71, rank: 1, tier: 'top1',
  uses: USES.volleyball, profilesReady: true, requires: [], measures: DESIGN_ORDER, latest: MIA_ST, profileWarnings: [], label,
  ...over,
});

const coach = (values: Record<string, string>): Record<string, LatestValue> => Object.fromEntries(Object.entries(values).map(([measure, value]) => [
  measure, { measure, value, notation: null, measuredOn: '2026-11-20', source: 'Coach' as const },
]));
const ALL_TIMED = coach({ shuttle_run: '11.8', throw: '14.2', kick: '12.5' });

const leoVolleyball = (over: Partial<SportVerdictInput> = {}) => input({
  name: 'Leo', gender: 'Male', latest: LEO_ST, score: 2.1, rank: 2, tier: 'top2', ...over,
});
const avaSwimming = (over: Partial<SportVerdictInput> = {}) => input({
  name: 'Ava', sport: 'Swimming', uses: USES.swimming, latest: AVA_ST, score: 10.84, rank: 19, tier: 'top6', ...over,
});

describe('the design cases (p06 A), word for word', () => {
  it('Leo · Volleyball, No. 2, plays it, Combine Day pending', () => {
    const v = sportVerdict(leoVolleyball());
    expect(v).toMatchObject({ case: 'strong', played: true, combineDayPending: true });
    expect(v.title).toBe('Leo plays this');
    expect(v.text).toBe('A strong fit from home measures; Combine Day would confirm.');
  });

  it('Mia · Volleyball, No. 1, plays it (p05 A panel)', () => {
    const v = sportVerdict(input({}));
    expect(v.case).toBe('top');
    expect(v.title).toBe('Mia plays this');
    expect(v.text).toBe('The closest match on her card so far. The timed events at Combine Day will confirm it.');
  });

  it('Ava · Swimming, No. 19: kind when it ranks low', () => {
    const v = sportVerdict(avaSwimming());
    expect(v.case).toBe('lower');
    expect(v.title).toBe('Ava plays this. Keep playing.');
    expect(v.text).toBe('On today’s card swimming sits lower, and that is fine. The card only knows her height and weight so far; '
      + 'wing span and resting pulse, which swimming leans on, are still open. A ranking is one hint among many, and liking a sport is the best one.');
    expect(v.openLean).toEqual(['wing_span', 'resting_hr']);
  });

  it('Mia · Rowing, No. 2: a sport nobody plays', () => {
    const v = sportVerdict(input({ sport: 'Rowing', played: false, score: 2.48, rank: 2, tier: 'top2', uses: null }));
    expect(v).toMatchObject({ case: 'notPlayedStrong', played: false });
    expect(v.title).toBe('Not one of Mia’s sports yet');
    expect(v.text).toBe('A close match on paper. If she tries it, add it to her profile and it is marked here.');
  });
});

describe('the copy table, one case per row', () => {
  it('played, rank 1, without Combine Day pending (every timed event has a coach value)', () => {
    const v = sportVerdict(input({ latest: { ...MIA_ST, ...ALL_TIMED } }));
    expect(v.combineDayPending).toBe(false);
    expect(v.text).toBe('The closest match on her card so far.');
  });

  it('played, rank 1 tied with another sport, is still rank 1', () => {
    expect(sportVerdict(input({ rank: 1, tier: 'top1', score: 1.71 })).case).toBe('top');
  });

  it('played, strong tier, without Combine Day pending, boy and girl', () => {
    expect(sportVerdict(leoVolleyball({ latest: { ...LEO_ST, ...ALL_TIMED } })).text).toBe('A strong fit on his card.');
    expect(sportVerdict(input({ rank: 3, tier: 'top3', latest: { ...MIA_ST, ...ALL_TIMED } })).text).toBe('A strong fit on her card.');
  });

  it('played, strong tier covers top1 to top3; top4 is lower', () => {
    expect(sportVerdict(input({ rank: 6, tier: 'top3' })).case).toBe('strong');
    expect(sportVerdict(input({ rank: 9, tier: 'top4' })).case).toBe('lower');
  });

  it('played, lower tier, one open lean measure, more than three known: "… is still open on his card."', () => {
    // Leo knows height, weight, wing span, body type, face type and long jump; resting pulse is Not sure.
    const v = sportVerdict(leoVolleyball({ sport: 'Swimming', uses: USES.swimming, rank: 14, tier: 'top5' }));
    expect(v.title).toBe('Leo plays this. Keep playing.');
    expect(v.text).toBe('On today’s card swimming sits lower, and that is fine. Resting pulse, which swimming leans on, is still open on his card. '
      + 'A ranking is one hint among many, and liking a sport is the best one.');
  });

  it('played, lower tier, two open lean measures, more than three known', () => {
    const latest = { ...LEO_ST, wing_span: { ...LEO_ST.wing_span, value: null, notation: 'DidntTest' as const } };
    expect(sportVerdict(leoVolleyball({ sport: 'Swimming', uses: USES.swimming, rank: 14, tier: 'top5', latest })).text)
      .toContain(' Wing span and resting pulse, which swimming leans on, are still open on his card. ');
  });

  it('played, lower tier, one open lean measure, three or fewer known', () => {
    const latest = latestOf({ age: '9.5', gender: 'Female' }, { height: '135.2', weight: '30.5', wing: '128' });
    expect(sportVerdict(avaSwimming({ latest })).text).toBe('On today’s card swimming sits lower, and that is fine. The card only knows her '
      + 'height, weight and wing span so far; resting pulse, which swimming leans on, is still open. A ranking is one hint among many, and liking a sport is the best one.');
  });

  it('played, lower tier, nothing known yet: the open measures lead the sentence', () => {
    const latest = latestOf({ age: '9.5', gender: 'Female' }, {});
    expect(sportVerdict(avaSwimming({ latest })).text).toContain(' Wing span and resting pulse, which swimming leans on, are still open on her card. ');
  });

  it('played, lower tier, no open lean measure: only the two kind sentences', () => {
    const v = sportVerdict(input({ sport: 'Swimming', uses: USES.swimming, rank: 5, tier: 'top4' }));
    expect(v.openLean).toEqual([]);
    expect(v.text).toBe('On today’s card swimming sits lower, and that is fine. A ranking is one hint among many, and liking a sport is the best one.');
  });

  it('not played, strong and lower tier, boy and girl', () => {
    expect(sportVerdict(leoVolleyball({ played: false })).text).toBe('A close match on paper. If he tries it, add it to his profile and it is marked here.');
    const lower = sportVerdict(input({ played: false, rank: 20, tier: 'top6' }));
    expect(lower).toMatchObject({ case: 'notPlayedLower', title: 'Not one of Mia’s sports yet' });
    expect(lower.text).toBe('If she tries it, add it to her profile and it is marked here.');
    expect(sportVerdict(leoVolleyball({ played: false, rank: 20, tier: 'top7' })).text).toBe('If he tries it, add it to his profile and it is marked here.');
  });

  it('a name without a gender reads "they … try"', () => {
    expect(sportVerdict(input({ gender: null, played: false, rank: 20, tier: 'top6' })).text).toBe('If they try it, add it to their profile and it is marked here.');
  });

  it('a guest card without a name reads "your"', () => {
    expect(sportVerdict(input({ name: null, played: false, rank: 20, tier: 'top6' }))).toMatchObject({
      title: 'Not one of your sports yet', text: 'If you try it, add it to your profile and it is marked here.',
    });
    expect(sportVerdict(input({ name: null })).text).toBe('The closest match on your card so far. The timed events at Combine Day will confirm it.');
  });
});

describe('profile measures are never open', () => {
  it('a sport that uses age and gender a lot never lists them as open, and never as known', () => {
    const uses = [{ measure: 'age', level: 3 as const }, { measure: 'gender', level: 3 as const }, { measure: 'wing_span', level: 3 as const }];
    const v = sportVerdict(avaSwimming({ uses }));
    expect(v.openLean).toEqual(['wing_span']);
    expect(v.text).toContain('The card only knows her height and weight so far; wing span, which swimming leans on, is still open.');
  });

  it('age and gender without a value still never count as open (they come from the profile)', () => {
    const latest = { ...AVA_ST, age: { ...AVA_ST.age, value: null } };
    expect(openLeanMeasures({ uses: [{ measure: 'age', level: 3 }], profilesReady: true, requires: [], measures: DESIGN_ORDER, latest })).toEqual([]);
  });

  it('known home measures skip age and gender and keep measure order', () => {
    expect(knownHomeMeasures({ measures: DESIGN_ORDER, latest: MIA_ST })).toEqual(['height', 'weight', 'wing_span', 'somatotype', 'resting_hr', 'long_jump']);
  });

  it('open lean measures follow measure order, not the uses order', () => {
    const uses = [{ measure: 'resting_hr', level: 3 as const }, { measure: 'wing_span', level: 3 as const }];
    expect(openLeanMeasures({ uses, profilesReady: true, requires: [], measures: DESIGN_ORDER, latest: AVA_ST })).toEqual(['wing_span', 'resting_hr']);
  });
});

describe('no score', () => {
  const noScore = (over: Partial<SportVerdictInput>) => input({ score: null, rank: null, tier: 'unknown', ...over });

  it('names the required home measures without a value', () => {
    const latest = latestOf({ age: '11', gender: 'Female' }, { wing: 'NS' });
    const v = sportVerdict(noScore({ sport: 'Swimming', played: false, requires: ['wing_span', 'height', 'age'], latest }));
    expect(v.case).toBe('noScore');
    expect(v.title).toBe('Not ranked yet');
    expect(v.text).toBe('Mia’s card can’t place swimming yet. Fill height and wing span to see where it fits.');
  });

  it('played: "{name} plays this"; three measures as "a, b and c"', () => {
    const latest = latestOf({ age: '11', gender: 'Female' }, {});
    const v = sportVerdict(noScore({ requires: ['height', 'weight', 'long_jump'], latest }));
    expect(v.title).toBe('Mia plays this');
    expect(v.text).toBe('Mia’s card can’t place volleyball yet. Fill height, weight and long jump to see where it fits.');
  });

  it('only timed events missing: the Combine Day form', () => {
    const v = sportVerdict(noScore({ requires: ['height', 'shuttle_run', 'throw'] }));
    expect(v.text).toBe('Mia’s card can’t place volleyball until Combine Day measures shuttle run and throw speed.');
  });

  it('age past the formulas’ range (profileWarnings ageOutOfRange) and the sport requires age', () => {
    const v = sportVerdict(noScore({ name: 'Noah', gender: 'Male', requires: ['age', 'height'], profileWarnings: ['ageOutOfRange'] }));
    expect(v.text).toBe('Noah’s age is past what the formulas cover, so volleyball can’t be placed.');
  });

  it('nothing known to be missing (README decision 14: requires is empty today)', () => {
    expect(sportVerdict(noScore({ requires: [] })).text).toBe('Mia’s card can’t place volleyball yet. Fill a few more boxes to see where it fits.');
  });

  it('missingRequired splits home and timed events, in measure order; profile values count as filled', () => {
    expect(missingRequired({ requires: ['kick', 'weight', 'age', 'height'], measures: DESIGN_ORDER, latest: latestOf({ age: '11', gender: 'Female' }, {}) }))
      .toEqual({ home: ['height', 'weight'], facility: ['kick'] });
  });
});

describe('nothing ranked (README decision 15: a score, no rank)', () => {
  it('reads as not placed yet (proposed)', () => {
    const v = sportVerdict(input({ score: 0, rank: null, tier: 'unknown', played: false }));
    expect(v).toMatchObject({ case: 'notRanked', title: 'Not ranked yet' });
    expect(v.text).toBe('Every sport comes out the same on her card so far, so volleyball has no place yet. Fill a few more boxes to see where it fits.');
    expect(sportVerdict(input({ score: 0, rank: null, tier: 'unknown' })).title).toBe('Mia plays this');
  });
});

describe('profiles not ready (levels unknown)', () => {
  it('the lower-tier verdict drops the open-lean clause', () => {
    const v = sportVerdict(avaSwimming({ profilesReady: false, uses: null }));
    expect(v.openLean).toEqual([]);
    expect(v.text).toBe('On today’s card swimming sits lower, and that is fine. A ranking is one hint among many, and liking a sport is the best one.');
  });

  it('"Combine Day pending" uses the required timed events only', () => {
    expect(isCombineDayPending({ uses: USES.volleyball, profilesReady: false, requires: [], measures: DESIGN_ORDER, latest: MIA_ST })).toBe(false);
    expect(isCombineDayPending({ uses: null, profilesReady: false, requires: ['throw'], measures: DESIGN_ORDER, latest: MIA_ST })).toBe(true);
    expect(sportVerdict(input({ profilesReady: false, uses: null })).text).toBe('The closest match on her card so far.');
  });

  it('a sport the server couldn’t profile also falls back to its requirements', () => {
    expect(isCombineDayPending({ uses: null, profilesReady: true, requires: ['kick'], measures: DESIGN_ORDER, latest: MIA_ST })).toBe(true);
  });
});

describe('Combine Day pending', () => {
  it('a used timed event without a value; any level counts', () => {
    expect(isCombineDayPending({ uses: USES.swimming, profilesReady: true, requires: [], measures: DESIGN_ORDER, latest: MIA_ST })).toBe(true);
    const latest = { ...MIA_ST, ...coach({ shuttle_run: '11.8', kick: '12.5' }) };
    // Swimming uses kick and shuttle run, both measured; throw is not used.
    expect(isCombineDayPending({ uses: USES.swimming, profilesReady: true, requires: [], measures: DESIGN_ORDER, latest })).toBe(false);
  });
});

describe('words', () => {
  it('lists read "a", "a and b", "a, b and c"', () => {
    expect(listText([])).toBe('');
    expect(listText(['a'])).toBe('a');
    expect(listText(['a', 'b'])).toBe('a and b');
    expect(listText(['a', 'b', 'c'])).toBe('a, b and c');
  });

  it('the static English file has every verdict key, with the same words as the code', () => {
    expect((en as unknown as { sportDetail: { verdict: Record<string, string> } }).sportDetail.verdict).toEqual({ ...VERDICT_TEXT });
  });

  it('reads through the app’s translations', () => {
    const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;
    expect(sportVerdict(avaSwimming(), t).text).toBe(sportVerdict(avaSwimming()).text);
  });
});
