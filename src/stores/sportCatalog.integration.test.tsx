// Integration: the sport catalogue and B4's ranked rows against the local backend with the dev seed
// (`npm run test:integration`). Read only: it uses the seed as it is (no reseed), so it doesn't disturb other
// sessions. The seed is a made-up .test family; Leo plays volleyball as a setter.
import { renderHook, waitFor } from '@testing-library/react';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { athletesApi } from '../api/athletes';
import { coreApi } from '../api/core';
import { identityApi } from '../api/identity';
import { entryKeys, isRanked, rankSports, topSports } from '../domain/sports';
import { hasSeed, signInAs, useSession } from '../test/realApi';
import { setAccount, startParentSession } from '../test/sessions';

import { useCurrentAthlete } from './athleteSource';
import { useAthleteStore } from './AthleteStore';
import { useSportCatalogStore } from './SportCatalogStore';

describe.skipIf(!hasSeed())('sport catalogue and ranked rows against the real API', () => {
  afterAll(() => {
    useSession(null);
    useSportCatalogStore.getState().reset();
    useAthleteStore.getState().reset();
  });

  describe('signed out', () => {
    beforeAll(() => useSession(null));

    it('GetSportCatalog answers 33 rows covering 48 entries once, slugs unique, no template row', async () => {
      const catalogue = await coreApi.getSportCatalog();
      expect(catalogue.total).toBe(33);
      expect(catalogue.sports).toHaveLength(33);
      const keys = entryKeys(catalogue);
      expect(keys).toHaveLength(48);
      expect(new Set(keys).size).toBe(48);
      expect(keys.some((k) => k.includes('template'))).toBe(false);
      const slugs = catalogue.sports.flatMap((s) => [s.slug, ...s.positions.map((p) => p.slug)]);
      expect(new Set(slugs).size).toBe(51);
      expect(slugs.every((s) => /^[a-z0-9]+(-[a-z0-9]+)*$/.test(s))).toBe(true);
      expect(catalogue.sports.map((s) => s.key)).toEqual([...catalogue.sports.map((s) => s.key)].sort());
      const volleyball = catalogue.sports.find((s) => s.key === 'volleyball');
      expect(volleyball?.computation).toBe('volleyball');
      expect(volleyball?.positions.map((p) => p.key)).toEqual(expect.arrayContaining(['libero', 'defensive_specialist', 'volleyball_rightside_hitter']));
      expect(catalogue.sports.filter((s) => s.computation === null).map((s) => [s.key, s.positions.length]))
        .toEqual([['football', 5], ['softball', 4], ['stunt_cheer', 3]]);
    });

    it('the store loads it and resolves slugs', async () => {
      useSportCatalogStore.getState().reset();
      await useSportCatalogStore.getState().ensureLoaded();
      const store = useSportCatalogStore.getState();
      expect(store.bySlug('volleyball-setter')).toMatchObject({ sport: { key: 'volleyball' }, position: { key: 'volleyball_setter' } });
      expect(store.bySlug('libero')?.position?.key).toBe('libero');
      expect(store.bySlug('stunt-cheer')?.sport.key).toBe('stunt_cheer');
    });
  });

  describe('Dana (parent)', () => {
    let leoId: string;

    beforeAll(async () => {
      useSession(await signInAs('PARENT'));
      const { athletes } = await athletesApi.getAthletes();
      const leo = athletes.find((a) => a.name === 'Leo');
      if (!leo) throw new Error('The dev seed has no Leo: run the athletes integration test (it reseeds) or reseed by hand');
      leoId = leo.id;
    });

    it("Leo's 48 results become 33 ranked rows (total 33), Volleyball and Setter marked as played", async () => {
      const catalogue = await coreApi.getSportCatalog();
      const results = await athletesApi.evaluate(leoId);
      expect(results.sports.map((s) => s.name).sort()).toEqual([...entryKeys(catalogue)].sort());
      const { rows, total, ranked } = rankSports(catalogue, results.sports, [{ sport: 'volleyball', position: 'volleyball_setter' }]);
      expect(total).toBe(33);
      expect(rows).toHaveLength(33);
      expect(ranked).toBe(true);
      const ranks = rows.map((r) => r.rank).filter((r): r is number => r !== null);
      expect(ranks[0]).toBe(1);
      // Competition ranks: each rank is 1 + the number of rows with a lower score.
      rows.forEach((r) => {
        if (r.rank !== null) expect(r.rank).toBe(1 + rows.filter((o) => o.score !== null && o.score < (r.score as number)).length);
      });
      const volleyball = rows.find((r) => r.key === 'volleyball');
      expect(volleyball).toMatchObject({ played: true, slug: 'volleyball' });
      expect(volleyball?.positions).toHaveLength(6);
      expect(volleyball?.positions.filter((p) => p.played).map((p) => p.key)).toEqual(['volleyball_setter']);
      expect(rows.every((r) => r.tier !== 'unknown' || r.score === null)).toBe(true);
      expect(topSports(rows, 5).length).toBeGreaterThanOrEqual(5);
    });

    it('useCurrentAthlete serves the same rows in results, ready only with the catalogue', async () => {
      useSportCatalogStore.getState().reset();
      const { userId } = await identityApi.getUserInfo();
      setAccount('parent', userId);
      await startParentSession(userId);
      expect(useAthleteStore.getState().selectAthlete(leoId, 'link')).toBe(true);
      const { result } = renderHook(() => useCurrentAthlete());
      await waitFor(() => expect(result.current.status).toBe('ready'), { timeout: 10_000 });
      const res = result.current.results;
      expect(res?.total).toBe(33);
      expect(res?.rows).toHaveLength(33);
      expect(isRanked(res?.rows ?? [])).toBe(true);
      expect(res?.rows.find((r) => r.key === 'volleyball')?.played).toBe(true);
      expect(useSportCatalogStore.getState().status).toBe('ready');
    });
  });
});
