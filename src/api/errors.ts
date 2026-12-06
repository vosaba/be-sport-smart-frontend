// HTTP answers → SaveError kinds (01-base B3b item 5). Pages and G1's offline queue read only the kind, the code and
// retryAfterMs; they never read status codes.
import { isAxiosError } from 'axios';

import type { SaveError, SaveErrorKind } from '../domain/athlete';

import type { ApiErrorBody } from './athletes.types';

const SAVE_ERROR = Symbol.for('bss.saveError');

type SaveErrorExtra = Omit<SaveError, 'kind'>;

/** A SaveError that is also an Error (so stacks and `instanceof Error` work). */
export function saveError(kind: SaveErrorKind, extra: SaveErrorExtra = {}): SaveError & Error {
  const error = new Error(`Save failed: ${kind}${extra.code ? ` (${extra.code})` : ''}`) as SaveError & Error;
  error.name = 'SaveError';
  error.kind = kind;
  if (extra.code !== undefined) error.code = extra.code;
  if (extra.retryAfterMs !== undefined) error.retryAfterMs = extra.retryAfterMs;
  if (extra.data !== undefined) error.data = extra.data;
  Object.defineProperty(error, SAVE_ERROR, { value: true });
  return error;
}

export function isSaveError(error: unknown): error is SaveError {
  return typeof error === 'object' && error !== null && (error as Record<symbol, unknown>)[SAVE_ERROR] === true;
}

/** The server's error code and errorData (01-base B2: today's body plus `errorData`). */
export function readApiError(error: unknown): { status?: number; code?: string; data?: Record<string, unknown> } {
  if (!isAxiosError(error) || !error.response) return {};
  const body = (error.response.data ?? {}) as ApiErrorBody;
  const code = typeof body === 'object' ? body.errorCode ?? body.code : undefined;
  const data = typeof body === 'object' && body.errorData ? body.errorData : undefined;
  return { status: error.response.status, code: code || undefined, data };
}

/** Retry-After as milliseconds: seconds, or an HTTP date. */
export function retryAfterMs(header: unknown, nowMs: number = Date.now()): number | undefined {
  if (typeof header !== 'string' || header.trim() === '') return undefined;
  const seconds = Number(header);
  if (Number.isFinite(seconds)) return Math.max(0, Math.round(seconds * 1000));
  const date = Date.parse(header);
  return Number.isNaN(date) ? undefined : Math.max(0, date - nowMs);
}

function kindForStatus(status: number): SaveErrorKind {
  if (status === 408) return 'offline';
  if (status === 401 || status === 403) return 'unauthorized';
  if (status === 404) return 'notFound';
  if (status === 429) return 'rateLimited';
  if (status === 400 || status === 409 || status === 422) return 'invalid';
  return 'server';
}

/**
 * Maps any failure of an API call to a SaveError:
 * no response (network error, timeout) or 408 → offline · 401, 403 → unauthorized · 404 → notFound ·
 * 429 → rateLimited (+ retryAfterMs) · 400, 409, 422 → invalid · 5xx and anything else → server.
 * The server's error code and errorData ride along as `code` and `data`.
 */
export function toSaveError(error: unknown): SaveError & Error {
  if (isSaveError(error)) return error as SaveError & Error;
  if (!isAxiosError(error)) return saveError('server');
  if (!error.response) return saveError('offline');

  const { status, headers } = error.response;
  const kind = kindForStatus(status);
  const { code, data } = readApiError(error);
  const extra: SaveErrorExtra = {};
  if (code) extra.code = code;
  if (data) extra.data = data;
  if (kind === 'rateLimited') {
    const header = (headers as Record<string, unknown> | undefined)?.['retry-after'];
    const ms = retryAfterMs(header);
    if (ms !== undefined) extra.retryAfterMs = ms;
  }
  return saveError(kind, extra);
}
