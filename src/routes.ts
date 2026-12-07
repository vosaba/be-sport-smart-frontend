// Every address of the app (01-base B3b item 4). No child's name ever appears in an address: athletes are passed as
// `?a=<athleteId>` and only on the pages that read it.
export const routes = {
  home: '/',
  scorecard: '/scorecard',
  standings: '/standings',
  standingsSport: '/standings/:sport',
  sport: '/sports/:sport',
  growth: '/growth',
  combineDay: '/combine-day',
  family: '/family',
  shared: '/shared/:code',
  signIn: '/sign-in',
  signUp: '/sign-up',
  forgotPassword: '/forgot-password',
  terms: '/terms',
  privacy: '/privacy',
  unsubscribe: '/unsubscribe',
  sportScoreData: '/sport-score-data',
  adminCombineDay: '/admin/combine-day',
  /** Today's address of the scorecard; redirects to /scorecard. */
  evaluation: '/evaluation',
} as const;

/** Pages about one athlete: they follow the athlete tabs; `?a=<id>` selects that athlete. */
export const athletePages = [routes.scorecard, routes.standings, routes.standingsSport, routes.growth] as const;

/** Pages about the whole family: `?a=<id>` only preselects within the page (router state `requestFor`). */
export const familyWidePages = [routes.family, routes.combineDay] as const;

/** Addresses with their parameters filled in. */
export const paths = {
  standingsSport: (slug: string) => `/standings/${encodeURIComponent(slug)}`,
  sport: (slug: string) => `/sports/${encodeURIComponent(slug)}`,
  shared: (code: string) => `/shared/${encodeURIComponent(code)}`,
  /** The compare view (G2-C5): sport slugs only, never a child. */
  compare: (slugs: readonly string[]) => `${routes.standings}?compare=${slugs.map((s) => encodeURIComponent(s)).join(',')}`,
  /** An athlete page for one athlete: `/scorecard?a=<id>`. */
  forAthlete: (path: string, athleteId: string) => `${path}?a=${encodeURIComponent(athleteId)}`,
};
