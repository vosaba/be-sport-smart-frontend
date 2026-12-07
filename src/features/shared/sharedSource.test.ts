import { describe, expect, it, vi } from 'vitest';

import { toSharedCard } from '../../api/shareLinks';
import { fixtureCatalogue } from '../standings/__tests__/fixtures';
import { sharedResponse } from '../../test/sharedFixtures';

import { buildSharedSource } from './sharedSource';

// G6-C6: the 'shared' kind of AthleteSource.

const card = () => toSharedCard(sharedResponse());

describe('buildSharedSource', () => {
  it('is kind shared and read only, with no athlete id and no birth date', () => {
    const source = buildSharedSource(card(), fixtureCatalogue(), () => Promise.resolve());
    expect(source.kind).toBe('shared');
    expect(source.readOnly).toBe(true);
    expect(source.athleteId).toBeNull();
    expect(source.athlete).toMatchObject({ name: 'Leo', age: 14, gender: 'Male', colour: 'blue' });
    expect(source.athlete?.birthYear).toBeUndefined();
    expect(source.athlete?.birthMonth).toBeUndefined();
    expect(source.status).toBe('ready');
  });

  it('save() rejects with kind readOnly; loadHistory() is []; refresh() is the one given', async () => {
    const refresh = vi.fn(() => Promise.resolve());
    const source = buildSharedSource(card(), fixtureCatalogue(), refresh);
    await expect(source.save([{ measure: 'height', value: '170', measuredOn: '2026-12-05' }])).rejects.toMatchObject({ kind: 'readOnly' });
    await expect(source.loadHistory()).resolves.toEqual([]);
    await source.refresh();
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('latest comes from the values; a private value is marked hidden and carries no value', () => {
    const source = buildSharedSource(card(), fixtureCatalogue(), () => Promise.resolve());
    expect(source.latest.height).toMatchObject({ value: '172', source: 'Home', measuredOn: '2026-09-12' });
    expect(source.latest.age).toMatchObject({ source: 'Profile' });
    expect(source.latest.weight).toMatchObject({ hidden: true, value: null, notation: null });
    expect(source.latest.blood_type).toMatchObject({ notation: 'NotSure', value: null });
  });

  it('results: B4 ranked rows over the 48 raw entries, the payload’s sharpness and warnings', () => {
    const source = buildSharedSource(toSharedCard(sharedResponse({ sharpness: 41, profileWarnings: ['ageOutOfRange'] })), fixtureCatalogue(), () => Promise.resolve());
    expect(source.results?.sports).toHaveLength(48);
    expect(source.results?.rows[0]).toMatchObject({ key: 'basketball', rank: 1 });
    expect(source.results?.total).toBe(33);
    expect(source.results?.sharpness).toBe(41);
    expect(source.results?.profileWarnings).toEqual(['ageOutOfRange']);
    expect(source.results?.rows.find((r) => r.key === 'volleyball')?.played).toBe(true);
  });

  it('without the catalogue the source is loading with no results', () => {
    const source = buildSharedSource(card(), null, () => Promise.resolve());
    expect(source.status).toBe('loading');
    expect(source.results).toBeNull();
  });
});
