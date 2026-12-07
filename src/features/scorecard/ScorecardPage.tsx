import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

import { KeepCard } from '../../components/guest/KeepCard';
import type { AthleteSource } from '../../domain/athlete';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { signInPath } from '../../routing/returnPath';
import { useCurrentAthlete } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { announceServerError, clearServerError } from '../../stores/ConnectionStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { openAccountPrompt } from '../guest/accountPrompt';
import { clearGuestCard } from '../guest/clearCard';
import { PHONE_QUERY } from '../shell/useShell';
import { announceFailure } from '../states/serverErrorStrip';

import { scorecardTitle } from './boardCopy';
import { openEntrySlip, setTraySlot, useEntrySlipStore } from './entrySlipStore';
import { GrowthLine } from './GrowthLine';
import type { ScoreBox } from './model';
import { SaveBar } from './SaveBar';
import { AddChildButton, Scoreboard } from './Scoreboard';
import { ScorecardCard } from './ScorecardCard';
import { ScorecardSkeleton } from './ScorecardSkeleton';
import { ScoreSheet } from './ScoreSheet';
import { StickyStrip } from './StickyStrip';
import type { Translate } from './translate';
import { useScorecardData } from './useScorecardData';

import './scorecard.css';

/**
 * `/scorecard` (G1-C4): the current athlete's scorecard, as scorecard C draws it. Reads the athlete only through
 * useCurrentAthlete(), so signed-in parents, guests (G6-C3: the card on this device) and the shared link (G6, read-only)
 * get the same page.
 */
export function ScorecardPage() {
  const source = useCurrentAthlete();
  return (
    <VhThemeProvider className="sc-page">
      <ScorecardView source={source} />
    </VhThemeProvider>
  );
}

/**
 * The source as the page draws it: right after a save, the values the save returned, until the source itself moves on
 * (G1-C5: "the page redraws from the returned values").
 */
function useSavedOverlay(source: AthleteSource): AthleteSource {
  const outcome = useEntrySlipStore((s) => s.outcome);
  return useMemo(() => {
    if (!outcome || outcome.athleteId !== source.athleteId) return source;
    if (outcome.base.latest !== source.latest || outcome.base.results !== source.results) return source;
    return { ...source, latest: outcome.latest, results: outcome.results };
  }, [outcome, source]);
}

export function ScorecardView({ source: given }: { source: AthleteSource }) {
  const source = useSavedOverlay(given);
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { sportName } = useSportName();
  const { model, status, board, label, retryMeasures } = useScorecardData(source);
  const name = source.athlete?.name ?? null;
  const readOnly = source.readOnly;
  const { athleteId } = source;
  const navigate = useNavigate();
  // The signed-out save bar's "Sign in" (G1-C6): back to this page after signing in (G6-C7); kept stamps flush after.
  const { pathname, search } = useLocation();
  const signIn = useCallback(() => navigate(signInPath({ next: `${pathname}${search}` })), [navigate, pathname, search]);

  const retry = useCallback(() => { source.refresh().catch(() => undefined); }, [source]);

  // Evaluation failed: the announcer strip says so with Retry (G6-C7, p14 B; the short message for the failure from
  // apiErrors, never the server's text); the band keeps the last tiles it had (B0), or says it couldn't work them
  // out. A re-evaluation that failed after a save keeps the last results and their error.
  const evaluationError = useAthleteStore((s) => (given.kind === 'signedIn' && athleteId ? s.results[athleteId]?.error ?? null : null));
  const evaluationFailed = board === 'failed';
  const failedLead = t('states.serverError.scorecard');
  const keptLast = t('states.serverError.keptLast');
  useEffect(() => {
    if (evaluationError) announceFailure(evaluationError, { source: 'scorecard', lead: failedLead, retry }, t);
    else if (evaluationFailed) announceServerError({ source: 'scorecard', lead: failedLead, rest: keptLast, retry });
    return () => clearServerError('scorecard');
  }, [evaluationError, evaluationFailed, athleteId, failedLead, keptLast, retry, t]);

  const onOpenBox = useCallback((box: ScoreBox) => {
    if (!athleteId || readOnly) return;
    void openEntrySlip({ athleteId, measure: box.measure });
  }, [athleteId, readOnly]);

  if (status === 'loading') {
    return <ScorecardSkeleton phone={phone} label={t('scorecard.page.loading', { defaultValue: 'Loading the scorecard' })} />;
  }
  if (status === 'measuresFailed' || status === 'valuesFailed') {
    return (
      <div className={phone ? 'sc-phone' : 'sc-pad'}>
        <h1 className="sc-sr">{scorecardTitle(name, t)}</h1>
        <div className="sc-problem" role="alert">
          <p>{name
            ? t('scorecard.page.failed', { defaultValue: 'Couldn’t load {{name}}’s card just now.', name })
            : t('scorecard.page.failedNoName', { defaultValue: 'Couldn’t load the card just now.' })}</p>
          <button type="button" onClick={status === 'measuresFailed' ? retryMeasures : retry}>
            {t('scorecard.board.retry', { defaultValue: 'Try again' })}
          </button>
        </div>
      </div>
    );
  }

  const shared = { model, name, athleteId, label, t, readOnly, onOpenBox };
  const heightAt18 = source.results?.metrics.height_at_18 ?? null;
  // A guest's card (G6-C3): "Kept on this device · 4 boxes" with Clear card, and "Add another child" asks for an account.
  const guest = source.kind === 'guest'
    ? { count: Object.values(source.latest).filter((v) => v.source === 'Home' && v.value !== null).length, onClear: clearGuestCard }
    : undefined;
  const addChild = guest ? () => openAccountPrompt('add-athlete') : undefined;
  const end = (
    <>
      <GrowthLine heightAt18={heightAt18} name={name} t={t} link={!readOnly} />
      {guest && <KeepCard name={name} boxes={guest.count} />}
      {!readOnly && <SaveBar name={name} athleteId={athleteId} t={t} phone={phone} onSignIn={signIn} guest={guest} />}
    </>
  );

  if (phone) {
    const first = model.board.tiles[0];
    return (
      <>
        <StickyStrip model={model} no1={board === 'ranked' && first ? sportName(first.key) : null} t={t} />
        <div className="sc-phone">
          <div>
            <h1>{scorecardTitle(name, t)}</h1>
            <p className="sc-phone__sub">
              {t('scorecard.page.subPhone', { defaultValue: 'One line per box.' })}
              {addChild && <> <AddChildButton t={t} onClick={addChild} /></>}
            </p>
          </div>
          <ScoreSheet {...shared} />
          {end}
        </div>
      </>
    );
  }

  return (
    <>
      <Scoreboard model={model} name={name} colour={source.athlete?.colour ?? null} t={t} sportName={sportName} board={board} onRetry={retry}
        onAddChild={addChild} />
      <div className="sc-pad">
        <ScorecardCard {...shared} profileEditable={source.kind === 'signedIn'} />
        {/* The entry slip's tray (G1-C5): EntrySlipHost draws the open slip here on the desktop layout. */}
        {!readOnly && <div className="sc-tray" ref={setTraySlot} />}
        <div className="sc-endrow">{end}</div>
      </div>
    </>
  );
}
