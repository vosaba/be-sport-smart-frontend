/** The token of an email's link: `/unsubscribe#t=<token>`. Null when there is none. */
export function tokenFromHash(hash: string): string | null {
  const match = /(?:^#?|&)t=([^&]*)/.exec(hash);
  if (!match || !match[1]) return null;
  try {
    return decodeURIComponent(match[1]);
  } catch {
    return match[1];
  }
}
