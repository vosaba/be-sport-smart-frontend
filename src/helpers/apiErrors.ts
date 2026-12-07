// Server errors in a short line (G6-C7). One map from the server's error `code` to a short message, filled from
// `errorData` where a message needs a value (01-base B2 error details), and one message per kind for everything
// else. The server's own text (errorMessage, detail, errorDetails) is never shown, and for a 5xx nothing the server
// sent is shown at all, except the two 5xx codes the app words itself (CatalogNotReady, DeleteAccountIncomplete).
// Callers keep their last results; this only words the failure. Every message is i18n (`apiErrors.*`).
//
// Pages with their own wording for a code keep it (the Scorecard's slip, G4's athlete form and account dialogs: they
// name the field); this map is the shared fallback and what every other page uses.
import { isAxiosError } from 'axios';

import { isSaveError, toSaveError } from '../api/errors';
import type { SaveError, SaveErrorKind } from '../domain/athlete';
import { isIsoDate, shortDateYear } from '../domain/dates';
import { measureUnit } from '../domain/measures';
import type { Translate } from '../features/scorecard/translate';

type Data = Record<string, unknown>;

/** A code's message: the i18n key under `apiErrors.codes.`, and its values from errorData (null: use `plain`). */
interface CodeMessage {
  key: string;
  values?: (data: Data, retryAfterMs?: number) => Record<string, string> | null;
  /** The key to use when `values` finds nothing to fill in. */
  plain?: string;
}

const str = (data: Data, key: string): string | undefined => {
  const v = data[key];
  if (typeof v === 'number' && Number.isFinite(v)) return String(v);
  return typeof v === 'string' && v.trim() !== '' && v.length <= 40 ? v.trim() : undefined;
};
const num = (data: Data, key: string): string | undefined => {
  const v = str(data, key);
  return v !== undefined && /^\d{1,6}$/.test(v) ? v : undefined;
};
const date = (data: Data, key: string): string | undefined => {
  const v = data[key];
  if (!isIsoDate(v)) return undefined;
  try {
    return shortDateYear(v);
  } catch {
    return undefined;
  }
};
/** All the named values, or null when one is missing. */
function all(pairs: Record<string, string | undefined>): Record<string, string> | null {
  return Object.values(pairs).every((v) => v !== undefined) ? (pairs as Record<string, string>) : null;
}

/**
 * Every error code the backend sends (01-base B2, G4, G5, G6), with its short message. Keys are the codes as sent;
 * values come only from errorData, never from the server's text.
 */
export const API_ERROR_CODES: Readonly<Record<string, CodeMessage>> = {
  // Generic (OperationErrorCodes).
  InvalidRequest: { key: 'invalid' },
  InvalidOperation: { key: 'invalidOperation' },
  Conflict: { key: 'conflict' },
  Forbidden: { key: 'forbidden' },
  InternalError: { key: 'server' },
  // Rate limits: the 429 policy (RateLimited) and the account lockout (TooManyTries).
  RateLimited: { key: 'rateLimitedIn', values: retryValues, plain: 'rateLimited' },
  TooManyTries: { key: 'tooManyTriesIn', values: retryValues, plain: 'tooManyTries' },
  // The sport catalogue isn't built yet (503, the first seconds after a start).
  CatalogNotReady: { key: 'catalogNotReady' },
  // Athletes (B2, G4).
  NameInvalid: { key: 'nameInvalidMax', values: (d) => all({ max: num(d, 'maxLength') }), plain: 'nameInvalid' },
  BirthDateInvalid: { key: 'birthDateInvalidRange', values: (d) => all({ min: num(d, 'minYear'), max: num(d, 'maxYear') }), plain: 'birthDateInvalid' },
  BirthDateInFuture: { key: 'birthDateInFuture' },
  AgeOutOfRange: { key: 'ageOutOfRangeBetween', values: (d) => all({ min: num(d, 'minAge'), max: num(d, 'maxAge') }), plain: 'ageOutOfRange' },
  GenderInvalid: { key: 'genderInvalid' },
  ColourInvalid: { key: 'colourInvalid' },
  PlaysInvalid: { key: 'playsInvalid' },
  ConsentRequired: { key: 'consentRequired' },
  AthleteLimitReached: { key: 'athleteLimitReachedMax', values: (d) => all({ limit: num(d, 'limit') }), plain: 'athleteLimitReached' },
  // Scorecard values (B2, G1).
  TooManyValues: { key: 'tooManyValues' },
  UnknownMeasure: { key: 'unknownMeasure' },
  FacilityMeasure: { key: 'facilityMeasure' },
  ReadonlyMeasure: { key: 'readonlyMeasure' },
  ProfileMeasure: { key: 'profileMeasure' },
  ValueInvalid: { key: 'valueInvalidRange', values: (d) => all({ min: str(d, 'min'), max: str(d, 'max') }), plain: 'valueInvalid' },
  NotationInvalid: { key: 'valueInvalid' },
  ValueAndNotation: { key: 'valueAndNotation' },
  MeasuredOnInvalid: { key: 'measuredOnInvalidRange', values: (d) => all({ earliest: date(d, 'earliest'), latest: date(d, 'latest') }), plain: 'measuredOnInvalid' },
  DuplicateValue: { key: 'duplicateValue' },
  // Shared link (G6-C5).
  ShareLinkActive: { key: 'shareLinkActive' },
  // Combine Day (G5).
  CombineDayOpen: { key: 'combineDayOpenOn', values: (d) => all({ date: date(d, 'requestedOn') }), plain: 'combineDayOpen' },
  CombineDayAthletesInvalid: { key: 'combineDayAthletesBetween', values: (d) => all({ min: num(d, 'min'), max: num(d, 'max') }), plain: 'combineDayAthletes' },
  ZipInvalid: { key: 'zipInvalid' },
  PreferredDaysInvalid: { key: 'preferredDaysInvalid' },
  PhoneInvalid: { key: 'phoneInvalid' },
  CombineDayAlreadyRequested: { key: 'combineDayAlreadyRequestedOn', values: (d) => all({ date: date(d, 'requestedOn') }), plain: 'combineDayAlreadyRequested' },
  CombineDayRequestLimit: { key: 'combineDayRequestLimitIn', values: (d) => all({ max: num(d, 'max'), hours: num(d, 'hours') }), plain: 'combineDayRequestLimit' },
  CombineDayTooLate: { key: 'combineDayTooLate' },
  TicketNotOpen: { key: 'ticketNotOpen' },
  CancelReasonInvalid: { key: 'cancelReasonInvalid' },
  // Combine Day, staff side (G5-C6, G5-C7). A "reason" in errorData picks the line (the `unit` suffix); a value fills in
  // from errorData only, so a measure's range reads "Between 6 and 30 sec".
  TicketNotBooked: { key: 'ticketNotBooked' },
  CombineDayAthleteRemoved: { key: 'combineDayAthleteRemoved' },
  CombineDayResultsChanged: { key: 'combineDayResultsChanged' },
  CombineDayResultsInvalid: { key: 'combineDayResultsInvalid', values: resultsInvalidValues, plain: 'combineDayResultsInvalid' },
  CombineDayMeasuredOnInvalid: { key: 'combineDayMeasuredOnInvalid', values: measuredOnInvalidValues, plain: 'combineDayMeasuredOnInvalid' },
  CombineDayDateInvalid: { key: 'combineDayDateInvalidToday', values: (d) => all({ today: date(d, 'today') }), plain: 'combineDayDateInvalid' },
  CombineDayStartTimeInvalid: { key: 'combineDayStartTimeInvalid' },
  TimeZoneUnknown: { key: 'timeZoneUnknown' },
  CombineDayPlaceInvalid: { key: 'combineDayPlaceInvalidMax', values: (d) => all({ max: num(d, 'maxLength') }), plain: 'combineDayPlaceInvalid' },
  StaffNoteInvalid: { key: 'staffNoteInvalidMax', values: (d) => all({ max: num(d, 'maxLength') }), plain: 'staffNoteInvalid' },
  CombineDayFilterInvalid: { key: 'invalid' },
  // Notifications and email (G5).
  UnsubscribeLinkInvalid: { key: 'unsubscribeLinkInvalid' },
  TooManyNotificationIds: { key: 'invalid' },
  // Account and password (G4, G6-C1).
  PasswordIncorrect: { key: 'passwordIncorrect' },
  NoPassword: { key: 'noPassword' },
  EmailMismatch: { key: 'emailMismatch' },
  AdminAccount: { key: 'adminAccount' },
  DisplayNameInvalid: { key: 'displayNameInvalidMax', values: (d) => all({ max: num(d, 'maxLength') }), plain: 'displayNameInvalid' },
  DeleteAccountIncomplete: { key: 'deleteAccountIncomplete' },
  ResetLinkInvalid: { key: 'resetLinkInvalid' },
};

const RESULTS_REASONS = new Set(['Count', 'Duplicate', 'NotFacility', 'Missing', 'ValueAndNotation', 'Notation', 'Value']);
const MEASURED_ON_REASONS = new Set(['Format', 'BeforeVisit', 'Future', 'Locked', 'OtherTicket']);

/** CombineDayResultsInvalid: one line per reason; Value says the range when the server sent it. */
function resultsInvalidValues(data: Data): Record<string, string> | null {
  const reason = str(data, 'reason');
  if (!reason || !RESULTS_REASONS.has(reason)) return null;
  if (reason !== 'Value') return { unit: reason };
  const min = str(data, 'min');
  const max = str(data, 'max');
  return min !== undefined && max !== undefined
    ? { unit: 'ValueRange', min, max, measureUnit: measureUnit(str(data, 'measure') ?? '') }
    : { unit: reason };
}

/** CombineDayMeasuredOnInvalid: one line per reason, with the day it names. */
function measuredOnInvalidValues(data: Data): Record<string, string> | null {
  const reason = str(data, 'reason');
  if (!reason || !MEASURED_ON_REASONS.has(reason)) return null;
  if (reason === 'Format') return { unit: reason };
  const named: Record<string, string | undefined> = {
    BeforeVisit: date(data, 'earliest'), Future: date(data, 'latest'), Locked: date(data, 'measuredOn'), OtherTicket: date(data, 'measuredOn'),
  };
  const day = named[reason];
  return day ? { unit: reason, day } : null;
}

/** 5xx codes the app words itself; every other 5xx is the short server message. */
const SERVER_CODES_WORDED = new Set(['CatalogNotReady', 'DeleteAccountIncomplete']);

function retryValues(data: Data, retryAfterMs?: number): Record<string, string> | null {
  const seconds = num(data, 'retryAfterSeconds') ?? (retryAfterMs !== undefined ? String(Math.ceil(retryAfterMs / 1000)) : undefined);
  if (seconds === undefined) return null;
  const s = Number(seconds);
  return s <= 90 ? { count: String(Math.max(1, s)), unit: 'seconds' } : { count: String(Math.ceil(s / 60)), unit: 'minutes' };
}

/** The kind's own message key (no code, or a code the map doesn't know). */
const KIND_KEY: Record<SaveErrorKind, string> = {
  offline: 'offline',
  server: 'server',
  unauthorized: 'unauthorized',
  rateLimited: 'rateLimited',
  invalid: 'invalid',
  notFound: 'notFound',
  readOnly: 'readOnly',
};

export interface ApiErrorParts {
  kind: SaveErrorKind;
  code?: string;
  data: Data;
  retryAfterMs?: number;
}

/**
 * Any failure (axios error, SaveError, anything thrown) as kind, code and errorData; never the server's text. A 403
 * is "this account can't do that" (code Forbidden), not a sign-out: only a 401 is.
 */
export function apiErrorParts(error: unknown): ApiErrorParts {
  if (isAxiosError(error) && error.response?.status === 403) {
    const e = toSaveError(error);
    return { kind: 'invalid', code: e.code ?? 'Forbidden', data: (e.data ?? {}) as Data };
  }
  const e: SaveError = isSaveError(error) ? error : toSaveError(error);
  return { kind: e.kind, code: e.code, data: (e.data ?? {}) as Data, retryAfterMs: e.retryAfterMs };
}

/** The i18n key (under `apiErrors.`) and its values for a failure. */
export function apiErrorMessageKey(error: unknown): { key: string; values: Record<string, string> } {
  const { kind, code, data, retryAfterMs } = apiErrorParts(error);
  if (kind === 'offline' || kind === 'unauthorized' || kind === 'readOnly') return { key: KIND_KEY[kind], values: {} };
  if (kind === 'server' && !(code && SERVER_CODES_WORDED.has(code))) return { key: 'server', values: {} };
  let entry = code ? API_ERROR_CODES[code] : undefined;
  if (!entry && kind === 'rateLimited') entry = API_ERROR_CODES.RateLimited;
  if (!entry) return { key: KIND_KEY[kind], values: {} };
  if (!entry.values) return { key: entry.key, values: {} };
  const values = entry.values(data, retryAfterMs);
  if (!values) return { key: entry.plain ?? entry.key, values: {} };
  const { unit, ...rest } = values;
  return { key: unit ? `${entry.key}_${unit}` : entry.key, values: rest };
}

/** The short message for any failed API call: the code's message, else the kind's. */
export function apiErrorMessage(error: unknown, t: Translate): string {
  const { key, values } = apiErrorMessageKey(error);
  return t(`apiErrors.${key}`, values);
}

/** True when the failure is "no connection": the announcer strip already says so. */
export const isOfflineError = (error: unknown): boolean => apiErrorParts(error).kind === 'offline';

/** True when the failure is a 401 (or 403): the announcer strip or the sign-in page handles a 401. */
export const isSignedOutError = (error: unknown): boolean => apiErrorParts(error).kind === 'unauthorized';
