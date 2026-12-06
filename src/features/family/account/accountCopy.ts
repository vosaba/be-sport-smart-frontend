// The account section's copy rules (G4-C7). Pure: pass the static `t`.
import { isoDate } from '../../../domain/dates';
import type { AccountError } from '../../../services/account-service/AccountService';
import type { Translate } from '../../scorecard/translate';

/** The message for a refused or failed account call, shown inline in the card or dialog. */
export function accountErrorText(error: AccountError, t: Translate): string {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.account.errors.${key}`, options);
  switch (error.kind) {
    case 'passwordIncorrect': return k('passwordIncorrect');
    case 'tooManyTries':
      return error.retryAfterSeconds ? k('tooManyTriesIn', { count: Math.ceil(error.retryAfterSeconds / 60) }) : k('tooManyTries');
    case 'noPassword': return t('family.account.profile.noPassword');
    case 'emailMismatch': return k('emailMismatch');
    case 'adminAccount': return k('adminAccount');
    case 'displayNameInvalid': return k('nameTooLong', { max: error.maxLength ?? 60 });
    case 'invalid': return error.details?.length ? t('family.account.password.rules') : k('invalid');
    case 'unauthorized': return k('unauthorized');
    case 'offline': return k('offline');
    default: return k('server');
  }
}

/** Every athlete's name, for the delete dialog: "Mia", "Mia and Ava", "Leo, Mia and Ava". */
export function allNames(names: readonly string[], t: Translate): string {
  if (names.length <= 1) return names[0] ?? '';
  return t('family.page.namesList', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] });
}

/** The download's file name: the parent's local date, never a name (`be-sport-smart-data-2026-12-05.json`). */
export const exportFileName = (today: Date): string => `be-sport-smart-data-${isoDate(today)}.json`;

/** Saves JSON as a file through the browser's download. */
export function saveJsonFile(data: unknown, fileName: string): void {
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.rel = 'noopener';
  link.style.display = 'none';
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
