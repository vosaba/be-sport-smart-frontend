// The parent's account (G4-C1, G4-C2): name, password, a download of everything stored, and deleting it all.
// Typed from the generated schema (src/api/types.ts). Every call rejects with an AccountError, never an axios error,
// so the account section reads only the kind and its details.
import { isAxiosError } from 'axios';

import { command } from '../../api/client';
import type {
  AccountDataExport, AccountDto, ApiErrorBody, ChangePasswordRequest, DeleteAccountRequest, UpdateProfileRequest,
} from '../../api/types';

export interface Account {
  email: string;
  /** Null when the parent hasn't set one: the page shows the email instead. */
  displayName: string | null;
  /** False for accounts made by Google or GitHub sign-in: no password to change; delete asks for the email. */
  hasPassword: boolean;
  isAdmin: boolean;
}

/** How a password confirms a delete: the password, or (no password) the typed email. */
export type DeleteConfirmation = { password: string } | { confirmEmail: string };

export type AccountErrorKind =
  | 'passwordIncorrect' // PasswordIncorrect
  | 'tooManyTries' // TooManyTries (retryAfterSeconds)
  | 'noPassword' // NoPassword
  | 'emailMismatch' // EmailMismatch
  | 'adminAccount' // AdminAccount
  | 'displayNameInvalid' // DisplayNameInvalid (maxLength)
  | 'invalid' // any other 400 (Identity's password rules in `details`)
  | 'unauthorized' // 401, 403: signed out meanwhile
  | 'offline' // no answer
  | 'server'; // 5xx (DeleteAccountIncomplete included)

export interface AccountError extends Error {
  kind: AccountErrorKind;
  /** The server's code (`PasswordIncorrect`, `DeleteAccountIncomplete`…). */
  code?: string;
  /** Identity's messages for a refused new password (errorDetails). */
  details?: string[];
  retryAfterSeconds?: number;
  maxLength?: number;
}

const KIND_BY_CODE: Record<string, AccountErrorKind> = {
  PasswordIncorrect: 'passwordIncorrect',
  TooManyTries: 'tooManyTries',
  NoPassword: 'noPassword',
  EmailMismatch: 'emailMismatch',
  AdminAccount: 'adminAccount',
  DisplayNameInvalid: 'displayNameInvalid',
};

function accountError(kind: AccountErrorKind, extra: Partial<Omit<AccountError, 'kind'>> = {}): AccountError {
  const error = new Error(`Account call failed: ${kind}${extra.code ? ` (${extra.code})` : ''}`) as AccountError;
  error.name = 'AccountError';
  error.kind = kind;
  Object.assign(error, Object.fromEntries(Object.entries(extra).filter(([, v]) => v !== undefined)));
  return error;
}

export function isAccountError(error: unknown): error is AccountError {
  return error instanceof Error && error.name === 'AccountError' && typeof (error as AccountError).kind === 'string';
}

const positive = (value: unknown): number | undefined => {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : undefined;
};

/** Any failure of an account call → AccountError. */
export function toAccountError(error: unknown): AccountError {
  if (isAccountError(error)) return error;
  if (!isAxiosError(error)) return accountError('server');
  if (!error.response) return accountError('offline');
  const { status } = error.response;
  const body = (typeof error.response.data === 'object' && error.response.data ? error.response.data : {}) as ApiErrorBody;
  const code = body.errorCode || body.code || undefined;
  const data = body.errorData ?? {};
  if (status === 401 || status === 403) return accountError('unauthorized', { code });
  if (status >= 500) return accountError('server', { code });
  const kind = (code && KIND_BY_CODE[code]) || 'invalid';
  return accountError(kind, {
    code,
    details: Array.isArray(body.errorDetails) && body.errorDetails.length ? body.errorDetails : undefined,
    retryAfterSeconds: kind === 'tooManyTries' ? positive(data.retryAfterSeconds) : undefined,
    maxLength: kind === 'displayNameInvalid' ? positive(data.maxLength) : undefined,
  });
}

const toAccount = (dto: AccountDto): Account => ({
  email: dto.email ?? '',
  displayName: dto.displayName?.trim() ? dto.displayName : null,
  hasPassword: dto.hasPassword ?? true,
  isAdmin: dto.isAdmin ?? false,
});

async function call<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    throw toAccountError(error);
  }
}

export const accountService = {
  getAccount: (): Promise<Account> => call(async () => toAccount(await command<AccountDto>('identity/getAccount', {}))),

  /** The server trims the name; an empty one clears it. */
  updateProfile: (displayName: string): Promise<Account> =>
    call(async () => toAccount(await command<AccountDto>('identity/updateProfile', { displayName } satisfies UpdateProfileRequest))),

  /** 204. This device stays signed in; every other session ends. */
  changePassword: (currentPassword: string, newPassword: string): Promise<void> =>
    call(async () => { await command('identity/changePassword', { currentPassword, newPassword } satisfies ChangePasswordRequest); }),

  /** Everything stored about the parent and their athletes, as the server sends it. */
  exportMyData: (): Promise<AccountDataExport> => call(() => command<AccountDataExport>('identity/exportMyData', {})),

  /** 204: the account and every card are gone and this device is signed out. */
  deleteAccount: (confirmation: DeleteConfirmation): Promise<void> =>
    call(async () => { await command('identity/deleteAccount', confirmation satisfies DeleteAccountRequest); }),
};
