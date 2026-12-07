// What the shell draws, worked out from UserStore (roles), AthleteStore (B3b) and the address. Only the shell reads
// the athlete list directly: it is the switcher. Pages read the current athlete through useCurrentAthlete().
import { useMemo } from 'react';
import { matchPath, useLocation, useNavigate } from 'react-router-dom';

import { ageOn } from '../../domain/age';
import { type AthleteView, type SwitchSource } from '../../domain/athlete';
import { toAthleteView } from '../../domain/athleteView';
import { now } from '../../domain/clock';
import { ADMIN_ROLE } from '../../domain/roles';
import { useAccountKind } from '../../hooks/useAccountKind';
import { athletePages, familyWidePages, paths, routes } from '../../routes';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useGuestCardStore } from '../../stores/GuestCardStore';
import { useUserStore } from '../../stores/UserStore';

/**
 * hidden: the first user check has not answered (nothing is drawn).
 * guest: signed out. staff: signed in without the User role (GetAthletes is never called).
 * loading / error: a parent whose GetAthletes is running or failed (never treated as "no athlete").
 * none / one / many: a parent with no athlete, one athlete, two or more.
 */
export type ShellVariant = 'hidden' | 'guest' | 'staff' | 'loading' | 'error' | 'none' | 'one' | 'many';

/** athlete: Scorecard, Standings (and one sport), Growth. family: /family, /combine-day. other: anything else. */
export type PageKind = 'athlete' | 'family' | 'other';

/** Desktop: from this many athletes the tab row becomes a pill and a menu (shell B "Against"). */
export const DESKTOP_MENU_FROM = 7;
/** Phone: from this many athletes the chips become a pill and a sheet (shell B phone intro). */
export const PHONE_SHEET_FROM = 5;
/** Below this width the shell uses the phone top bar and bottom tabs (the Scorecard's phone layout too). */
export const PHONE_QUERY = '(max-width: 599.95px)';

export function pageKindOf(pathname: string): PageKind {
  const is = (patterns: readonly string[]) => patterns.some((path) => matchPath({ path, end: true }, pathname));
  if (is(athletePages)) return 'athlete';
  if (is(familyWidePages)) return 'family';
  return 'other';
}

export interface ShellModel {
  variant: ShellVariant;
  pageKind: PageKind;
  pathname: string;
  /** Family order. Empty unless the variant is one or many. */
  athletes: AthleteView[];
  /** The selected athlete (null with no athlete). */
  current: AthleteView | null;
  /** Guest: the card's name and age ("Mia, 11"); name null when the card has none ("Your card"). Null for everyone else. */
  guestCard: { name: string | null; age: number | null } | null;
  /** The athlete shown as current in the switcher: none on family-wide pages. */
  raisedId: string | null;
  email: string | undefined;
  isAdmin: boolean;
  /** Where the logo goes, and its title. */
  home: { to: string; title: string };
  /** The address a tab or avatar for this athlete links to. */
  hrefFor: (athleteId: string) => string;
  /** Selects the athlete; on a page that isn't an athlete page, opens their scorecard. */
  switchTo: (athleteId: string, source: SwitchSource) => void;
}

type Titles = { athlete: (name: string) => string; family: string; guest: string; staff: string };

export function useShell(titles: Titles): ShellModel {
  const account = useAccountKind();
  const roles = useUserStore((s) => s.userRoles);
  const email = useUserStore((s) => s.userEmail);
  const status = useAthleteStore((s) => s.status);
  const list = useAthleteStore((s) => s.athletes);
  const selectedId = useAthleteStore((s) => s.selectedAthleteId);
  const location = useLocation();
  const navigate = useNavigate();
  const pageKind = pageKindOf(location.pathname);
  const cardName = useGuestCardStore((s) => s.name);
  const cardYear = useGuestCardStore((s) => s.birthYear);
  const cardMonth = useGuestCardStore((s) => s.birthMonth);

  const athletes = useMemo(() => {
    const today = now();
    return list.map((a) => toAthleteView(a, today));
  }, [list]);

  let variant: ShellVariant;
  if (account === 'loading') variant = 'hidden';
  else if (account === 'guest') variant = 'guest';
  else if (account === 'staff') variant = 'staff';
  else if (status === 'error') variant = 'error';
  else if (status !== 'ready') variant = 'loading';
  else variant = athletes.length === 0 ? 'none' : athletes.length === 1 ? 'one' : 'many';

  const hasList = variant === 'one' || variant === 'many';
  const current = hasList ? athletes.find((a) => a.id === selectedId) ?? athletes[0] ?? null : null;
  // No athlete is raised on family-wide pages or on the public sport page (G2-C6: "Follows the switcher? No").
  const raisedId = pageKind === 'family' || matchPath({ path: routes.sport, end: true }, location.pathname) ? null : current?.id ?? null;

  let home: ShellModel['home'];
  if (variant === 'staff') home = { to: routes.sportScoreData, title: titles.staff };
  else if (variant === 'none') home = { to: routes.family, title: titles.family };
  else if (variant === 'guest') home = { to: routes.home, title: titles.guest };
  else if (current?.name) home = { to: routes.scorecard, title: titles.athlete(current.name) };
  else home = { to: routes.scorecard, title: titles.guest };

  const hrefFor = (athleteId: string) =>
    paths.forAthlete(pageKind === 'athlete' ? location.pathname : routes.scorecard, athleteId);

  const switchTo = (athleteId: string, source: SwitchSource) => {
    if (!useAthleteStore.getState().selectAthlete(athleteId, source)) return;
    // On an athlete page the page stays (/standings/volleyball stays on volleyball); elsewhere the tab opens that
    // athlete's scorecard.
    if (pageKind !== 'athlete') navigate(routes.scorecard);
  };

  return {
    variant,
    pageKind,
    pathname: location.pathname,
    athletes: hasList ? athletes : [],
    current,
    guestCard: variant === 'guest'
      ? { name: cardName, age: cardYear !== null && cardMonth !== null ? ageOn(cardYear, cardMonth, now()) : null }
      : null,
    raisedId,
    email,
    isAdmin: account !== 'guest' && !!roles?.includes(ADMIN_ROLE),
    home,
    hrefFor,
    switchTo,
  };
}
