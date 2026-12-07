// The athlete data contract every page reads (01-base B3b item 5). Pages read the current athlete only through
// useCurrentAthlete() (src/stores/athleteSource), which returns one AthleteSource; siblings only through
// useFamilyResults(). These are the app's own types: the API layer (src/api) maps the server's shapes onto them,
// so a change in the wire format is fixed in one adapter, not in every page.
import type { AthleteColour, RankTier } from '../theme/vh/tokens';

export type Gender = 'Male' | 'Female';
export type Notation = 'NotSure' | 'DidntTest';
/** Where a value came from. Profile = age and gender derived from the athlete's profile (computed, never stored). */
export type ValueSource = 'Home' | 'Coach' | 'Profile';
export type MetricName = 'bmi' | 'bmi_at_18' | 'height_at_18';
/** B2 sets "ageOutOfRange" when the age measure can't be used (under 8, or past 18). */
export type ProfileWarning = 'ageOutOfRange' | (string & NonNullable<unknown>);

/** A sport the athlete plays now. Keys are B4 catalogue keys; position = the position entry's computation name. */
export interface Play {
  sport: string;
  position: string | null;
}

/** The parent's athlete as the store holds it (GetAthletes). Family order = createdAt (ties keep the server's order). */
export interface Athlete {
  id: string;
  name: string;
  birthYear: number;
  birthMonth: number;
  gender: Gender;
  colour: AthleteColour;
  plays: Play[];
  consentGivenAt: string | null;
  /** The consent text version accepted ("placeholder" until the real text). */
  consentVersion: string | null;
  createdAt: string;
  updatedAt: string | null;
  latest: AthleteLatestSummary;
}

/** GetAthletes' per-athlete `latest`. Dates are YYYY-MM-DD. */
export interface AthleteLatestSummary {
  valuesCount: number;
  /** Measures marked Not sure or Didn't test. */
  notationsCount: number;
  sharpness: number;
  /** Newest dated height; Not sure and Didn't test rows are ignored. */
  lastHeightOn: string | null;
  /** Always null until G5. */
  openCombineDayRequestOn: string | null;
}

/** What pages show about an athlete. Birth fields for signedIn and guest; omitted for shared. */
export interface AthleteView {
  /** The id every per-athlete call takes (guest: the card's local id). */
  id: string;
  /** Null for a guest card without a name ("Your card"). */
  name: string | null;
  colour: AthleteColour;
  /** Whole years, for display ("11 yrs"). Null without a birth date. */
  age: number | null;
  gender: Gender | null;
  plays: Play[];
  birthYear?: number;
  birthMonth?: number;
}

/** The latest value of one measure. Profile values (age, gender) count as filled. */
export interface LatestValue {
  measure: string;
  /** Null when `notation` is set. */
  value: string | null;
  notation: Notation | null;
  /** YYYY-MM-DD, the parent's local date. Null for profile-derived values and for today's guest values. */
  measuredOn: string | null;
  source: ValueSource;
  /** The shared link only: the parent keeps this value private. No value, no notation; the box says "Private". */
  hidden?: boolean;
}

/** One stored row of a measure's history (signed-in only). */
export interface HistoryRow {
  measure: string;
  value: string | null;
  notation: Notation | null;
  measuredOn: string;
  source: 'Home' | 'Coach';
  createdAt: string;
}

/** A raw sport entry result from the formulas (before B4 groups them). Null when the result is not a number. */
export interface SportResult {
  name: string;
  result: number | null;
}

/**
 * B4's ranked row (G2-C1 "What other chunks read from B4"), built by src/domain/sports/ranking.ts. Rows come in rank
 * order (ties by key, rows without a score last). When nothing is ranked (README decision 15: all finite results
 * equal) every `rank` and `rankInGroup` is null and every `tier` is 'unknown'; see `isRanked(rows)`.
 */
export interface RankedSportRow {
  /** Catalogue key: the computation name (`team_handball`) or the group key (`football`). */
  key: string;
  /** For addresses: `/standings/{slug}` (never the key). */
  slug: string;
  /** Lower is a closer match. Null when not a finite number. A group without its own computation: its best position. */
  score: number | null;
  /** Competition rank "of {total}" (1, 2, 2, 4); null without a score or when nothing is ranked. */
  rank: number | null;
  tier: RankTier;
  /** The athlete's plays name this sport. */
  played: boolean;
  /** Ascending score within the sport (ties by key), positions without a score last. */
  positions: RankedPositionRow[];
}

export interface RankedPositionRow {
  /** The position's computation name (`volleyball_setter`, `libero`). */
  key: string;
  slug: string;
  score: number | null;
  /** Competition rank within the sport ("1st", "1st", "3rd of 6 positions"); null without a score. */
  rankInGroup: number | null;
  /** The number of positions of the sport ("of 6 positions"). */
  groupSize: number;
  /** From its own score. */
  tier: RankTier;
  /** A plays entry names this position. */
  played: boolean;
}

/** EvaluateAthlete's answer (or the guest's stateless evaluation), plus B4's ranked rows. */
export interface AthleteResults {
  sports: SportResult[];
  metrics: Record<MetricName, number | null>;
  /** 0 to 100: the points of the measures that have a value. */
  sharpness: number;
  profileWarnings: ProfileWarning[];
  /** B4's 33 ranked rows; [] while the catalogue is not loaded (signed-in sources are 'loading' until it is). */
  rows: RankedSportRow[];
  /** The catalogue length ("of 33"); null while the catalogue is not loaded. Never hard-code it. */
  total: number | null;
}

/** One stamp to save: a value or a notation, dated with the parent's local date (YYYY-MM-DD). */
export type StampInput = { measure: string; value?: string; notation?: Notation; measuredOn: string };

export type SaveOutcome = { latest: Record<string, LatestValue>; results: AthleteResults };

/**
 * Why a save (or any athlete call) failed. HTTP answers map onto kinds in src/api/errors.ts:
 * no response or 408 → offline · 401, 403 → unauthorized · 429 → rateLimited (retryAfterMs from Retry-After) ·
 * 400, 409, 422 → invalid (code = the server's error code) · 404 → notFound · anything else → server ·
 * a read-only source → readOnly. The offline queue built on these is G1-C6's.
 */
export type SaveErrorKind = 'offline' | 'unauthorized' | 'rateLimited' | 'invalid' | 'notFound' | 'server' | 'readOnly';
export type SaveError = {
  kind: SaveErrorKind;
  code?: string;
  retryAfterMs?: number;
  /** The server's errorData, when it sent one (e.g. CombineDayOpen: { requestedOn: 'YYYY-MM-DD' }). */
  data?: Record<string, unknown>;
};

export type AthleteSourceKind = 'signedIn' | 'guest' | 'shared';
export type SourceStatus = 'loading' | 'ready' | 'error';

/** The one typed current-athlete source every page reads (01-base B3b item 5). */
export type AthleteSource = {
  kind: AthleteSourceKind;
  status: SourceStatus;
  /** The id every per-athlete call takes (guest: the card's local id). Null when there is no athlete. */
  athleteId: string | null;
  /** From GetAthletes (guest and shared: the same config default). */
  remeasureAfterDays: number;
  athlete: AthleteView | null;
  /** Latest value per measure name, including the Profile-sourced age and gender. */
  latest: Record<string, LatestValue>;
  results: AthleteResults | null;
  /** True for 'shared'. */
  readOnly: boolean;
  /** signedIn → SaveAthleteValues; guest → device card + stateless evaluation (G6); shared → rejects 'readOnly'. */
  save(values: StampInput[]): Promise<SaveOutcome>;
  refresh(): Promise<void>;
  /** signedIn only; [] otherwise. */
  loadHistory(): Promise<HistoryRow[]>;
};

/** Who asked for an athlete switch; the shell shows "Now showing Leo" for every source except 'tab'. */
export type SwitchSource = 'tab' | 'avatar' | 'link' | 'notification';

/** The last selectAthlete call, for the shell's toast. `changed` is false when the athlete was already current. */
export type LastSwitch = { source: SwitchSource; at: number; athleteId: string; previousAthleteId: string | null; changed: boolean };

/** At most this many athletes per parent (01-base B2; CreateAthlete answers AthleteLimitReached past it). */
export const MAX_ATHLETES = 10;

/** The fallback when GetAthletes has not answered (01-base conventions: RemeasureAfterDays = 90). */
export const DEFAULT_REMEASURE_AFTER_DAYS = 90;

export const EMPTY_METRICS: Record<MetricName, number | null> = { bmi: null, bmi_at_18: null, height_at_18: null };

/**
 * Family order: createdAt ascending. Use with a stable sort: athletes created at the same instant keep the order
 * GetAthletes answered (the server sorts by createdAt too), so the client never reorders what the server sent.
 */
export function byFamilyOrder(a: Pick<Athlete, 'createdAt'>, b: Pick<Athlete, 'createdAt'>): number {
  const ta = Date.parse(a.createdAt);
  const tb = Date.parse(b.createdAt);
  return Number.isNaN(ta) || Number.isNaN(tb) ? 0 : ta - tb;
}
