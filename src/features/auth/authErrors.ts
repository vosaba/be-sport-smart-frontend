// Every failure of a way-in call → an AuthError the forms read (G6-C2). The pages never read status codes or the
// server's text: the server's wording (e.g. "Invalid email or password.") is never shown.
import { isAxiosError } from 'axios';

import { readApiError, retryAfterMs } from '../../api/errors';
import type { ApiErrorBody } from '../../api/types';

export type AuthErrorKind =
  | 'wrongPair' //     sign-in: 401
  | 'tooManyTries' //  429 (rate limit; retryAfterSeconds when the server says)
  | 'emailUsed' //     sign-up: the address (or user name, which is the address) is taken
  | 'linkInvalid' //   reset: ResetLinkInvalid
  | 'invalid' //       any other 400 (Identity's password rules in `details`)
  | 'offline' //       no answer
  | 'server'; //       5xx and anything else

export interface AuthError extends Error {
  kind: AuthErrorKind;
  code?: string;
  /** Identity's messages for a refused password (errorDetails). */
  details?: string[];
  retryAfterSeconds?: number;
  /** The failed call itself, for the shared wording of src/helpers/apiErrors.ts (G6-C7). */
  source?: unknown;
}

function authError(kind: AuthErrorKind, extra: Partial<Omit<AuthError, 'kind'>> = {}): AuthError {
  const error = new Error(`Auth call failed: ${kind}${extra.code ? ` (${extra.code})` : ''}`) as AuthError;
  error.name = 'AuthError';
  error.kind = kind;
  Object.assign(error, Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)));
  return error;
}

export function isAuthError(error: unknown): error is AuthError {
  return error instanceof Error && error.name === 'AuthError' && typeof (error as AuthError).kind === 'string';
}

// Identity's duplicate codes. Sign-up (G6-C2: "Backend: none") sends only the descriptions today ("Username 'x' is
// already taken." / "Email 'x' is already taken."), so the text is the fallback until the backend adds the codes.
const DUPLICATE_CODES = ['DuplicateEmail', 'DuplicateUserName'];
const ALREADY_TAKEN = /already (taken|used|in use|exists)/i;

const isDuplicate = (code: string | undefined, body: ApiErrorBody): boolean =>
  (code !== undefined && DUPLICATE_CODES.includes(code)) ||
  (body.errorDetails ?? []).some((d) => DUPLICATE_CODES.some((c) => d.includes(c)) || ALREADY_TAKEN.test(d)) ||
  (typeof body.detail === 'string' && ALREADY_TAKEN.test(body.detail));

/** Any failure of a sign-in, sign-up or reset call → AuthError. */
export function toAuthError(error: unknown): AuthError {
  if (isAuthError(error)) return error;
  const made = toKind(error);
  made.source = error;
  return made;
}

function toKind(error: unknown): AuthError {
  if (!isAxiosError(error)) return authError('server');
  if (!error.response) return authError('offline');
  const { status, headers } = error.response;
  const { code } = readApiError(error);
  const body = (typeof error.response.data === 'object' && error.response.data ? error.response.data : {}) as ApiErrorBody;
  if (status === 429) {
    const ms = retryAfterMs((headers as Record<string, unknown> | undefined)?.['retry-after']);
    return authError('tooManyTries', { code, retryAfterSeconds: ms === undefined ? undefined : Math.max(1, Math.ceil(ms / 1000)) });
  }
  if (status === 401 || status === 403) return authError('wrongPair', { code });
  if (status >= 500) return authError('server', { code });
  if (code === 'ResetLinkInvalid') return authError('linkInvalid', { code });
  if (code === 'RateLimited') return authError('tooManyTries', { code });
  if (isDuplicate(code, body)) return authError('emailUsed', { code });
  return authError('invalid', {
    code,
    details: Array.isArray(body.errorDetails) && body.errorDetails.length ? body.errorDetails : undefined,
  });
}
