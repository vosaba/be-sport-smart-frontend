// The sport catalogue as the local backend serves it (GetSportCatalog, 2026-12-05): 33 rows covering the 48 sport
// entries. Names only (public), no formulas. Tests use it through mockCommands (a default handler) or directly.
import { toSportCatalogue } from '../api/core';
import type { SportCatalogDto, SportUseDto } from '../api/types';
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

/** Made-up sport profiles (G2-C2) for tests: what a sport or position not listed in `uses` gets. */
export const DEFAULT_TEST_USES: SportUseDto[] = [
  { measure: 'height', level: 3 }, { measure: 'wing_span', level: 2 }, { measure: 'age', level: 1 },
];

export interface CatalogueFixtureOptions {
  /** False: the server hasn't worked out the profiles yet (every `uses` and `countsMost` null). Default true. */
  profilesReady?: boolean;
  /** Made-up `uses` per sport or position key (server order: level, then measure order); null = not profiled. */
  uses?: Record<string, SportUseDto[] | null>;
}

/** GetSportCatalog's body: rows sorted by key, `requires` empty everywhere (README decision 14), made-up profiles. */
export function sportCatalogDto({ profilesReady = true, uses = {} }: CatalogueFixtureOptions = {}): SportCatalogDto {
  const profile = (key: string) => {
    const list = profilesReady ? (key in uses ? uses[key] : DEFAULT_TEST_USES) : null;
    return { uses: list, countsMost: list ? list.slice(0, 2).map((u) => u.measure as string) : null };
  };
  const rows = [
    ...STANDALONE_SPORTS.map((key) => ({
      key, slug: slug(key), computation: key as string | null, requires: [] as string[], ...profile(key),
      positions: [] as NonNullable<SportCatalogDto['sports']>[number]['positions'],
    })),
    ...Object.entries(SPORT_GROUPS).map(([key, g]) => ({
      key, slug: slug(key), computation: g.computation, requires: [] as string[], ...profile(key),
      positions: g.positions.map((p) => ({ key: p, slug: slug(p), requires: [] as string[], ...profile(p) })),
    })),
  ].sort((a, b) => (a.key < b.key ? -1 : 1));
  return { total: rows.length, sports: rows, profilesReady };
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
