import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { type CSSProperties, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { AthleteAvatar, athleteColourStyle, EmptyState, LetterPatch, VhIcon } from '../../components/vh';
import { now } from '../../domain/clock';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useMeasureHelpers } from '../../hooks/useMeasureHelpers';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { usePreselectedAthleteId } from '../../routing/linkParam';
import { useCurrentAthlete, useFamilyResults } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { openAccountPrompt } from '../guest/accountPrompt';
import type { Translate } from '../scorecard/translate';
import { PHONE_QUERY } from '../shell/useShell';
import { AthletesLoadError } from '../states/AthletesLoadError';
import { PageLoading } from '../states/PageLoading';
import { announceFailure, clearServerError } from '../states/serverErrorStrip';

import { AthleteCombineCard, type CardActions } from './AthleteCombineCard';
import { CancelDialog } from './CancelDialog';
import { type AthleteCombineDay, athleteCombineDay } from './combineDayStatus';
import { WhatHappens, WhatItAdds } from './Explainers';
import { PhoneRequest } from './PhoneRequest';
import { GuestTray, RequestTray } from './RequestTray';
import { RescheduleDialog } from './RescheduleDialog';
import { useRequestFlow } from './useRequestFlow';

import './combineDay.css';

type DialogState = { kind: 'reschedule' | 'cancel'; requestId: string; ticketId: string } | null;

/**
 * `/combine-day` (G5-C8, p09 option C): one card per athlete in their colour, each saying where Combine Day stands for
 * them (a tick box, the request, the ticket, results on their way, the results); ticking opens the request bar
 * under the cards (days, ZIP, phone, then check and send). A guest reads it all; "Request" asks for an account.
 */
export function CombineDayPage() {
  const account = useAccountKind();
  if (account === 'loading') return <PageLoading />;
  return (
    <VhThemeProvider className="cd-page">
      {account === 'guest' ? <GuestView /> : <ParentView />}
    </VhThemeProvider>
  );
}

function useCopy(): Translate {
  const { t } = useStaticTranslation();
  return useCallback((key, options) => t(key, options ?? {}) as string, [t]);
}

function Heading({ phone, t }: { phone: boolean; t: Translate }) {
  return (
    <div className="cd-head">
      <h1>{phone ? t('combineDay.page.phoneTitle') : t('combineDay.page.title')}</h1>
      <p>{phone ? t('combineDay.page.phoneSub') : t('combineDay.page.sub')}</p>
    </div>
  );
}

/** The points the timed events add: the facility measures' share of the 100 (35 on today's formulas). */
const facilityPoints = (measures: readonly { atFacility: boolean; points: number | null }[]): number =>
  measures.filter((m) => m.atFacility).reduce((sum, m) => sum + (m.points ?? 0), 0);

function Explainers({ t }: { t: Translate }) {
  const measures = useMeasureHelpers();
  const points = facilityPoints(measures.measures) || 35;
  return (
    <div className="cd-bottom">
      <WhatItAdds points={points} label={measures.label} icon={measures.icon} t={t} />
      <WhatHappens t={t} />
    </div>
  );
}

// ---------- a signed-in parent ----------

function ParentView() {
  const t = useCopy();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const navigate = useNavigate();
  const family = useFamilyResults();
  const measures = useMeasureHelpers();
  const preselect = usePreselectedAthleteId();
  const requests = useCombineDayStore((s) => s.requests);
  const minute = useCombineDayStore((s) => s.minute);
  const loadStatus = useCombineDayStore((s) => s.status);
  const loadError = useCombineDayStore((s) => s.error);
  const [dialog, setDialog] = useState<DialogState>(null);

  useEffect(() => { useCombineDayStore.getState().ensureLoaded(useAthleteStore.getState().sessionKey); }, []);

  const athletes = family.athletes;
  const states = useMemo(() => {
    const at = now();
    return new Map(athletes.map((a) => [a.id, athleteCombineDay(requests, a.id, at)] as const));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [athletes, requests, minute]);
  const listReady = loadStatus === 'ready';
  // Who can be ticked: no open request or ticket, and the list has loaded (or there is nothing to ask).
  const selectable = useMemo(
    () => (listReady ? athletes.filter((a) => ['none', 'cancelled'].includes(states.get(a.id)?.kind ?? 'none')).map((a) => a.id) : []),
    [athletes, states, listReady],
  );
  const solo = athletes.length === 1 && selectable.length === 1 ? selectable[0] : null;
  const flow = useRequestFlow({ selectable, preselect, newest: requests[0] ?? null, solo });

  // A failed refresh keeps the last list and says so in the announcer strip (G6-C7).
  const reload = useCallback(() => { void useCombineDayStore.getState().load(); }, []);
  useEffect(() => {
    if (loadError && loadStatus === 'ready') announceFailure(loadError, { source: 'combine-day', lead: t('combineDay.page.loadFailed'), retry: reload }, t);
    else clearServerError('combine-day');
    return () => clearServerError('combine-day');
  }, [loadError, loadStatus, reload, t]);

  // Results came in: fetch the athlete's coach values and standings once, so the card and the T patch agree.
  const refreshed = useRef(new Set<string>());
  useEffect(() => {
    for (const a of athletes) {
      const kind = states.get(a.id)?.kind;
      const stamped = Object.values(family.latestById[a.id] ?? {}).some((v) => v.source === 'Coach');
      if (kind === 'results' && !stamped && family.statusById[a.id] === 'ready' && !refreshed.current.has(a.id)) {
        refreshed.current.add(a.id);
        void useAthleteStore.getState().refreshAthlete(a.id);
      }
    }
  }, [athletes, states, family.latestById, family.statusById]);

  const requestedOn = useCallback((athleteId: string) => states.get(athleteId)?.request?.requestedOn ?? null, [states]);

  const startWith = flow.startWith;
  const actions: CardActions = useMemo(() => ({
    onReschedule: (s: AthleteCombineDay) => { if (s.request && s.ticket) setDialog({ kind: 'reschedule', requestId: s.request.id, ticketId: s.ticket.id }); },
    onCancel: (s: AthleteCombineDay) => { if (s.request && s.ticket) setDialog({ kind: 'cancel', requestId: s.request.id, ticketId: s.ticket.id }); },
    onRequestAgain: (athleteId: string) => startWith(athleteId),
    onSeeCard: (athleteId: string) => {
      useAthleteStore.getState().selectAthlete(athleteId, 'link');
      navigate(routes.scorecard);
    },
  }), [startWith, navigate]);

  if (family.listStatus === 'error') return <AthletesLoadError />;
  if (family.listStatus === 'loading') return <PageLoading />;

  if (athletes.length === 0) {
    return (
      <div className="cd-pad">
        <Heading phone={phone} t={t} />
        <div className="cd-empty">
          <EmptyState titleAs="h2" illustration={null} title={t('combineDay.empty.title')} text={t('combineDay.empty.text')}
            action={<Button variant="contained" color="primary" startIcon={<VhIcon name="family" />} onClick={() => navigate(routes.family)}>{t('combineDay.empty.go')}</Button>} />
        </div>
        <Explainers t={t} />
      </div>
    );
  }

  const named = athletes.map((a) => ({ ...a, name: a.name ?? '' }));
  const dialogRequest = dialog ? requests.find((r) => r.id === dialog.requestId) : undefined;
  const dialogTicket = dialogRequest?.tickets.find((x) => x.id === dialog?.ticketId);

  return (
    <div className="cd-pad">
      <Heading phone={phone} t={t} />
      {flow.stage === 'sent' && flow.sentIds.length > 0 && phone && <RequestTray flow={flow} athletes={named} t={t} />}
      {!listReady && (
        <div className="cd-skel-list" role="status" aria-label={t('combineDay.page.loading')} aria-busy="true">
          {loadStatus === 'error' ? (
            <div className="cd-problem" role="alert">
              <VhIcon name="offline" /><span>{t('combineDay.page.loadFailedFirst')}</span>
              <Button size="small" variant="outlined" startIcon={<VhIcon name="reschedule" />} onClick={reload}>{t('combineDay.page.retry')}</Button>
            </div>
          ) : (
            <>
              <span className="cd-skel" aria-hidden="true" /><span className="cd-skel" aria-hidden="true" /><span className="cd-skel" aria-hidden="true" />
            </>
          )}
        </div>
      )}
      <ul className="cd-grid" aria-label={t('combineDay.page.cards')}>
        {named.map((a) => (
          <li key={a.id}>
            <AthleteCombineCard athlete={a} family={family} ticked={flow.ticked.includes(a.id)} busy={flow.sending || !listReady}
              onToggle={flow.toggle} actions={actions} phone={phone} t={t}
              measure={{ label: measures.label, unit: measures.unit, icon: measures.icon }} />
          </li>
        ))}
      </ul>
      {!phone && <RequestTray flow={flow} athletes={named} requestedOn={requestedOn} t={t} />}
      {phone && <PhoneRequest flow={flow} athletes={named} requestedOn={requestedOn} t={t} />}
      <Explainers t={t} />
      {dialog?.kind === 'reschedule' && dialogRequest && dialogTicket && (
        <RescheduleDialog request={dialogRequest} ticket={dialogTicket} athletes={named} onClose={() => setDialog(null)} t={t} />
      )}
      {dialog?.kind === 'cancel' && dialogRequest && dialogTicket && (
        <CancelDialog request={dialogRequest} ticket={dialogTicket} athletes={named} onClose={() => setDialog(null)} t={t} />
      )}
    </div>
  );
}

// ---------- a guest ----------

function GuestView() {
  const t = useCopy();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const source = useCurrentAthlete();
  const measures = useMeasureHelpers();
  const points = facilityPoints(measures.measures) || 35;
  const athlete = source.athlete;
  const sharpness = source.results?.sharpness ?? 0;
  const ask = () => openAccountPrompt('combine-day');
  const name = athlete?.name ?? '';
  const style: CSSProperties | undefined = athlete ? athleteColourStyle(athlete.colour) : undefined;
  return (
    <div className="cd-pad">
      <Heading phone={phone} t={t} />
      {athlete ? (
        <ul className="cd-grid cd-grid--solo" aria-label={t('combineDay.page.cards')}>
          <li>
            <article className="cd-card cd-card--none" style={style} aria-label={name || t('combineDay.guest.cardName')}>
              <header className="cd-card__head-bar">
                <AthleteAvatar name={name || '?'} colour={athlete.colour} size={phone ? 'lg' : 'xl'} />
                <div className="cd-card__who"><h3>{name || t('combineDay.guest.cardName')}</h3><p>{athlete.age !== null ? athlete.age : ''}</p></div>
                <span className="cd-badge cd-badge--none"><VhIcon name="ticket" />{t('combineDay.card.badge.none')}</span>
              </header>
              <div className="cd-card__body">
                <div className="cd-t">
                  <LetterPatch letter="T" state="notStarted" size="lg" />
                  <div><b>{t('combineDay.card.eventT')}</b><small>{t('combineDay.card.tNone')}</small></div>
                  <span className="cd-sharp"><b>{sharpness}</b>{t('combineDay.card.outOf')}</span>
                </div>
                <p className="cd-card__p">
                  {t('combineDay.card.addsLead')}<b>{t('combineDay.card.addsStrong', { points: points })}</b>{t('combineDay.card.addsTail', { name: name || t('combineDay.guest.cardName') })}
                </p>
              </div>
            </article>
          </li>
        </ul>
      ) : (
        <p className="cd-note"><VhIcon name="info" /><span>{t('combineDay.empty.noGuestCard')}</span></p>
      )}
      <GuestTray onRequest={ask} t={t} />
      <Explainers t={t} />
    </div>
  );
}

