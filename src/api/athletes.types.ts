// =====================================================================================================================
// HAND-WRITTEN from 01-base B2 (scope version 3, 2026-12-05), while the backend's athletes API is being built.
// Replaced by generated types (src/api/schema.ts, `npm run api:types`) in phase 2: delete this file then, and fix
// the adapters in src/api/athletes.ts, src/api/core.ts and src/api/identity.ts. Nothing outside src/api imports it.
// =====================================================================================================================
import type { components } from './schema';

type Schemas = components['schemas'];

export type ApiGender = 'Male' | 'Female';
export type ApiAthleteColour = 'blue' | 'red' | 'green' | 'purple' | 'orange' | 'teal';
export type ApiNotation = 'NotSure' | 'DidntTest';
export type ApiValueSource = 'Home' | 'Coach' | 'Profile';

/** Command routes (the existing convention: api/v1/<module>/<command>, module Bss.Athletes → "athletes"). */
export const athleteCommands = {
  getAthletes: 'athletes/getAthletes',
  createAthlete: 'athletes/createAthlete',
  updateAthlete: 'athletes/updateAthlete',
  deleteAthlete: 'athletes/deleteAthlete',
  getAthleteValues: 'athletes/getAthleteValues',
  saveAthleteValues: 'athletes/saveAthleteValues',
  evaluateAthlete: 'athletes/evaluateAthlete',
} as const;

export interface ApiPlay {
  sport: string;
  position?: string | null;
}

export interface ApiAthlete {
  id: string;
  name: string;
  birthYear: number;
  birthMonth: number;
  gender: ApiGender;
  colour: ApiAthleteColour;
  plays: ApiPlay[];
  consentGivenAt: string | null;
  consentVersion?: string | null;
  createdAt: string;
  updatedAt?: string | null;
}

export interface ApiAthleteLatest {
  valuesCount: number;
  sharpness: number;
  lastHeightOn: string | null;
  openCombineDayRequestOn: string | null;
}

export interface ApiAthleteWithLatest extends ApiAthlete {
  latest: ApiAthleteLatest;
}

export interface GetAthletesResponse {
  remeasureAfterDays: number;
  athletes: ApiAthleteWithLatest[];
}

export interface CreateAthleteRequest {
  name: string;
  birthYear: number;
  birthMonth: number;
  gender: ApiGender;
  colour: ApiAthleteColour;
  plays: ApiPlay[];
  consentVersion: string;
}

export interface UpdateAthleteRequest extends Omit<CreateAthleteRequest, 'consentVersion'> {
  athleteId: string;
}

/** Create and Update answer the athlete (GetAthletes' `latest` may be absent). */
export type AthleteResponse = ApiAthlete & { latest?: ApiAthleteLatest };

export interface DeleteAthleteRequest {
  athleteId: string;
  cancelOpenCombineDay?: boolean;
}

export interface GetAthleteValuesRequest {
  athleteId: string;
  includeHistory?: boolean;
}

export interface ApiLatestValue {
  measure: string;
  value: string | null;
  notation: ApiNotation | null;
  measuredOn: string | null;
  source: ApiValueSource;
}

export interface ApiHistoryValue {
  measure: string;
  value: string | null;
  notation: ApiNotation | null;
  measuredOn: string;
  source: 'Home' | 'Coach';
  createdAt: string;
}

export interface GetAthleteValuesResponse {
  latest: ApiLatestValue[];
  history?: ApiHistoryValue[] | null;
}

export interface SaveAthleteValuesRequest {
  athleteId: string;
  values: { measure: string; value?: string; notation?: ApiNotation; measuredOn: string }[];
}

/** SaveAthleteValues answers the latest values. */
export type SaveAthleteValuesResponse = GetAthleteValuesResponse;

export interface EvaluateAthleteRequest {
  athleteId: string;
}

export interface EvaluateAthleteResponse {
  sports: Schemas['ComputationResultDto'][];
  metrics: Schemas['ComputationResultDto'][];
  sharpness: number;
  profileWarnings?: string[] | null;
}

// --- B2's additions to existing commands ---------------------------------------------------------------------------

/** GetUserInfo gains userId (keys per-parent localStorage). */
export type UserInfoWithId = Schemas['UserInfo'] & { userId?: string | null };

/** GetAvailableMeasures gains includeFacility (default false). */
export interface GetAvailableMeasuresRequest {
  includeFacility?: boolean;
}

/** Each measure gains atFacility and points (whole numbers adding up to 100). */
export type AvailableMeasureWithPoints = Schemas['AvailableMeasureDto'] & { atFacility?: boolean; points?: number | null };

/** Today's error body plus B2's machine-readable errorData. The frontend reads only the code and errorData. */
export interface ApiErrorBody {
  errorCode?: string;
  /** Some texts call the field `code`; read both until phase 2 settles it. */
  code?: string;
  errorMessage?: string;
  errorDetails?: string[];
  detail?: string;
  errorData?: Record<string, unknown> | null;
}
