// The scorecard model (G1-C2): measures, the athlete's latest values, the results and G5's Combine Day status in;
// what the Scorecard draws out: five events with their boxes, box and patch states, counts, points, the top 5 and
// the boxes that move the standings most. Pure: no React, no network, no clock (pass `today` when it matters).
import type { Measure } from '../../api/core';
import type { PatchState } from '../../components/vh/LetterPatch';
import { ageOn, isAgeOutOfRange } from '../../domain/age';
import type { AthleteResults, AthleteView, Gender, LatestValue, Notation, Play, RankedSportRow, StampInput, ValueSource } from '../../domain/athlete';
import { localDate, type DateInput } from '../../domain/dates';
import { isProfileMeasure, measureUnit } from '../../domain/measures';
import type { RankTier } from '../../theme/vh/tokens';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';

import { combineDayPhase, isWaitingPhase, type CombineDayPhase, type CombineDayPhaseInfo } from './combineDayPhase';
import { EVENT_LETTERS, groupByEvent, MEASURE, type EventLetter } from './events';
import { topSports } from './ranking';

/** How many sports the scoreboard band shows (a tie at the last place shows every tied sport). */
export const TOP_SPORTS_COUNT = 5;

/** How many boxes the slip's "One of the three boxes that move the standings most." covers. */
export const TOP_MOVERS_COUNT = 3;

/** `private`: the shared link only (G6-C6): the parent keeps this value to themselves; the box says "Private". */
export type BoxState = 'profile' | 'empty' | 'filled' | 'notSure' | 'didntTest' | 'atFacility' | 'coach' | 'requested' | 'private';

/**
 * A box's value, ready to word: a number as typed with its unit ("148 cm", "135.2 cm"; age in whole years "11 yrs"),
 * an option of the measure's list (worded through `measures.<name>.options.<option>`, else as is), or the gender
 * ("Girl" / "Boy"). `boxValueText` (copy.ts) turns it into text.
 */
export type BoxDisplay =
  | { kind: 'number'; text: string; unit: string }
  | { kind: 'option'; option: string }
  | { kind: 'gender'; gender: Gender };

export interface ScoreBox {
  measure: string;
  event: EventLetter;
  state: BoxState;
  /** B2's points as given (whole numbers adding up to 100); 0 when the server sent none. "+{points}" hides at 0. */
  points: number;
  /** The value to show; null for empty, notation-only, at-a-facility and requested boxes. */
  display: BoxDisplay | null;
  /** The value behind the box (a queued stamp's when `pending`). */
  value: string | null;
  notation: Notation | null;
  measuredOn: string | null;
  source: ValueSource | null;
  /** Measured by a coach at a facility (event T). Opens C5's facility slip, never the entry slip. */
  atFacility: boolean;
  /** A `UserReadonly` measure: shown with the lock, no slip. */
  readOnly: boolean;
  /** The parent can stamp it from the slip: not profile, not facility, not read-only. */
  stampable: boolean;
  /** For `requested` boxes: the phase and its date (C4 words them from its Combine Day copy table). */
  combineDay: CombineDayPhaseInfo | null;
  /** The age box while the age can't be used by the formulas (profileWarnings ageOutOfRange): "not used for ranking". */
  notUsedForRanking: boolean;
  /** Shows a stamp queued on this device and not saved yet (G1-C6). */
  pending: boolean;
  /** The slip is open on this box. */
  active: boolean;
}

export type EventCount =
  /** S: "From {Name}’s profile". A guest card (`guest`): "From {Name}’s card" once the profile is in, else "waits". */
  | { kind: 'profile'; guest?: 'card' | 'waits' }
  /** M, A, R: "{done} of {total}" + " · {notSure} not sure" + " · {didntTest} didn’t test" (each only when > 0). */
  | { kind: 'boxes'; done: number; total: number; notSure: number; didntTest: number }
  /** T: by Combine Day phase, plus coach values {coach} of {total}; worded by C4's copy table. */
  | { kind: 'timed'; phase: CombineDayPhase; date: string | null; coach: number; total: number };

export interface ScorecardEvent {
  letter: EventLetter;
  boxes: ScoreBox[];
  /** B3a's letter patch state. */
  patch: PatchState;
  count: EventCount;
}

export interface SportTile {
  key: string;
  /** For links: /standings/{slug}. Never the key. */
  slug: string;
  rank: number;
  score: number | null;
  tier: RankTier;
  /** The athlete plays it now (athlete.plays[].sport). */
  plays: boolean;
  row: RankedSportRow;
}

export interface ScoreboardModel {
  /** B4's topSports(rows, 5): rank order; a tie at No. 5 gives six; [] while all results are equal (decision 15). */
  tiles: SportTile[];
  /** The catalogue's length ("top 5 of {total}", "All {total} sports"); null until known. Never hard-code 33. */
  total: number | null;
}

/** A stamp queued on the device (G1-C6's pending items, any shape with these fields). */
export type PendingValue = Pick<StampInput, 'measure' | 'value' | 'notation' | 'measuredOn'>;

export interface ScorecardInput {
  /** B3b's MeasuresStore list (GetAvailableMeasures with includeFacility: true). */
  measures: readonly Measure[];
  /** The current athlete's latest values (useCurrentAthlete().latest), Profile-sourced age and gender included. */
  latest: Record<string, LatestValue>;
  athlete: AthleteView | null;
  /** useCurrentAthlete().results: sharpness, profileWarnings, B4's ranked rows and total. */
  results?: AthleteResults | null;
  /** Stamps queued on this device for this athlete (G1-C6). */
  pending?: readonly PendingValue[];
  /** G5's status for this athlete; missing means NO_COMBINE_DAY. */
  combineDayStatus?: CombineDayStatus | null;
  /** The measure whose slip is open. */
  active?: string | null;
  /** The parent's local today. Only used to tell ageOutOfRange from the birth date before the results arrive. */
  today?: DateInput;
  /** The athlete is a guest's card on this device (G6-C3): Event S says "From {Name}’s card", not "profile". */
  guest?: boolean;
}

export interface ScorecardModel {
  /** Always the five events, S M A R T. */
  events: ScorecardEvent[];
  /** Every box in event and box order. */
  boxes: ScoreBox[];
  boxesByMeasure: Record<string, ScoreBox>;
  /** Event T's Combine Day phase, computed once. */
  combineDay: CombineDayPhaseInfo;
  /** B2's sharpness (results.sharpness), as given; null before the results arrive. */
  sharpness: number | null;
  /** Points of every non-facility box: the most home boxes can give ("home boxes: up to {homeMax}"). */
  homeMax: number;
  /** 100 − homeMax: what Combine Day adds. */
  facilityPoints: number;
  /** Stampable home boxes (S excluded) with nothing in them. */
  homeBoxesLeft: number;
  /** Stampable home boxes (S excluded) marked Not sure. */
  notSureCount: number;
  /**
   * Boxes holding a value: profile age and gender, stamped home values and coach values (notations don't count).
   * Standings' low-sharpness note: "Built from {filledCount} boxes."
   */
  filledCount: number;
  /** Timed-event boxes without a coach value. While > 0 the ranking gets "sharper after Combine Day". */
  facilityOpenCount: number;
  /** The three stampable home boxes (S excluded) with the most points; ties by event and box order. Measure names. */
  topMovers: string[];
  /** Any T box holds a coach value ("Sharpened by the timed events from Combine Day."). */
  anyCoachValue: boolean;
  board: ScoreboardModel;
}

type Entry = { value: string | null; notation: Notation | null; measuredOn: string | null; source: ValueSource | null; pending: boolean; hidden?: boolean };

/** The newest queued stamp per measure (later in the list wins a tie). */
function newestPending(pending: readonly PendingValue[]): Map<string, PendingValue> {
  const out = new Map<string, PendingValue>();
  for (const p of pending) {
    const prev = out.get(p.measure);
    if (!prev || p.measuredOn >= prev.measuredOn) out.set(p.measure, p);
  }
  return out;
}

function entryFor(latest: LatestValue | undefined, queued: PendingValue | undefined): Entry | null {
  // A queued stamp shows unless the saved value is from a later day.
  if (queued && (!latest || !latest.measuredOn || queued.measuredOn >= latest.measuredOn)) {
    return { value: queued.value ?? null, notation: queued.notation ?? null, measuredOn: queued.measuredOn, source: 'Home', pending: true };
  }
  if (!latest) return null;
  if (latest.hidden) return { value: null, notation: null, measuredOn: null, source: null, pending: false, hidden: true };
  if (latest.value === null && latest.notation === null) return null;
  return { value: latest.value, notation: latest.notation, measuredOn: latest.measuredOn, source: latest.source, pending: false };
}

function ageYears(athlete: AthleteView | null, value: string, today: DateInput | undefined): string {
  if (athlete?.age !== null && athlete?.age !== undefined) return String(athlete.age);
  if (athlete?.birthYear !== undefined && athlete.birthMonth !== undefined && today !== undefined) {
    return String(ageOn(athlete.birthYear, athlete.birthMonth, localDate(today)));
  }
  const n = Number.parseFloat(value);
  return Number.isFinite(n) ? String(Math.floor(n)) : value;
}

function displayFor(measure: Measure, value: string | null, athlete: AthleteView | null, today: DateInput | undefined): BoxDisplay | null {
  if (value === null || value === '') return null;
  if (measure.name === MEASURE.age) return { kind: 'number', text: ageYears(athlete, value, today), unit: measureUnit(measure.name) };
  if (measure.name === MEASURE.gender && (value === 'Male' || value === 'Female')) return { kind: 'gender', gender: value };
  if (measure.type === 'Number') return { kind: 'number', text: value, unit: measureUnit(measure.name) };
  return { kind: 'option', option: value };
}

function stateFor(measure: Measure, entry: Entry | null, phase: CombineDayPhase): BoxState {
  if (isProfileMeasure(measure.name)) return entry && entry.value !== null ? 'profile' : 'empty';
  if (entry?.hidden) return 'private';
  if (entry?.source === 'Coach') return 'coach';
  if (entry?.notation === 'NotSure') return 'notSure';
  if (entry?.notation === 'DidntTest') return 'didntTest';
  if (entry && entry.value !== null) return 'filled';
  if (measure.atFacility) return isWaitingPhase(phase) ? 'requested' : 'atFacility';
  return 'empty';
}

const DONE_STATES: readonly BoxState[] = ['profile', 'filled', 'notSure', 'didntTest', 'coach', 'private'];

/** Filled, profile-sourced, marked with a notation, stamped by a coach, or kept private on the shared link. */
export function isBoxDone(box: Pick<ScoreBox, 'state'>): boolean {
  return DONE_STATES.includes(box.state);
}

function patchFor(letter: EventLetter, boxes: ScoreBox[], phase: CombineDayPhase): PatchState {
  if (letter === 'T' && isWaitingPhase(phase) && !boxes.every((b) => b.state === 'coach')) return 'requested';
  const done = boxes.filter(isBoxDone).length;
  if (boxes.length > 0 && done === boxes.length) return 'earned';
  return done > 0 ? 'inProgress' : 'notStarted';
}

function countFor(letter: EventLetter, boxes: ScoreBox[], combineDay: CombineDayPhaseInfo, guest: boolean): EventCount {
  if (letter === 'S') return guest ? { kind: 'profile', guest: boxes.every((b) => b.state === 'profile') ? 'card' : 'waits' } : { kind: 'profile' };
  if (letter === 'T') {
    return { kind: 'timed', phase: combineDay.phase, date: combineDay.date, coach: boxes.filter((b) => b.state === 'coach').length, total: boxes.length };
  }
  return {
    kind: 'boxes',
    done: boxes.filter(isBoxDone).length,
    total: boxes.length,
    notSure: boxes.filter((b) => b.state === 'notSure').length,
    didntTest: boxes.filter((b) => b.state === 'didntTest').length,
  };
}

/** The sports the athlete plays now, by catalogue key. */
export function playedSportKeys(plays: readonly Play[] | undefined): Set<string> {
  return new Set((plays ?? []).map((p) => p.sport));
}

/** The band's tiles: B4's topSports(rows, n), each marked "Plays" when its key is in the athlete's plays. */
export function scoreboardTiles(rows: readonly RankedSportRow[], plays: readonly Play[] | undefined, n: number = TOP_SPORTS_COUNT): SportTile[] {
  const played = playedSportKeys(plays);
  return topSports([...rows], n).map((row) => ({
    key: row.key,
    slug: row.slug,
    rank: row.rank as number,
    score: row.score,
    tier: row.tier,
    plays: played.has(row.key),
    row,
  }));
}

/** The three (TOP_MOVERS_COUNT) stampable home boxes with the most points; ties keep event and box order. */
export function topMoversOf(boxes: readonly ScoreBox[], count: number = TOP_MOVERS_COUNT): string[] {
  return boxes
    .filter((b) => b.stampable && b.event !== 'S' && b.points > 0)
    .map((b, i) => ({ b, i }))
    .sort((x, y) => y.b.points - x.b.points || x.i - y.i)
    .slice(0, count)
    .map(({ b }) => b.measure);
}

function ageOutOfRange(input: ScorecardInput): boolean {
  if (input.results) return input.results.profileWarnings.includes('ageOutOfRange');
  const a = input.athlete;
  if (a?.birthYear === undefined || a.birthMonth === undefined || input.today === undefined) return false;
  return isAgeOutOfRange(a.birthYear, a.birthMonth, localDate(input.today));
}

export function buildScorecard(input: ScorecardInput): ScorecardModel {
  const { measures, latest, athlete, results = null, pending = [], combineDayStatus, active = null, today, guest = false } = input;
  const combineDay = combineDayPhase(combineDayStatus ?? NO_COMBINE_DAY, latest);
  const queued = newestPending(pending);
  const ageWarning = ageOutOfRange(input);
  const groups = groupByEvent(measures);

  const events: ScorecardEvent[] = EVENT_LETTERS.map((letter) => {
    const boxes = groups[letter].map((measure): ScoreBox => {
      const profile = isProfileMeasure(measure.name);
      const readOnly = !profile && !measure.atFacility && measure.availability === 'UserReadonly';
      const stampable = !profile && !measure.atFacility && !readOnly;
      const entry = entryFor(latest[measure.name], stampable ? queued.get(measure.name) : undefined);
      const state = stateFor(measure, entry, combineDay.phase);
      return {
        measure: measure.name,
        event: letter,
        state,
        points: measure.points ?? 0,
        display: state === 'notSure' || state === 'didntTest' ? null : displayFor(measure, entry?.value ?? null, athlete, today),
        value: entry?.value ?? null,
        notation: entry?.notation ?? null,
        measuredOn: entry?.measuredOn ?? null,
        source: entry?.source ?? null,
        atFacility: measure.atFacility,
        readOnly,
        stampable,
        combineDay: state === 'requested' ? combineDay : null,
        notUsedForRanking: measure.name === MEASURE.age && ageWarning,
        pending: entry?.pending ?? false,
        active: active === measure.name,
      };
    });
    return { letter, boxes, patch: patchFor(letter, boxes, combineDay.phase), count: countFor(letter, boxes, combineDay, guest) };
  });

  const boxes = events.flatMap((e) => e.boxes);
  const homeMax = boxes.filter((b) => !b.atFacility).reduce((sum, b) => sum + b.points, 0);
  const stampableHome = boxes.filter((b) => b.stampable && b.event !== 'S');

  return {
    events,
    boxes,
    boxesByMeasure: Object.fromEntries(boxes.map((b) => [b.measure, b])),
    combineDay,
    sharpness: results?.sharpness ?? null,
    homeMax,
    facilityPoints: Math.max(0, 100 - homeMax),
    homeBoxesLeft: stampableHome.filter((b) => b.state === 'empty').length,
    notSureCount: stampableHome.filter((b) => b.state === 'notSure').length,
    filledCount: boxes.filter((b) => b.state === 'profile' || b.state === 'filled' || b.state === 'coach' || b.state === 'private').length,
    facilityOpenCount: boxes.filter((b) => b.atFacility && b.state !== 'coach').length,
    topMovers: topMoversOf(boxes),
    anyCoachValue: boxes.some((b) => b.event === 'T' && b.state === 'coach'),
    board: { tiles: scoreboardTiles(results?.rows ?? [], athlete?.plays), total: results?.total ?? null },
  };
}
