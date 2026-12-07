import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type ReactNode, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Navigate, Link as RouterLink, useLocation, useNavigate, useParams } from 'react-router-dom';

import { EmptyState } from '../../components/vh';
import { MIN_PICKS, slugsInAddress, validPicks } from '../../domain/compare';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import type { Translate } from '../../domain/translate';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { paths, routes } from '../../routes';
import { announceServerError, clearServerError } from '../../stores/ConnectionStore';
import type { RankTier } from '../../theme/vh/tokens';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { openEdit } from '../family/athletes/athleteEditorStore';
import { PHONE_QUERY } from '../shell/useShell';
import { NotFoundPage } from '../states/NotFoundPage';

import type { StandingsRowLead, StandingsRowView } from './rows';
import {
  captionText, countsMostText, markedSports, needsText, stateText,
} from './standingsCopy';
import { StandingsFilters } from './StandingsFilters';
import { LowSharpnessNote, StandingsHeader } from './StandingsHeader';
import { StandingsList } from './StandingsList';
import { StandingsTable } from './StandingsTable';
import { type StandingsData, useStandingsData } from './useStandingsData';

import './standings.css';

/** Under this width the table drops "What counts most" and moves the chip under the name (no sideways scroll). */
export const COMPACT_TABLE_QUERY = '(max-width: 899.95px)';
/** From this width C4's panel sits beside the list, in a 452 px column (README architect decision 3). */
export const PANEL_BESIDE_QUERY = '(min-width: 1360px)';

/**
 * Where the sport detail sits (README architect decision 3): beside the list from 1360 px, over the list from 600 px,
 * and on phones a full page in place of the list (only while a sport is in the address).
 */
export type StandingsPanelMode = 'beside' | 'over' | 'page';

export interface StandingsPanelContext {
  data: StandingsData;
  /** The sport in the address; null on /standings. */
  entry: CatalogueEntry | null;
  /** mode === 'beside'. */
  beside: boolean;
  mode: StandingsPanelMode;
}

/** What C4 and C5 plug into the page. */
export interface StandingsSlots {
  /**
   * C4: the sport detail for the sport in the address (or, beside the list, the No. 1 sport). Drawn in the right column
   * from 1360 px; below that C4 decides (over the list, or a full page on phones). Null: the list takes the width.
   */
  panel?: (ctx: StandingsPanelContext) => ReactNode;
  /** C5: the compare tick box per sport row. */
  lead?: StandingsRowLead;
  /** C5: the note at the end of the chip row ("Tick 2 or 3 sports to compare them."). */
  filtersExtra?: ReactNode;
  /** C5: the compare bar after the list. */
  after?: ReactNode;
  /**
   * C5: the compare view ("Tale of the tape"), drawn in place of the header and the list when the address holds two or
   * three valid sports (`/standings?compare=a,b,c`; invalid and repeated ones are ignored; fewer than two valid shows the
   * list as usual).
   */
  tape?: (ctx: StandingsTapeContext) => ReactNode;
}

export interface StandingsTapeContext {
  data: StandingsData;
  /** Two or three sport slugs, in address order. */
  slugs: string[];
  phone: boolean;
}

/**
 * `/standings` and `/standings/:sport` (G2-C3): every one of the athlete's sports in one ranked list (p05 A, "List and
 * side panel"). The athlete comes only through useCurrentAthlete() (via useStandingsData), so G6's guest and shared
 * sources need no change here. A position slug (/standings/volleyball-setter) goes to its sport; an unknown slug is
 * the 404 page.
 */
export function StandingsPage(slots: StandingsSlots) {
  const { sport: slug } = useParams();
  const location = useLocation();
  const data = useStandingsData();
  const entry = slug ? data.bySlug(slug) : null;

  if (slug && data.catalogueLoaded && !entry) return <NotFoundPage />;
  if (entry?.position) {
    return <Navigate to={{ pathname: paths.standingsSport(entry.sport.slug), search: location.search }} replace />;
  }
  return (
    <VhThemeProvider className="st-page">
      <StandingsView data={data} entry={entry} onSportPage={slug !== undefined} {...slots} />
    </VhThemeProvider>
  );
}

export interface StandingsViewProps extends StandingsSlots {
  data: StandingsData;
  /** The sport in the address; null on /standings. */
  entry: CatalogueEntry | null;
  onSportPage: boolean;
}

/** Which groups show their positions: "Show positions", groups opened one by one, and played positions while highlighting. */
function useOpenGroups(groupKeys: string[], playedGroups: Set<string>, highlight: boolean) {
  const [showPositions, setShowPositionsState] = useState(false);
  const [opened, setOpened] = useState<Set<string>>(() => new Set());
  const [closed, setClosed] = useState<Set<string>>(() => new Set());

  const isOpen = useCallback((key: string) => showPositions || opened.has(key) || (highlight && playedGroups.has(key) && !closed.has(key)),
    [showPositions, opened, highlight, playedGroups, closed]);

  const setShowPositions = useCallback((on: boolean) => {
    setShowPositionsState(on);
    setOpened(new Set());
    setClosed(new Set());
  }, []);

  const toggle = useCallback((key: string) => {
    if (isOpen(key)) {
      // Closing one group turns "Show positions" off; the others stay open.
      if (showPositions) {
        setShowPositionsState(false);
        setOpened(new Set(groupKeys.filter((k) => k !== key)));
      } else {
        setOpened((s) => { const n = new Set(s); n.delete(key); return n; });
      }
      setClosed((s) => new Set(s).add(key));
    } else {
      setOpened((s) => new Set(s).add(key));
      setClosed((s) => { const n = new Set(s); n.delete(key); return n; });
    }
  }, [isOpen, showPositions, groupKeys]);

  const resetClosed = useCallback(() => setClosed(new Set()), []);
  return { showPositions, setShowPositions, isOpen, toggle, resetClosed };
}

export function StandingsView({ data, entry, onSportPage, panel, lead, filtersExtra, after, tape }: StandingsViewProps) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const { sportName, positionName, ordinal } = useSportName();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const compact = useMediaQuery(COMPACT_TABLE_QUERY, { noSsr: true });
  const beside = useMediaQuery(PANEL_BESIDE_QUERY, { noSsr: true });
  const navigate = useNavigate();
  const { search } = useLocation();

  const { athlete, rows, total, status, ranking, boxes, source, retry } = data;
  const name = athlete?.name ?? null;
  const gender = athlete?.gender ?? null;
  const copy = stateText(name, gender, t);
  const [highlight, setHighlightState] = useState(false);

  const groupKeys = useMemo(() => rows.filter((r) => r.positions.length > 0).map((r) => r.key), [rows]);
  const playedGroups = useMemo(() => new Set(rows.filter((r) => r.positions.some((p) => p.played)).map((r) => r.key)), [rows]);
  const groups = useOpenGroups(groupKeys, playedGroups, highlight);
  const { isOpen, resetClosed } = groups;
  const setHighlight = (on: boolean) => {
    setHighlightState(on);
    if (on) resetClosed();
  };

  const tierLabel = useCallback((tier: RankTier) => ts(`sport.table.labels.${tier}`), [ts]);
  const lowerLabel = useCallback((m: string) => data.label(m).toLocaleLowerCase(), [data]);

  const views = useMemo<StandingsRowView[]>(() => rows.map((row) => {
    const needs = row.score === null
      ? needsText({ requires: data.requiresFor(row.key), latest: data.latest, profileWarnings: data.profileWarnings, label: lowerLabel, atFacility: data.atFacility }, t)
      : null;
    let countsMost: string;
    if (row.score === null) countsMost = needs ?? '—';
    else countsMost = data.profilesReady ? countsMostText(data.countsMostFor(row.key), data.label) : '—';
    return {
      row,
      name: sportName(row.key),
      countsMost,
      needs,
      open: row.positions.length > 0 && isOpen(row.key),
      positions: row.positions.map((position) => ({
        position, name: positionName(position.key), ordinal: position.rankInGroup === null ? null : ordinal(position.rankInGroup),
      })),
    };
  }), [rows, data, lowerLabel, t, sportName, positionName, ordinal, isOpen]);

  // C4's rule for addresses: push from /standings, replace between sports, so Back returns to /standings.
  const openSport = useCallback((slug: string) => navigate(paths.standingsSport(slug), { replace: onSportPage }), [navigate, onSportPage]);

  // An update failed but earlier results are still drawn: keep them and say so in the announcer strip, with Retry
  // (G6-C7, p14 B). The strip takes the line back when the update works or the page goes away.
  const failedWithRows = status === 'error' && rows.length > 0;
  const retryRef = useRef(retry);
  retryRef.current = retry;
  const serverError = ts('states.serverError.standings');
  const keptLast = ts('states.serverError.keptLast');
  useEffect(() => {
    if (!failedWithRows) return;
    announceServerError({ source: 'standings', lead: serverError, rest: keptLast, retry: () => retryRef.current() });
    return () => clearServerError('standings');
  }, [failedWithRows, serverError, keptLast]);

  // Opening /standings/<slug> brings its row into view.
  const addressSlug = entry?.sport.slug ?? null;
  const listRef = useRef<HTMLDivElement>(null);
  const hasRows = views.length > 0;
  useEffect(() => {
    if (!addressSlug || !hasRows) return;
    listRef.current?.querySelector(`[data-slug="${addressSlug}"]`)?.scrollIntoView?.({ block: 'nearest' });
  }, [addressSlug, hasRows]);
  // Beside the list, /standings shows the No. 1 sport in the panel (C4): its row is drawn as the open one.
  const mode: StandingsPanelMode = phone ? 'page' : beside ? 'beside' : 'over';
  const selectedSlug = addressSlug ?? (panel && mode === 'beside' && ranking === 'ranked' ? rows[0]?.slug ?? null : null);

  const editProfile = source.kind === 'signedIn' && source.athleteId ? () => { void openEdit(source.athleteId as string); } : undefined;

  let body: ReactNode;
  if (rows.length === 0 && status === 'error') {
    body = (
      <div className="st-state" role="alert">
        <EmptyState titleAs="h2" title={copy.failedTitle} text={copy.failedText}
          action={<Button variant="contained" color="gold" onClick={retry}>{copy.retry}</Button>} />
      </div>
    );
  } else if (rows.length === 0 || total === null) {
    body = (
      <div className="st-skel-list" role="status" aria-busy="true">
        <span className="st-sr">{copy.loading}</span>
        {Array.from({ length: 8 }, (_, i) => <span key={i} className="st-skel st-skel--row" aria-hidden="true" />)}
      </div>
    );
  } else if (ranking !== 'ranked') {
    body = (
      <div className="st-state">
        <EmptyState titleAs="h2" title={ranking === 'notRanked' ? copy.notRankedTitle : copy.noScoresTitle}
          text={ranking === 'notRanked' ? copy.notRankedText : undefined}
          action={<Button component={RouterLink} to={routes.scorecard} variant="contained" color="gold">{copy.toScorecard}</Button>} />
      </div>
    );
  } else {
    const rowsProps = {
      rows: views, caption: captionText(name, total, t), name, colour: athlete?.colour ?? null, highlight, selectedSlug,
      onToggle: groups.toggle, onOpen: openSport, replace: onSportPage, tierLabel, lead, t,
    };
    body = (
      <>
        <StandingsFilters name={name} gender={gender} total={total} highlight={highlight} onHighlight={setHighlight}
          showPositions={groups.showPositions} onShowPositions={groups.setShowPositions}
          marked={markedSports(rows, sportName, positionName, ordinal)} onEditProfile={editProfile} extra={filtersExtra} t={t} />
        <div ref={listRef}>
          {phone ? <StandingsList {...rowsProps} /> : <StandingsTable {...rowsProps} compact={compact} />}
        </div>
        {after}
      </>
    );
  }

  // The compare view (C5): two or three valid sports in the address, on /standings only.
  if (tape && !onSportPage && rows.length > 0 && data.catalogueLoaded) {
    const slugs = validPicks(slugsInAddress(search), (slug) => { const e = data.bySlug(slug); return e !== null && !e.position; });
    if (slugs.length >= MIN_PICKS) {
      return <div className={phone ? 'st-pad st-pad--phone' : 'st-pad'}>{tape({ data, slugs, phone })}</div>;
    }
  }

  // Phones: a sport in the address is a full page in place of the list (C4), with its own way back.
  if (mode === 'page' && entry && panel) {
    return <div className="st-pad st-pad--phone">{panel({ data, entry, beside: false, mode })}</div>;
  }
  const aside = panel?.({ data, entry, beside, mode }) ?? null;
  return (
    <div className={phone ? 'st-pad st-pad--phone' : 'st-pad'}>
      <StandingsHeader name={name} total={total} sharpness={data.sharpness} boxes={boxes} phone={phone} t={t} />
      {ranking === 'ranked' && <LowSharpnessNote boxes={boxes} t={t} />}
      <div className={aside && beside ? 'st-cols st-cols--panel' : 'st-cols'}>
        <div className="st-main">{body}</div>
        {aside}
      </div>
    </div>
  );
}
