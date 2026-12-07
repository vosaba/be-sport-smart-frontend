// Route names: the page names telemetry sends and the base of document.title. Never an athlete's name.
import { matchPath } from 'react-router-dom';

import { routes } from '../routes';

const NAMED: ReadonlyArray<readonly [string, string]> = [
  [routes.home, 'Home'],
  [routes.scorecard, 'Scorecard'],
  [routes.standings, 'Standings'],
  [routes.standingsSport, 'StandingsSport'],
  [routes.sport, 'SportPage'],
  [routes.growth, 'Growth'],
  [routes.combineDay, 'CombineDay'],
  [routes.family, 'Family'],
  [routes.shared, 'SharedCard'],
  [routes.signIn, 'SignIn'],
  [routes.signUp, 'SignUp'],
  [routes.forgotPassword, 'ForgotPassword'],
  [routes.terms, 'Terms'],
  [routes.privacy, 'Privacy'],
  [routes.unsubscribe, 'Unsubscribe'],
  [routes.sportScoreData, 'SportScoreData'],
  [routes.adminCombineDay, 'CombineDayAdmin'],
  [routes.evaluation, 'Evaluation'],
  ['/dev/*', 'Dev'],
];

export type RouteMatch = { name: string; pattern: string };

/** The route a path belongs to; unknown paths are 'NotFound' (pattern '*'). */
export function matchRoute(pathname: string): RouteMatch {
  for (const [pattern, name] of NAMED) {
    if (matchPath({ path: pattern, end: true }, pathname)) return { name, pattern };
  }
  return { name: 'NotFound', pattern: '*' };
}

export const routeNameFor = (pathname: string): string => matchRoute(pathname).name;
