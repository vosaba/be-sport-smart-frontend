// The athletes API (01-base B2) and its adapters onto the app's own types (src/domain/athlete.ts). Every call
// rejects with a SaveError (src/api/errors.ts), so callers never see HTTP details.
import {
  type Athlete, type AthleteResults, EMPTY_METRICS, type Gender, type HistoryRow, type LatestValue, type MetricName,
  type Play, type StampInput,
} from '../domain/athlete';
import type { AthleteColour } from '../theme/vh/tokens';

import {
  type ApiAthleteWithLatest, type ApiHistoryValue, type ApiLatestValue, type ApiPlay, athleteCommands,
  type AthleteResponse, type CreateAthleteRequest, type DeleteAthleteRequest, type EvaluateAthleteRequest,
  type EvaluateAthleteResponse, type GetAthletesResponse, type GetAthleteValuesRequest, type GetAthleteValuesResponse,
  type SaveAthleteValuesRequest, type SaveAthleteValuesResponse, type UpdateAthleteRequest,
} from './athletes.types';
import { command } from './client';
import { toSaveError } from './errors';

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

const toPlay = (p: ApiPlay): Play => ({ sport: p.sport, position: p.position ?? null });
const fromPlay = (p: Play): ApiPlay => (p.position ? { sport: p.sport, position: p.position } : { sport: p.sport });

export function toAthlete(a: AthleteResponse | ApiAthleteWithLatest, previous?: Athlete): Athlete {
  return {
    id: a.id,
    name: a.name,
    birthYear: a.birthYear,
    birthMonth: a.birthMonth,
    gender: a.gender,
    colour: a.colour,
    plays: (a.plays ?? []).map(toPlay),
    consentGivenAt: a.consentGivenAt ?? null,
    createdAt: a.createdAt,
    updatedAt: a.updatedAt ?? null,
    latest: a.latest
      ? {
        valuesCount: a.latest.valuesCount ?? 0,
        sharpness: a.latest.sharpness ?? 0,
        lastHeightOn: a.latest.lastHeightOn ?? null,
        openCombineDayRequestOn: a.latest.openCombineDayRequestOn ?? null,
      }
      : previous?.latest ?? { valuesCount: 0, sharpness: 0, lastHeightOn: null, openCombineDayRequestOn: null },
  };
}

export function toLatest(values: ApiLatestValue[] | null | undefined): Record<string, LatestValue> {
  const latest: Record<string, LatestValue> = {};
  for (const v of values ?? []) {
    latest[v.measure] = {
      measure: v.measure,
      value: v.value ?? null,
      notation: v.notation ?? null,
      measuredOn: v.measuredOn ?? null,
      source: v.source,
    };
  }
  return latest;
}

const toHistoryRow = (v: ApiHistoryValue): HistoryRow => ({
  measure: v.measure,
  value: v.value ?? null,
  notation: v.notation ?? null,
  measuredOn: v.measuredOn,
  source: v.source,
  createdAt: v.createdAt,
});

const toNumber = (value: unknown): number | null => {
  const n = typeof value === 'string' ? Number(value) : value;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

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
    return { remeasureAfterDays: r.remeasureAfterDays, athletes: (r.athletes ?? []).map((a) => toAthlete(a)) };
  },

  async createAthlete(input: AthleteInput, consentVersion: string): Promise<Athlete> {
    const body: CreateAthleteRequest = { ...input, plays: input.plays.map(fromPlay), consentVersion };
    return toAthlete(await call<AthleteResponse>(athleteCommands.createAthlete, body));
  },

  async updateAthlete(athleteId: string, input: AthleteInput, previous?: Athlete): Promise<Athlete> {
    const body: UpdateAthleteRequest = { athleteId, ...input, plays: input.plays.map(fromPlay) };
    return toAthlete(await call<AthleteResponse>(athleteCommands.updateAthlete, body), previous);
  },

  async deleteAthlete(athleteId: string, cancelOpenCombineDay = false): Promise<void> {
    const body: DeleteAthleteRequest = { athleteId, cancelOpenCombineDay };
    await call<unknown>(athleteCommands.deleteAthlete, body);
  },

  async getLatestValues(athleteId: string): Promise<Record<string, LatestValue>> {
    const body: GetAthleteValuesRequest = { athleteId, includeHistory: false };
    return toLatest((await call<GetAthleteValuesResponse>(athleteCommands.getAthleteValues, body)).latest);
  },

  async getHistory(athleteId: string): Promise<HistoryRow[]> {
    const body: GetAthleteValuesRequest = { athleteId, includeHistory: true };
    const r = await call<GetAthleteValuesResponse>(athleteCommands.getAthleteValues, body);
    return (r.history ?? []).map(toHistoryRow);
  },

  async saveValues(athleteId: string, stamps: StampInput[]): Promise<Record<string, LatestValue>> {
    const body: SaveAthleteValuesRequest = {
      athleteId,
      values: stamps.map((s) => ({
        measure: s.measure,
        ...(s.notation ? { notation: s.notation } : { value: s.value }),
        measuredOn: s.measuredOn,
      })),
    };
    return toLatest((await call<SaveAthleteValuesResponse>(athleteCommands.saveAthleteValues, body)).latest);
  },

  async evaluate(athleteId: string): Promise<AthleteResults> {
    const body: EvaluateAthleteRequest = { athleteId };
    return toResults(await call<EvaluateAthleteResponse>(athleteCommands.evaluateAthlete, body));
  },
};

export type AthletesApi = typeof athletesApi;
