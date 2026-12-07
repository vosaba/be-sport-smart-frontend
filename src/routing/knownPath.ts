// Is an address one of the app's routes (01-base B3b item 4)? Unknown addresses get the 404 page; for a guest it is
// full screen, without the shell (G6-C7), so MainLayout and the 404 page ask the same question.
import { matchPath } from 'react-router-dom';

import { routes } from '../routes';

const PATTERNS: string[] = Object.values(routes);

export function isKnownPath(pathname: string): boolean {
  if (import.meta.env.DEV && pathname.startsWith('/dev/')) return true;
  return PATTERNS.some((pattern) => matchPath({ path: pattern, end: true }, pathname) !== null);
}
