import { renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DynamicNamespace } from '../constants/LocalizationConstants';
import { SPORT_GROUPS } from '../test/catalogueFixture';
import i18nForTests from '../test/i18nForTests';

import { keyInWords, useSportName } from './useSportName';

vi.mock('../i18', () => import('../test/i18nForTests'));
vi.mock('react-i18next', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-i18next')>();
  const { default: i18n } = await import('../test/i18nForTests');
  return { ...actual, useTranslation: (ns?: string) => actual.useTranslation(ns, { i18n }) };
});

// A slice of the runtime (dynamic) translation file: sports.<key>.name. Its right side hitter is spelled
// `volleyball_right_side_hitter`, not the database's `volleyball_rightside_hitter`.
const dynamic = {
  sports: {
    volleyball: { name: 'Volleyball' },
    team_handball: { name: 'Team Handball' },
    cross_country_track_field: { name: 'Cross Country Track and Field' },
    football_quarterback: { name: 'Football Quarterback' },
    volleyball_right_side_hitter: { name: 'Volleyball Right Side Hitter' },
  },
};

beforeEach(() => i18nForTests.addResourceBundle('en', DynamicNamespace, dynamic, true, true));
afterEach(() => i18nForTests.removeResourceBundle('en', DynamicNamespace));

describe('useSportName', () => {
  it('names the three groups from the static file', () => {
    const { result } = renderHook(() => useSportName());
    expect(['football', 'softball', 'stunt_cheer'].map(result.current.sportName)).toEqual(['Football', 'Softball', 'Stunt Cheer']);
  });

  it('names standalone sports and Volleyball from the runtime translations', () => {
    const { result } = renderHook(() => useSportName());
    expect(result.current.sportName('volleyball')).toBe('Volleyball');
    expect(result.current.sportName('cross_country_track_field')).toBe('Cross Country Track and Field');
  });

  it('falls back to the key in words when a name is missing', () => {
    const { result } = renderHook(() => useSportName());
    expect(result.current.sportName('ultimate_frisbee')).toBe('Ultimate Frisbee');
    expect(result.current.positionName('water_polo_goalkeeper')).toBe('Water Polo Goalkeeper');
    expect(keyInWords('stunt-cheer')).toBe('Stunt Cheer');
  });

  it('gives every position its short name, keyed by the database spelling', () => {
    const { result } = renderHook(() => useSportName());
    const names = Object.values(SPORT_GROUPS).flatMap((g) => g.positions).map(result.current.positionName);
    expect(names).toEqual([
      'Outside Hitter', 'Setter', 'Right Side Hitter', 'Middle Blocker', 'Libero', 'Defensive Specialist',
      'Quarterback', 'Running Back', 'Wide Receiver', 'Tight End', 'Offensive Lineman',
      'Pitcher', 'Catcher', 'Infielder', 'Outfielder',
      'Flyer', 'Base', 'Back Spot',
    ]);
    expect(result.current.positionName('volleyball_rightside_hitter')).toBe('Right Side Hitter');
  });

  it('reads ordinals from the static file', () => {
    const { result } = renderHook(() => useSportName());
    expect([1, 2, 3, 4, 11, 22].map(result.current.ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '22nd']);
  });
});
