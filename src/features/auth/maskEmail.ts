/** "dana@parker.test" → "d…@parker.test": the first character of the part before the @ stays, the rest is hidden. */
export function maskEmail(email: string): string {
  const trimmed = email.trim();
  const at = trimmed.lastIndexOf('@');
  if (at < 1) return trimmed.length > 1 ? `${trimmed[0]}…` : trimmed;
  const first = Array.from(trimmed.slice(0, at))[0] ?? '';
  return `${first}…${trimmed.slice(at)}`;
}

/** A shape check only (one @, a dot in the domain, no spaces); the server and the mail do the rest. */
export const looksLikeEmail = (value: string): boolean => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
