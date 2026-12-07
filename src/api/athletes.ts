// The athletes API (01-base B2) and its adapters onto the app's own types (src/domain/athlete.ts). Wire types come
// from the generated schema (src/api/types.ts). Every call rejects with a SaveError (src/api/errors.ts), so callers
// never see HTTP details.
import {
  type Athlete, type AthleteLatestSummary, type AthleteResults, EMPTY_METRICS, type Gender, type HistoryRow,
  type LatestValue, type MetricName, type Notation, type Play, type StampInput,
} from '../domain/athlete';
import { type AthleteColour, athleteColourNames } from '../theme/vh/tokens';

import { command } from './client';
import { toSaveError } from './errors';
import type {
  AthleteDto, AthleteLatestSummaryDto, AthletePlayDto, AthleteValuesResponse, CreateAthleteRequest, DeleteAthleteRequest,
  EvaluateAthleteRequest, EvaluateAthleteResponse, GetAthletesResponse, GetAthleteValuesRequest, HistoryValueDto,
  LatestValueDto, SaveAthleteValuesRequest, UpdateAthleteRequest,
} from './types';

/** Command routes: api/v1/athletes/<command>. */
export const athleteCommands = {
  getAthletes: 'athletes/getAthletes',
  createAthlete: 'athletes/createAthlete',
  updateAthlete: 'athletes/updateAthlete',
  deleteAthlete: 'athletes/deleteAthlete',
  getAthleteValues: 'athletes/getAthleteValues',
  saveAthleteValues: 'athletes/saveAthleteValues',
  evaluateAthlete: 'athletes/evaluateAthlete',
} as const;

/** The fields a parent edits (create also sends consentVersion). */
export interface AthleteInput {
  name: string;
  birthYear: number;
  birthMonth: number;
  gender: Gender;
  colour: AthleteColour;
  plays: Play[];
}

async function call<T>(path: string, body: object): Promise<T> {
  try {
    return await command<T>(path, body);
  } catch (error) {
    throw toSaveError(error);
  }
}

// The server validates gender, colour and notations against fixed lists; these only narrow the generated `string`.
export const asGender = (g: string | null | undefined): Gender => (g === 'Male' ? 'Male' : 'Female');
export const asColour = (c: string | null | undefined): AthleteColour =>
  (athleteColourNames as readonly string[]).includes(c ?? '') ? (c as AthleteColour) : 'blue';
export const asNotation = (n: string | null | undefined): Notation | null => (n === 'NotSure' || n === 'DidntTest' ? n : null);

export const toPlay = (p: AthletePlayDto): Play => ({ sport: p.sport ?? '', position: p.position ?? null });
const fromPlay = (p: Play): AthletePlayDto => ({ sport: p.sport, position: p.position ?? null });

const NO_LATEST: AthleteLatestSummary = { valuesCount: 0, notationsCount: 0, sharpness: 0, lastHeightOn: null, openCombineDayRequestOn: null };

function toLatestSummary(l: AthleteLatestSummaryDto | null | undefined): AthleteLatestSummary {
  if (!l) return NO_LATEST;
  return {
    valuesCount: l.valuesCount ?? 0,
    notationsCount: l.notationsCount ?? 0,
    sharpness: l.sharpness ?? 0,
    lastHeightOn: l.lastHeightOn ?? null,
    openCombineDayRequestOn: l.openCombineDayRequestOn ?? null,
  };
}

/** AthleteDto (+ GetAthletes' `latest`; create and update answer without it, so the previous one is kept). */
export function toAthlete(a: AthleteDto, latest?: AthleteLatestSummaryDto | null, previous?: Athlete): Athlete {
  return {
    id: a.id,
    name: a.name ?? '',
    birthYear: a.birthYear,
    birthMonth: a.birthMonth,
    gender: asGender(a.gender),
    colour: asColour(a.colour),
    plays: (a.plays ?? []).filter((p) => !!p.sport).map(toPlay),
    consentGivenAt: a.consentGivenAt ?? null,
    consentVersion: a.consentVersion ?? null,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt ?? null,
    latest: latest !== undefined ? toLatestSummary(latest) : previous?.latest ?? NO_LATEST,
  };
}

export function toLatest(values: LatestValueDto[] | null | undefined): Record<string, LatestValue> {
  const latest: Record<string, LatestValue> = {};
  for (const v of values ?? []) {
    if (!v.measure) continue;
    latest[v.measure] = {
      measure: v.measure,
      value: v.value ?? null,
      notation: asNotation(v.notation),
      measuredOn: v.measuredOn ?? null,
      source: v.source,
    };
  }
  return latest;
}

const toHistoryRow = (v: HistoryValueDto): HistoryRow => ({
  measure: v.measure ?? '',
  value: v.value ?? null,
  notation: asNotation(v.notation),
  measuredOn: v.measuredOn,
  source: v.source,
  createdAt: v.createdAt,
});

/** A formula result: a number, or null for the string "NaN" (or anything else that is not a finite number). */
const toNumber = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

/** EvaluateAthlete: raw sports kept as a list, metrics turned into a record of the three metrics. */
export function toResults(r: EvaluateAthleteResponse): AthleteResults {
  const metrics: Record<MetricName, number | null> = { ...EMPTY_METRICS };
  for (const m of r.metrics ?? []) {
    if (m.name && m.name in metrics) metrics[m.name as MetricName] = toNumber(m.result);
  }
  return {
    sports: (r.sports ?? []).filter((s) => !!s.name).map((s) => ({ name: s.name as string, result: toNumber(s.result) })),
    metrics,
    sharpness: r.sharpness ?? 0,
    profileWarnings: r.profileWarnings ?? [],
    rows: [],
    total: null,
  };
}

export interface AthleteList {
  remeasureAfterDays: number;
  athletes: Athlete[];
}

export const athletesApi = {
  async getAthletes(): Promise<AthleteList> {
    const r = await call<GetAthletesResponse>(athleteCommands.getAthletes, {});
    return {
      remeasureAfterDays: r.remeasureAfterDays,
      athletes: (r.athletes ?? []).filter((s) => !!s.athlete).map((s) => toAthlete(s.athlete as AthleteDto, s.latest)),
    };
  },

  async createAthlete(input: AthleteInput, consentVersion: string): Promise<Athlete> {
    const body: CreateAthleteRequest = { ...input, plays: input.plays.map(fromPlay), consentVersion };
    return toAthlete(await call<AthleteDto>(athleteCommands.createAthlete, body));
  },

  async updateAthlete(athleteId: string, input: AthleteInput, previous?: Athlete): Promise<Athlete> {
    const body: UpdateAthleteRequest = { athleteId, ...input, plays: input.plays.map(fromPlay) };
    return toAthlete(await call<AthleteDto>(athleteCommands.updateAthlete, body), undefined, previous);
  },

  /** Answers 204 with an empty body. */
  async deleteAthlete(athleteId: string, cancelOpenCombineDay = false): Promise<void> {
    const body: DeleteAthleteRequest = { athleteId, cancelOpenCombineDay };
    await call<unknown>(athleteCommands.deleteAthlete, body);
  },

  async getLatestValues(athleteId: string): Promise<Record<string, LatestValue>> {
    const body: GetAthleteValuesRequest = { athleteId, includeHistory: false };
    return toLatest((await call<AthleteValuesResponse>(athleteCommands.getAthleteValues, body)).latest);
  },

  async getHistory(athleteId: string): Promise<HistoryRow[]> {
    const body: GetAthleteValuesRequest = { athleteId, includeHistory: true };
    const r = await call<AthleteValuesResponse>(athleteCommands.getAthleteValues, body);
    return (r.history ?? []).map(toHistoryRow);
  },

  /** At most 40 values per call (B2). Answers the latest values. */
  async saveValues(athleteId: string, stamps: StampInput[]): Promise<Record<string, LatestValue>> {
    const body: SaveAthleteValuesRequest = {
      athleteId,
      values: stamps.map((s) => ({
        measure: s.measure,
        value: s.notation ? null : s.value ?? null,
        notation: s.notation ?? null,
        measuredOn: s.measuredOn,
      })),
    };
    return toLatest((await call<AthleteValuesResponse>(athleteCommands.saveAthleteValues, body)).latest);
  },

  async evaluate(athleteId: string): Promise<AthleteResults> {
    const body: EvaluateAthleteRequest = { athleteId };
    return toResults(await call<EvaluateAthleteResponse>(athleteCommands.evaluateAthlete, body));
  },
};

export type AthletesApi = typeof athletesApi;
