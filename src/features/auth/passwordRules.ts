// Identity's default password rules (01-base; G6-C2 "Create account"): 6 or more characters with a capital, a small
// letter, a number and a symbol. The server stays the judge; this only draws the live checklist and stops an obviously
// short password before a round trip.

export type PasswordRule = 'length' | 'upper' | 'lower' | 'digit' | 'symbol';

export const PASSWORD_RULES: readonly PasswordRule[] = ['length', 'upper', 'lower', 'digit', 'symbol'];

export const MIN_PASSWORD_LENGTH = 6;

const TESTS: Record<PasswordRule, (value: string) => boolean> = {
  length: (v) => v.length >= MIN_PASSWORD_LENGTH,
  upper: (v) => /\p{Lu}/u.test(v),
  lower: (v) => /\p{Ll}/u.test(v),
  digit: (v) => /\d/.test(v),
  // Identity: not a letter or digit.
  symbol: (v) => /[^\p{L}\p{N}]/u.test(v),
};

/** Which rules a password meets, in the order the checklist draws them. */
export function passwordChecks(value: string): { rule: PasswordRule; ok: boolean }[] {
  return PASSWORD_RULES.map((rule) => ({ rule, ok: TESTS[rule](value) }));
}

export const passwordMeetsRules = (value: string): boolean => passwordChecks(value).every((c) => c.ok);
