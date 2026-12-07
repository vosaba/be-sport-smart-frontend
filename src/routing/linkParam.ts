import { useLocation } from 'react-router-dom';

/** The query parameter that names an athlete in links: `?a=<athleteId>`. Never a name. */
export const ATHLETE_PARAM = 'a';

/** The search string without `a` ('' when nothing is left). */
export function searchWithoutAthlete(search: string): string {
  const params = new URLSearchParams(search);
  params.delete(ATHLETE_PARAM);
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

export function athleteParam(search: string): string | null {
  return new URLSearchParams(search).get(ATHLETE_PARAM);
}

/** Router state of a family-wide page that was opened with `?a=<id>` (or with router state from a link). */
export type FamilyPageState = { requestFor?: string };

/**
 * On a family-wide page (/family, /combine-day): the athlete to preselect within the page, if any. `?a=<id>` of one
 * of the parent's athletes arrives here as router state `requestFor`; it never switches the current athlete.
 */
export function usePreselectedAthleteId(): string | null {
  const { state } = useLocation();
  const requestFor = (state as FamilyPageState | null)?.requestFor;
  return typeof requestFor === 'string' ? requestFor : null;
}
