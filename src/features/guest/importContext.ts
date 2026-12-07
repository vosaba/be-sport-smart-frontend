// What the guest-card import needs to know about the sign-up or sign-in that just happened (G6-C4): where the parent
// was going (`next`) and why (`intent`: add another child, request Combine Day, a Growth sample). It is kept in
// sessionStorage (`bss.guestImport`), so it survives the round trip to Google or GitHub, and it holds only an address
// of this app and one of three words: never a child's name.
import { safeNextPath } from '../../routing/returnPath';

import { type AccountIntent, toAccountIntent } from './guestLinks';

export interface ImportContext {
  next: string | null;
  intent: AccountIntent | null;
}

export const IMPORT_CONTEXT_KEY = 'bss.guestImport';
/** "Decide later" / a cancelled form: the import is not asked again until the next sign-in. */
export const IMPORT_DEFERRED_KEY = 'bss.guestImport.later';

const read = (key: string): string | null => {
  try {
    return sessionStorage.getItem(key);
  } catch {
    return null;
  }
};

const write = (key: string, value: string | null): void => {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, value);
  } catch {
    // Storage blocked: the import then uses its defaults (the scorecard).
  }
};

/** Keeps where the parent is going and why; also ends an earlier "decide later" (this is a new sign-in). */
export function rememberImportContext({ next, intent }: Partial<ImportContext>): void {
  write(IMPORT_CONTEXT_KEY, JSON.stringify({ next: safeNextPath(next ?? null), intent: intent ?? null }));
  write(IMPORT_DEFERRED_KEY, null);
}

/** The kept context (never throws; an unreadable one is an empty context). */
export function peekImportContext(): ImportContext {
  try {
    const raw = read(IMPORT_CONTEXT_KEY);
    const parsed = raw ? JSON.parse(raw) as { next?: unknown; intent?: unknown } : {};
    return {
      next: typeof parsed.next === 'string' ? safeNextPath(parsed.next) : null,
      intent: typeof parsed.intent === 'string' ? toAccountIntent(parsed.intent) : null,
    };
  } catch {
    return { next: null, intent: null };
  }
}

export function clearImportContext(): void {
  write(IMPORT_CONTEXT_KEY, null);
}

export const isImportDeferred = (): boolean => read(IMPORT_DEFERRED_KEY) === '1';
export const deferImport = (): void => write(IMPORT_DEFERRED_KEY, '1');
export const clearImportDeferred = (): void => write(IMPORT_DEFERRED_KEY, null);
