// The sport catalogue as the local backend serves it (GetSportCatalog, 2026-12-05): 33 rows covering the 48 sport
// entries. Names only (public), no formulas. Tests use it through mockCommands (a default handler) or directly.
import { toSportCatalogue } from '../api/core';
import type { SportCatalogDto } from '../api/types';
import type { AthleteResults, Play } from '../domain/athlete';
import type { SportCatalogue } from '../domain/sports/catalogue';
import { rankSports } from '../domain/sports/ranking';

/** The 29 sports without positions (Volleyball has its own computation and positions). */
export const STANDALONE_SPORTS = [
  'acrobatics_and_tumbling', 'archery', 'badminton', 'baseball', 'basketball', 'bowling', 'cross_country_track_field',
  'diving', 'equestrian_horseback', 'fencing', 'field_hockey', 'golf', 'gymnastics', 'ice_hockey', 'lacrosse',
  'riflery', 'rowing', 'rugby', 'sailing', 'skiing_nordic', 'soccer', 'squash', 'swimming', 'synchronized_swimming',
  'team_handball', 'tennis', 'triathlon', 'water_polo', 'wrestling',
] as const;

/** Sports with positions, in the backend's map order (SportGroups.cs); null = no computation of its own. */
export const SPORT_GROUPS: Record<string, { computation: string | null; positions: string[] }> = {
  volleyball: {
    computation: 'volleyball',
    positions: ['volleyball_outside_hitter', 'volleyball_setter', 'volleyball_rightside_hitter', 'volleyball_middle_blocker', 'libero', 'defensive_specialist'],
  },
  football: {
    computation: null,
    positions: ['football_quarterback', 'football_running_back', 'football_wide_receiver', 'football_tight_end', 'football_offensive_lineman'],
  },
  softball: { computation: null, positions: ['softball_pitcher', 'softball_catcher', 'softball_infielder', 'softball_outfielder'] },
  stunt_cheer: { computation: null, positions: ['stunt_cheer_flyer', 'stunt_cheer_base', 'stunt_cheer_back_spot'] },
};

const slug = (key: string) => key.replace(/_/g, '-');

/** GetSportCatalog's body: rows sorted by key, `requires` empty everywhere (README decision 14). */
export function sportCatalogDto(): SportCatalogDto {
  const rows = [
    ...STANDALONE_SPORTS.map((key) => ({ key, slug: slug(key), computation: key as string | null, requires: [], positions: [] as { key: string; slug: string; requires: string[] }[] })),
    ...Object.entries(SPORT_GROUPS).map(([key, g]) => ({
      key, slug: slug(key), computation: g.computation, requires: [],
      positions: g.positions.map((p) => ({ key: p, slug: slug(p), requires: [] as string[] })),
    })),
  ].sort((a, b) => (a.key < b.key ? -1 : 1));
  return { total: rows.length, sports: rows };
}

export const testCatalogue = (): SportCatalogue => toSportCatalogue(sportCatalogDto());

/** Every sport entry name (48): what EvaluateAthlete returns results for. */
export const ENTRY_NAMES: string[] = [
  ...STANDALONE_SPORTS,
  ...Object.values(SPORT_GROUPS).flatMap((g) => [...(g.computation ? [g.computation] : []), ...g.positions]),
];

/**
 * Ranked rows for a mocked source: `makeAthleteResults({ ...rankedFor({ volleyball: 1.2, swimming: 2.5 }) })`.
 * Entries not given have no score (Unknown rows).
 */
export function rankedFor(scores: Record<string, number | null>, plays: Play[] = []): Pick<AthleteResults, 'sports' | 'rows' | 'total'> {
  const sports = ENTRY_NAMES.map((name) => ({ name, result: scores[name] ?? null }));
  const { rows, total } = rankSports(testCatalogue(), sports, plays);
  return { sports, rows, total };
}
