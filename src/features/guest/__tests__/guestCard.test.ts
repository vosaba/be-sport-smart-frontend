import { describe, expect, it } from 'vitest';

import ageCases from '../../../../tests/fixtures/age-cases.json';
import type { GuestCard } from '../../../stores/GuestCardStore';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import {
  ageRange, birthAllowed, guestAgeOutOfRange, guestAthleteView, guestFormulaAge, guestLatest, guestMeasureValues, guestSharpness,
} from '../guestCard';

const day = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, 12); };
const card = (over: Partial<GuestCard> = {}): GuestCard => ({
  version: 1, name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female', values: {}, welcomeSeen: true, importedAthleteId: null, createdAt: null, updatedAt: null, ...over,
});
const TODAY = day('2026-12-05');

describe('the age rule, as the server applies it (tests/fixtures/age-cases.json)', () => {
  it('the formulas get the half-year age or none, and the birth date is allowed or not, for every shared case', () => {
    for (const c of ageCases.cases) {
      const today = day(c.today);
      expect(guestFormulaAge(card({ birthYear: c.birthYear, birthMonth: c.birthMonth }), today, DESIGN_MEASURES), c.note).toBe(c.ageForFormulas === null ? null : String(c.ageForFormulas));
      expect(birthAllowed(c.birthYear, c.birthMonth, today, DESIGN_MEASURES), c.note).toBe(c.profileAllowed);
    }
  });

  it('the allowed range is the age measure\'s own', () => {
    expect(ageRange(DESIGN_MEASURES)).toEqual({ min: 5, max: 18 });
    expect(ageRange([])).toEqual({ min: 5, max: 18 });
  });
});

describe('what a card sends and shows', () => {
  it('values: home boxes with a value, plus age and gender from the profile; notations and coach boxes are left out', () => {
    const c = card({ values: {
      height: { value: '148', measuredOn: '2026-12-01' }, weight: { notation: 'NotSure', measuredOn: '2026-12-01' },
      shuttle_run: { value: '9', measuredOn: '2026-12-01' }, age: { value: '99', measuredOn: '2026-12-01' },
    } });
    expect(guestMeasureValues(c, TODAY, DESIGN_MEASURES)).toEqual({ height: '148', age: '11.5', gender: 'Female' });
  });

  it('without a profile: only the boxes; a birth date the formulas can\'t use is evaluated without age and flagged', () => {
    expect(guestMeasureValues(card({ birthYear: null, birthMonth: null, gender: null, values: { height: { value: '148', measuredOn: '2026-12-01' } } }), TODAY, DESIGN_MEASURES))
      .toEqual({ height: '148' });
    const young = card({ birthYear: 2022, birthMonth: 1 });
    expect(guestFormulaAge(young, TODAY, DESIGN_MEASURES)).toBeNull();
    expect(guestAgeOutOfRange(young, TODAY, DESIGN_MEASURES)).toBe(true);
    expect(guestAgeOutOfRange(card(), TODAY, DESIGN_MEASURES)).toBe(false);
  });

  it('latest: stamped boxes as Home; age (whole years) and gender as Profile', () => {
    const latest = guestLatest(card({ values: { height: { value: '148', measuredOn: '2026-12-01' } } }), TODAY);
    expect(latest.height).toMatchObject({ value: '148', source: 'Home', measuredOn: '2026-12-01' });
    expect(latest.age).toMatchObject({ value: '11', source: 'Profile' });
    expect(latest.gender).toMatchObject({ value: 'Female', source: 'Profile' });
  });

  it('sharpness adds the points of the filled boxes, age and gender once the profile has them', () => {
    const empty = guestSharpness(card({ birthYear: null, birthMonth: null, gender: null }), DESIGN_MEASURES);
    expect(empty).toBe(0);
    const withProfile = guestSharpness(card(), DESIGN_MEASURES);
    expect(withProfile).toBeGreaterThan(0);
    const withHeight = guestSharpness(card({ values: { height: { value: '148', measuredOn: '2026-12-01' } } }), DESIGN_MEASURES);
    expect(withHeight).toBeGreaterThan(withProfile);
  });

  it('the athlete view: the name, the age, the first colour, no sports; no name stays null', () => {
    expect(guestAthleteView(card(), TODAY)).toMatchObject({ id: 'guest-card', name: 'Mia', age: 11, gender: 'Female', plays: [], birthYear: 2015, birthMonth: 3 });
    const none = guestAthleteView(card({ name: null, birthYear: null, birthMonth: null }), TODAY);
    expect(none.name).toBeNull();
    expect(none.birthYear).toBeUndefined();
  });
});
