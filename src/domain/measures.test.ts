import { describe, expect, it } from 'vitest';

import staticEn from '../../public/locales/en/translate.json';
import { vhIcons } from '../components/vh/icons/iconData';

import { humanizeMeasureName, isProfileMeasure, KNOWN_MEASURES, measureIcon, measureLabel, measureUnit } from './measures';

// The 13 measures recorded from the local config (01-base B2), with the designs' labels and units.
const expected: [string, string, string][] = [
  ['age', 'Age', 'yrs'], ['gender', 'Gender', ''], ['height', 'Height', 'cm'], ['weight', 'Weight', 'kg'],
  ['wing_span', 'Wing span', 'cm'], ['somatotype', 'Body type', ''], ['jawline', 'Face type', ''], ['blood_type', 'Blood type', ''],
  ['resting_hr', 'Resting pulse', 'bpm'], ['long_jump', 'Long jump', 'cm'], ['shuttle_run', 'Shuttle run', 'sec'],
  ['throw', 'Throw speed', 'm/s'], ['kick', 'Kick speed', 'm/s'],
];

const t = (key: string, options: { defaultValue: string }) => {
  const value = key.split('.').reduce<unknown>((o, k) => (o as Record<string, unknown> | undefined)?.[k], staticEn);
  return typeof value === 'string' ? value : options.defaultValue;
};

describe('measure helpers', () => {
  it.each(expected)('%s: label "%s", unit "%s", a drawn icon', (name, label, unit) => {
    expect(measureLabel(name, t)).toBe(label);
    expect(measureUnit(name)).toBe(unit);
    expect(measureIcon(name)).not.toBe('unknown');
    expect(vhIcons[measureIcon(name)]).toBeDefined();
  });

  it('covers every known measure', () => {
    expect([...KNOWN_MEASURES].sort()).toEqual(expected.map(([n]) => n).sort());
  });

  it('falls back for a measure added later', () => {
    expect(measureLabel('vertical_jump', t)).toBe('Vertical jump');
    expect(measureUnit('vertical_jump')).toBe('');
    expect(measureIcon('vertical_jump')).toBe('unknown');
    expect(humanizeMeasureName('temp_test')).toBe('Temp test');
  });

  it('age and gender are profile measures', () => {
    expect(isProfileMeasure('age')).toBe(true);
    expect(isProfileMeasure('gender')).toBe(true);
    expect(isProfileMeasure('height')).toBe(false);
  });
});
