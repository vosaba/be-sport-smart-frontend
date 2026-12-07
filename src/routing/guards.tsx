// Who lands where, and what `?a=` does (01-base B3b items 4 and 6). G1's shell draws the variants; these decide the
// redirects:
// - `/`: parent with athletes → /scorecard (the current athlete's); parent without → /family; Admin-only →
//   /sport-score-data; guest → the landing page (G6-C4).
// - Athlete pages (Scorecard, Standings, Growth): Admin-only → /sport-score-data; a parent without athletes →
//   /family; `?a=<id>` selects that athlete (source 'link') and is removed; an unknown id is removed and ignored.
// - Family-wide pages (/family, /combine-day): Admin-only → /sport-score-data; `?a=<id>` is removed and handed to
//   the page as router state `requestFor` (no switch, no toast). /combine-day never redirects a parent without
//   athletes (G5 has its own "No athlete yet" state).
// - GetAthletes failed → the Retry state, never the no-athlete redirect.
import { type ReactNode, useEffect } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';

import { AthletesLoadError } from '../features/states/AthletesLoadError';
import { PageLoading } from '../features/states/PageLoading';
import { clearReturnTo, peekReturnTo } from '../helpers/returnPath';
import { useAccountKind } from '../hooks/useAccountKind';
import { routes } from '../routes';
import { useAthleteStore } from '../stores/AthleteStore';

import { athleteParam, type FamilyPageState, searchWithoutAthlete } from './linkParam';

function useListState() {
  const status = useAthleteStore((s) => s.status);
  const count = useAthleteStore((s) => s.athletes.length);
  return { listReady: status === 'ready', listFailed: status === 'error', hasAthletes: count > 0 };
}

/** `/`: sends a signed-in visitor to their page; a guest sees `landing` (G6-C4's landing page; nothing without it). */
export function LandingRedirect({ landing = null }: { landing?: ReactNode }) {
  const account = useAccountKind();
  const { listReady, listFailed, hasAthletes } = useListState();
  // Back from Google or GitHub (G6-C2): the page the parent came for was kept in sessionStorage `bss.returnTo`. It is
  // used once, and only for a signed-in parent (a guest on `/` keeps the usual landing).
  const returnTo = account === 'parent' || account === 'staff' ? peekReturnTo() : null;
  useEffect(() => {
    if (returnTo) clearReturnTo();
  }, [returnTo]);

  if (account === 'loading') return <PageLoading />;
  if (returnTo) return <Navigate to={returnTo} replace />;
  if (account === 'staff') return <Navigate to={routes.sportScoreData} replace />;
  if (account === 'guest') return <>{landing}</>;
  if (listFailed) return <AthletesLoadError />;
  if (!listReady) return <PageLoading />;
  return <Navigate to={hasAthletes ? routes.scorecard : routes.family} replace />;
}

/** `/evaluation` (today's address) → `/scorecard`, keeping the query string. */
export function EvaluationRedirect() {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: routes.scorecard, search, hash }} replace />;
}

/** Wraps an athlete page: Scorecard, Standings, Standings for a sport, Growth. */
export function AthletePage({ children }: { children: ReactNode }) {
  const account = useAccountKind();
  const { listReady, listFailed, hasAthletes } = useListState();
  const location = useLocation();
  const navigate = useNavigate();
  const linked = athleteParam(location.search);
  // `?a=` is handled once nothing else redirects: a guest, or a parent whose list answered (with athletes).
  const settled = account === 'guest' || (account === 'parent' && (listFailed || (listReady && hasAthletes)));

  useEffect(() => {
    if (linked === null || !settled) return;
    if (account === 'parent' && listReady) useAthleteStore.getState().selectAthlete(linked, 'link');
    navigate(
      { pathname: location.pathname, search: searchWithoutAthlete(location.search), hash: location.hash },
      { replace: true, state: location.state },
    );
  }, [linked, settled, account, listReady, navigate, location.pathname, location.search, location.hash, location.state]);

  if (account === 'loading') return <PageLoading />;
  if (account === 'staff') return <Navigate to={routes.sportScoreData} replace />;
  if (account === 'parent') {
    if (listFailed) return <AthletesLoadError />;
    if (!listReady) return <PageLoading />;
    if (!hasAthletes) return <Navigate to={routes.family} replace />;
  }
  if (linked !== null) return <PageLoading />;
  return <>{children}</>;
}

export interface FamilyWidePageProps {
  children: ReactNode;
  /** /family waits for the athlete list (and shows Retry when it failed); /combine-day draws its own states. */
  needsAthletes?: boolean;
}

/** Wraps a family-wide page: /family, /combine-day. */
export function FamilyWidePage({ children, needsAthletes = false }: FamilyWidePageProps) {
  const account = useAccountKind();
  const { listReady, listFailed } = useListState();
  const athletes = useAthleteStore((s) => s.athletes);
  const location = useLocation();
  const navigate = useNavigate();
  const linked = athleteParam(location.search);
  const settled = account === 'guest' || (account === 'parent' && (listReady || listFailed));

  useEffect(() => {
    if (linked === null || !settled) return;
    const known = account === 'parent' && listReady && athletes.some((a) => a.id === linked);
    const previous = location.state && typeof location.state === 'object' ? location.state as FamilyPageState : {};
    navigate(
      { pathname: location.pathname, search: searchWithoutAthlete(location.search), hash: location.hash },
      { replace: true, state: known ? { ...previous, requestFor: linked } : location.state },
    );
  }, [linked, settled, account, listReady, athletes, navigate, location.pathname, location.search, location.hash, location.state]);

  if (account === 'loading') return <PageLoading />;
  if (account === 'staff') return <Navigate to={routes.sportScoreData} replace />;
  if (needsAthletes && account === 'parent') {
    if (listFailed) return <AthletesLoadError />;
    if (!listReady) return <PageLoading />;
  }
  if (linked !== null) return <PageLoading />;
  return <>{children}</>;
}
