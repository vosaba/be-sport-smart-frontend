// What "Share sport page" shares (G2-C6): the public address of the sport, nothing else. Pure, no React.
import { paths } from '../../routes';

/** `${origin}/sports/volleyball`: never `?a=`, never an athlete's id or name. */
export const sportShareAddress = (origin: string, slug: string): string => `${origin}${paths.sport(slug)}`;

/** "localhost:5178" or "besportsmart.com": the page's own host, for the note under the button. */
export const sportShareHost = (location: Pick<Location, 'host'> = window.location): string => location.host;

export type ShareOutcome = 'shared' | 'cancelled' | 'unavailable';

/**
 * The system share sheet (phones with `navigator.share`): title and address only. 'cancelled' when the person closed
 * the sheet (nothing more to do); 'unavailable' when there is no `navigator.share` or it failed, so the dialog opens.
 */
export async function shareWithSystem(title: string, url: string): Promise<ShareOutcome> {
  if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') return 'unavailable';
  try {
    await navigator.share({ title, url });
    return 'shared';
  } catch (error) {
    return error instanceof DOMException && error.name === 'AbortError' ? 'cancelled' : 'unavailable';
  }
}

/** Puts the address on the clipboard (Clipboard API); false when the browser refuses or has none. */
export async function copyAddress(url: string): Promise<boolean> {
  try {
    if (typeof navigator === 'undefined' || !navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(url);
    return true;
  } catch {
    return false;
  }
}
