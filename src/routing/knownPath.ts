// Is an address one of the app's routes (01-base B3b item 4)? Unknown addresses get the 404 page; for a guest it is
// full screen, without the shell (G6-C7), so MainLayout and the 404 page ask the same question.
import { matchPath } from 'react-router-dom';

import { routes } from '../routes';

const PATTERNS: string[] = Object.values(routes);

export function isKnownPath(pathname: string): boolean {
  if (import.meta.env.DEV && pathname.startsWith('/dev/')) return true;
  return PATTERNS.some((pattern) => matchPath({ path: pattern, end: true }, pathname) !== null);
}

/** The way-in pages and the legal pages draw their own frame: no app shell (G6-C2). */
export const FULL_SCREEN_PATHS: readonly string[] = [routes.signIn, routes.signUp, routes.forgotPassword, routes.terms, routes.privacy, routes.unsubscribe];

/**
 * The shared read-only card (`/shared/:code`, G6-C6) is anonymous and draws its own slim bar: no shell, no sign-in
 * check (MainLayout gives it no AuthProvider), so a bad or old code can never touch a session.
 */
export const isSharedPath = (pathname: string): boolean => matchPath({ path: routes.shared, end: true }, pathname) !== null;

/** True when the page sits in the app shell, so the athlete editor and the first-athlete page can be served there (G6-C4). */
export function hasAppShell(pathname: string): boolean {
  return isKnownPath(pathname) && !FULL_SCREEN_PATHS.includes(pathname) && !isSharedPath(pathname) && !(import.meta.env.DEV && pathname.startsWith('/dev/'));
}
