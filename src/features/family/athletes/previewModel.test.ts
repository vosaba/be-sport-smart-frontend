import { describe, expect, it } from 'vitest';

import type { Measure } from '../../../api/core';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';

import { addPatches, previewFacts, profilePoints } from './previewModel';

// G4-C4: what the live card shows, from the form's values (fixed today: 5 Dec 2026).
const today = new Date(2026, 11, 5, 12);
const empty = { name: '', birthMonth: '' as const, birthYear: '' as const, gender: '' as const, plays: [], colour: 'blue' as const };

describe('previewFacts', () => {
  it('empty form: no name, no age, S not lit', () => {
    expect(previewFacts(empty, today)).toEqual({ name: null, colour: 'blue', age: null, gender: null, born: null, profileSet: false, plays: [] });
  });

  it('follows the fields: trimmed name, whole-year age once month and year are set, S lit once gender is set too', () => {
    const named = previewFacts({ ...empty, name: '  Noah ', birthMonth: 3 }, today);
    expect(named).toMatchObject({ name: 'Noah', age: null, born: null, profileSet: false });
    const born = previewFacts({ ...empty, name: 'Noah', birthMonth: 3, birthYear: 2020 }, today);
    expect(born).toMatchObject({ age: 6, born: { year: 2020, month: 3 }, profileSet: false });
    expect(previewFacts({ ...empty, birthMonth: 3, birthYear: 2020, gender: 'Male', colour: 'purple' }, today))
      .toMatchObject({ gender: 'Male', profileSet: true, colour: 'purple' });
  });

  it('the S patch only: the others stay not started on a new card', () => {
    expect(addPatches(true)).toEqual({ S: 'earned', M: 'notStarted', A: 'notStarted', R: 'notStarted', T: 'notStarted' });
    expect(addPatches(false).S).toBe('notStarted');
  });
});

describe('profilePoints', () => {
  it('age + gender `points` from the measure list, and the home boxes’ reach', () => {
    expect(profilePoints(DESIGN_MEASURES)).toEqual({ points: 16, homeMax: 65 });
  });

  it('other points give other numbers (nothing hard-coded)', () => {
    const measures = DESIGN_MEASURES.map((m): Measure => (m.name === 'age' ? { ...m, points: 9 } : m.name === 'gender' ? { ...m, points: 5 } : m));
    expect(profilePoints(measures).points).toBe(14);
  });

  it('unknown while the list is not in, or when the server leaves points out', () => {
    expect(profilePoints([])).toEqual({ points: null, homeMax: null });
    expect(profilePoints(DESIGN_MEASURES.map((m) => ({ ...m, points: null })))).toEqual({ points: null, homeMax: null });
  });
});
