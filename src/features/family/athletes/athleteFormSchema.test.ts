import { describe, expect, it } from 'vitest';

import {
  addDefaults, athleteFormSchema, type AthleteFormValues, birthYears, firstFreeColour, pickableColours, playsCatalogue,
  takenColours, toAthleteInput,
} from './athleteFormSchema';

const TODAY = new Date(2026, 11, 5, 12); // 5 Dec 2026
const catalogue = playsCatalogue([
  { key: 'soccer', positions: [] },
  { key: 'swimming', positions: [] },
  { key: 'volleyball', positions: [{ key: 'volleyball_setter' }, { key: 'libero' }] },
  { key: 'football', positions: [{ key: 'football_quarterback' }] },
  { key: 'tennis', positions: [] },
  { key: 'rowing', positions: [] },
]);

const valid: AthleteFormValues = {
  name: 'Noah', birthMonth: 3, birthYear: 2020, gender: 'Male', plays: [{ sport: 'soccer', position: null }], colour: 'purple', consent: true,
};

const check = (values: Partial<AthleteFormValues>, mode: 'add' | 'edit' = 'add') =>
  athleteFormSchema({ mode, today: TODAY, catalogue }).safeParse({ ...valid, ...values });
const messages = (values: Partial<AthleteFormValues>, mode: 'add' | 'edit' = 'add') => {
  const r = check(values, mode);
  return r.success ? [] : r.error.issues.map((i) => i.message);
};

describe('athleteFormSchema', () => {
  it('accepts a complete add (Noah, March 2020, Boy, soccer, purple, consent)', () => {
    expect(check({}).success).toBe(true);
  });

  it('name: 1..40 characters after trim; the output is trimmed', () => {
    expect(messages({ name: '' })).toEqual(['nameRequired']);
    expect(messages({ name: '   ' })).toEqual(['nameRequired']);
    expect(messages({ name: 'x'.repeat(41) })).toEqual(['nameTooLong']);
    expect(check({ name: `  ${'x'.repeat(40)}  ` }).success).toBe(true);
    const r = check({ name: '  Noah  ' });
    expect(r.success && r.data.name).toBe('Noah');
  });

  it('birth month 1..12 and year from this year − 25 to this year', () => {
    expect(messages({ birthMonth: '' })).toEqual(['monthRequired']);
    expect(messages({ birthMonth: 13 })).toEqual(['monthRequired']);
    expect(messages({ birthMonth: 0 })).toEqual(['monthRequired']);
    expect(messages({ birthYear: '' })).toEqual(['yearRequired']);
    expect(messages({ birthYear: 2000 })).toEqual(['yearRange']);
    expect(check({ birthYear: 2001 }).success).toBe(true);
    expect(messages({ birthYear: 2027 })).toEqual(['yearRange']);
    expect(birthYears(TODAY)).toHaveLength(26);
    expect(birthYears(TODAY)[0]).toBe(2026);
    expect(birthYears(TODAY)[25]).toBe(2001);
  });

  it('refuses a birth month after this month in this year; this month is fine', () => {
    expect(messages({ birthYear: 2026, birthMonth: 12 })).toEqual([]);
    const jan = athleteFormSchema({ mode: 'add', today: new Date(2026, 0, 31), catalogue }).safeParse({ ...valid, birthYear: 2026, birthMonth: 2 });
    expect(jan.success).toBe(false);
    expect(!jan.success && jan.error.issues.map((i) => [i.message, i.path.join('.')])).toEqual([['birthInFuture', 'birthMonth']]);
  });

  it('gender is required (Female or Male)', () => {
    expect(messages({ gender: '' })).toEqual(['genderRequired']);
    expect(check({ gender: 'Female' }).success).toBe(true);
  });

  it('plays: at most 5, no duplicate sport, catalogue keys, a position only from that sport', () => {
    const five = ['soccer', 'swimming', 'volleyball', 'tennis', 'rowing'].map((sport) => ({ sport, position: null }));
    expect(check({ plays: five }).success).toBe(true);
    expect(messages({ plays: [...five, { sport: 'football', position: null }] })).toEqual(['playsMax']);
    expect(messages({ plays: [{ sport: 'soccer', position: null }, { sport: 'soccer', position: null }] })).toEqual(['playsDuplicate']);
    expect(messages({ plays: [{ sport: 'quidditch', position: null }] })).toEqual(['playsUnknown']);
    expect(check({ plays: [{ sport: 'volleyball', position: 'volleyball_setter' }] }).success).toBe(true);
    expect(messages({ plays: [{ sport: 'volleyball', position: 'setter' }] })).toEqual(['positionUnknown']);
    expect(messages({ plays: [{ sport: 'soccer', position: 'volleyball_setter' }] })).toEqual(['positionUnknown']);
    // Without the catalogue (still loading) only the shape is checked.
    expect(athleteFormSchema({ mode: 'add', today: TODAY }).safeParse({ ...valid, plays: [{ sport: 'quidditch', position: null }] }).success).toBe(true);
  });

  it('colour is one of the six', () => {
    expect(messages({ colour: 'gold' as never })).toEqual(['colour']);
  });

  it('consent is required when adding, not when editing', () => {
    expect(messages({ consent: false })).toEqual(['consent']);
    expect(check({ consent: false }, 'edit').success).toBe(true);
  });
});

describe('colours', () => {
  const athletes = [
    { id: 'leo', name: 'Leo', colour: 'blue' as const },
    { id: 'mia', name: 'Mia', colour: 'red' as const },
    { id: 'ava', name: 'Ava', colour: 'green' as const },
  ];

  it('taken by the others (not the one edited); the first free is preselected', () => {
    expect(takenColours(athletes)).toEqual({ blue: ['Leo'], red: ['Mia'], green: ['Ava'] });
    expect(takenColours(athletes, 'mia')).toEqual({ blue: ['Leo'], green: ['Ava'] });
    expect(firstFreeColour(takenColours(athletes))).toBe('purple');
    expect(addDefaults(takenColours(athletes)).colour).toBe('purple');
    expect(addDefaults({}).colour).toBe('blue');
    expect([...pickableColours(takenColours(athletes))]).toEqual(['purple', 'orange', 'teal']);
  });

  it('with all six taken, all can be picked', () => {
    const six = ['blue', 'red', 'green', 'purple', 'orange', 'teal'].map((colour, i) => ({ id: String(i), name: `K${i}`, colour: colour as never }));
    expect([...pickableColours(takenColours(six))]).toHaveLength(6);
    expect(firstFreeColour(takenColours(six))).toBe('blue');
  });

  it('prefilled values keep a free colour and drop a taken one', () => {
    const taken = takenColours(athletes);
    expect(addDefaults(taken, { colour: 'teal' }).colour).toBe('teal');
    expect(addDefaults(taken, { colour: 'blue' }).colour).toBe('purple');
  });
});

it('toAthleteInput trims the name and sends plays as keys', () => {
  expect(toAthleteInput({ ...valid, name: ' Noah ', plays: [{ sport: 'volleyball', position: 'volleyball_setter' }] })).toEqual({
    name: 'Noah', birthYear: 2020, birthMonth: 3, gender: 'Male', colour: 'purple', plays: [{ sport: 'volleyball', position: 'volleyball_setter' }],
  });
});
