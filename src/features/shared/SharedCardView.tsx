import useMediaQuery from '@mui/material/useMediaQuery';
import { type KeyboardEvent, useCallback, useId, useMemo, useRef, useState } from 'react';

import { AthleteAvatar, VhIcon } from '../../components/vh';
import { type AthleteSource } from '../../domain/athlete';
import { topSports } from '../../domain/sports/ranking';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { Scoreboard } from '../scorecard/Scoreboard';
import { ScorecardCard } from '../scorecard/ScorecardCard';
import { ScoreSheet } from '../scorecard/ScoreSheet';
import { StickyStrip } from '../scorecard/StickyStrip';
import { TOP_SPORTS_COUNT } from '../scorecard/model';
import type { Translate } from '../scorecard/translate';
import { useScorecardData } from '../scorecard/useScorecardData';
import { PHONE_QUERY } from '../shell/useShell';

import {
  askParent, cardTitle, introText, notRankedText, playsLine, positionsHeading, restLabel, standingsHeading, standingsAllHeading,
  tabsText,
} from './sharedCopy';
import { sharedSportHref, SharedRows } from './SharedStandings';

import '../scorecard/scorecard.css';

/** How many sports the shared page lists (the design's top 10). */
export const SHARED_TOP = 10;

/** True when the card holds nothing but the profile (age and gender): there is nothing to look at yet. */
export function isEmptyCard(latest: AthleteSource['latest']): boolean {
  return Object.values(latest).every((v) => v.source === 'Profile');
}

const hasPrivate = (latest: AthleteSource['latest']): boolean => Object.values(latest).some((v) => v.hidden);

function useTranslate(): Translate {
  const { t: ts } = useStaticTranslation();
  return useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
}

/** The sports the athlete plays that have positions, in the order of their plays. */
function playedGroups(source: AthleteSource) {
  const rows = source.results?.rows ?? [];
  const keys = [...new Set((source.athlete?.plays ?? []).map((p) => p.sport))];
  return keys.map((key) => rows.find((r) => r.key === key)).filter((r): r is NonNullable<typeof r> => !!r && r.positions.length > 0);
}

function Ask({ latest, t }: { latest: AthleteSource['latest']; t: Translate }) {
  const ask = askParent(hasPrivate(latest), t);
  return (
    <p className="shr-ask">
      <VhIcon name="info" />
      <span><b>{ask.lead}</b> {ask.rest}</span>
    </p>
  );
}

/** One line under the positions: "Leo plays setter: 1st of 6 positions for him." */
function PlaysLine({ source, t }: { source: AthleteSource; t: Translate }) {
  const { positionName, ordinal } = useSportName();
  const a = source.athlete;
  const rows = source.results?.rows ?? [];
  const play = a?.plays.find((p) => p.position);
  if (!a?.name || !play?.position) return null;
  const position = rows.flatMap((r) => r.positions).find((p) => p.key === play.position);
  if (!position || position.rankInGroup === null) return null;
  return <p className="shr-fine">{playsLine(a.name, a.gender, positionName(position.key), ordinal(position.rankInGroup), position.groupSize, t)}</p>;
}

export function SharedCardView({ source }: { source: AthleteSource }) {
  const t = useTranslate();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  return phone ? <PhoneView source={source} t={t} /> : <DesktopView source={source} t={t} />;
}

function DesktopView({ source, t }: { source: AthleteSource; t: Translate }) {
  const { sportName, positionName } = useSportName();
  const { model, board, label } = useScorecardData(source);
  const a = source.athlete;
  const name = a?.name ?? '';
  const restRef = useRef<HTMLDivElement>(null);
  const headingId = useId();

  const top = useMemo(() => topSports(source.results?.rows ?? [], SHARED_TOP), [source.results]);
  // The band draws the first five (a tie at No. 5 keeps its extras in the list); the list takes the rest.
  const rest = useMemo(() => top.slice(TOP_SPORTS_COUNT), [top]);
  const groups = useMemo(() => playedGroups(source), [source]);
  const playedKeys = useMemo(() => new Set(groups.map((g) => g.key)), [groups]);
  const first = a?.plays.find((p) => p.position) ?? a?.plays[0] ?? null;
  const intro = introText(
    { age: a?.age ?? null, gender: a?.gender ?? null },
    first ? { sport: sportName(first.sport), position: first.position ? positionName(first.position) : null } : null,
    t,
  );

  const jump = () => {
    const el = restRef.current;
    if (!el) return;
    el.scrollIntoView?.({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    document.getElementById(headingId)?.focus({ preventScroll: true });
  };
  const [restText, restHint] = restLabel(t);

  if (!a || !a.name) return null;
  return (
    <>
      <Scoreboard model={model} name={name} colour={a.colour} t={t} sportName={sportName} board={board}
        shared={{
          title: cardTitle(name, t),
          sub: intro,
          avatar: <AthleteAvatar name={name} colour={a.colour} size="xl" />,
          sportHref: sharedSportHref,
          rest: rest.length > 0 ? { label: restText, hint: restHint, onClick: jump } : null,
          emptyText: notRankedText(name, t),
        }} />
      <main className="sc-pad shr-main" id="main">
        <ScorecardCard model={model} name={name} athleteId={null} label={label} t={t} readOnly />
        {(rest.length > 0 || groups.length > 0) && (
          <div className={rest.length > 0 && groups.length > 0 ? 'shr-rest' : 'shr-rest shr-rest--one'} ref={restRef}>
            {rest.length > 0 && (
              <section aria-labelledby={headingId}>
                <h2 className="shr-h2" id={headingId} tabIndex={-1}>{standingsHeading(t)}</h2>
                <SharedRows rows={rest} name={name} colour={a.colour} openKeys={playedKeys} phone={false} />
              </section>
            )}
            {groups.length > 0 && (
              <section>
                {groups.map((g) => (
                  <div key={g.key} className="shr-pos">
                    <h2 className="shr-h2">{positionsHeading(sportName(g.key), t)}</h2>
                    <SharedRows rows={[g]} name={name} colour={a.colour} openKeys={new Set([g.key])} phone={false}
                      caption={positionsHeading(sportName(g.key), t)} />
                  </div>
                ))}
                <PlaysLine source={source} t={t} />
              </section>
            )}
          </div>
        )}
        <Ask latest={source.latest} t={t} />
      </main>
    </>
  );
}

type TabId = 'standings' | 'card';

function PhoneView({ source, t }: { source: AthleteSource; t: Translate }) {
  const { sportName } = useSportName();
  const { model, board, label } = useScorecardData(source);
  const [tab, setTab] = useState<TabId>('standings');
  const base = useId();
  const refs = { standings: useRef<HTMLButtonElement>(null), card: useRef<HTMLButtonElement>(null) };
  const a = source.athlete;
  const name = a?.name ?? '';
  const text = tabsText(t);
  const top = useMemo(() => topSports(source.results?.rows ?? [], SHARED_TOP), [source.results]);
  const groups = useMemo(() => playedGroups(source), [source]);
  const playedKeys = useMemo(() => new Set(groups.map((g) => g.key)), [groups]);
  const first = model.board.tiles[0];

  const choose = (next: TabId, focus = false) => {
    setTab(next);
    if (focus) refs[next].current?.focus();
  };
  const onKey = (event: KeyboardEvent) => {
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      choose(tab === 'standings' ? 'card' : 'standings', true);
    } else if (event.key === 'Home' || event.key === 'End') {
      event.preventDefault();
      choose(event.key === 'Home' ? 'standings' : 'card', true);
    }
  };

  if (!a || !a.name) return null;
  const tabButton = (id: TabId, title: string) => (
    <button type="button" role="tab" id={`${base}-${id}`} aria-selected={tab === id} aria-controls={`${base}-${id}-panel`}
      tabIndex={tab === id ? 0 : -1} className={tab === id ? 'on' : undefined} ref={refs[id]} onClick={() => choose(id)} onKeyDown={onKey}>
      {title}
    </button>
  );

  return (
    <>
      <StickyStrip model={model} no1={board === 'ranked' && first ? sportName(first.key) : null} t={t} />
      <main className="sc-phone shr-phone" id="main">
        <h1 className="shr-sr">{cardTitle(name, t)}</h1>
        <div className="shr-tabs" role="tablist" aria-label={text.label}>
          {tabButton('standings', text.standings)}
          {tabButton('card', text.card)}
        </div>
        {tab === 'standings' ? (
          <div role="tabpanel" id={`${base}-standings-panel`} aria-labelledby={`${base}-standings`} tabIndex={-1}>
            <h2 className="shr-sr">{standingsAllHeading(t)}</h2>
            {top.length > 0
              ? <SharedRows rows={top} name={name} colour={a.colour} openKeys={playedKeys} phone />
              : <p className="shr-note">{notRankedText(name, t)}</p>}
            {groups.filter((g) => !top.some((r) => r.key === g.key)).map((g) => (
              <div key={g.key} className="shr-pos">
                <h2 className="shr-h2">{positionsHeading(sportName(g.key), t)}</h2>
                <SharedRows rows={[g]} name={name} colour={a.colour} openKeys={new Set([g.key])} phone caption={positionsHeading(sportName(g.key), t)} />
              </div>
            ))}
            <PlaysLine source={source} t={t} />
          </div>
        ) : (
          <div role="tabpanel" id={`${base}-card-panel`} aria-labelledby={`${base}-card`} tabIndex={-1}>
            <ScoreSheet model={model} name={name} athleteId={null} label={label} t={t} readOnly />
            <Ask latest={source.latest} t={t} />
          </div>
        )}
      </main>
    </>
  );
}
