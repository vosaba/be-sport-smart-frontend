import Button from '@mui/material/Button';

import { AthleteAvatar, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import type { Translate } from '../scorecard/translate';

import { namesText } from './copy';
import { ProblemNote, RequestFields, RequestSummary } from './RequestParts';
import type { RequestFlow } from './useRequestFlow';

export interface RequestTrayProps {
  flow: RequestFlow;
  athletes: readonly AthleteView[];
  /** Where the request date of an athlete is, for "Mia already has a request (5 Dec)". */
  requestedOn?: (athleteId: string) => string | null;
  t: Translate;
}

/**
 * The request bar under the cards (design `tray`): idle ("Tick an athlete above to start"), open with step 2 (days,
 * ZIP, phone) or step 3 (check and send), and the green receipt after sending. Step 1 is the ticks on the cards.
 */
export function RequestTray({ flow, athletes, requestedOn, t }: RequestTrayProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.bar.${key}`, options);
  const who = athletes.filter((a) => flow.ticked.includes(a.id));
  const names = namesText(who.map((a) => a.name ?? ''), t);
  const stage = flow.stage;
  const retry = () => { void flow.send(); };

  if (who.length === 0) {
    const sent = stage === 'sent' && flow.sentIds.length > 0;
    if (sent) {
      const sentNames = athletes.filter((a) => flow.sentIds.includes(a.id)).map((a) => a.name ?? '');
      return (
        <div className="cd-tray cd-tray--sent" role="status">
          <VhIcon name="check" />
          <span><b>{k('sent')}</b> {k(sentNames.length === 1 ? 'sentOne' : 'sentMany', { names: namesText(sentNames, t) })}</span>
        </div>
      );
    }
    return (
      <>
        {/* A refusal that took the only ticked athlete out ("Mia already has a request") stays on screen. */}
        {flow.problem && <ProblemNote problem={flow.problem} athletes={athletes} requestedOn={requestedOn} onRetry={retry} t={t} />}
        <div className="cd-tray cd-tray--idle">
          <VhIcon name="ticket" />
          <span><b>{k('idleLead')}</b> {k('idleText')}</span>
        </div>
      </>
    );
  }

  const confirm = stage === 'confirm';
  const steps: { key: string; label: string; state: 'done' | 'on' | 'todo' }[] = [
    { key: 'athletes', label: k('stepAthletes'), state: 'done' },
    { key: 'days', label: k('stepDays'), state: confirm ? 'done' : 'on' },
    { key: 'confirm', label: k('stepConfirm'), state: confirm ? 'on' : 'todo' },
  ];
  const changeWho = () => document.querySelector<HTMLInputElement>('.cd-pick__input')?.focus();

  return (
    <section className="cd-tray cd-tray--open" aria-label={k('for', { names })}>
      <header className="cd-tray__h">
        <span className="cd-avs" aria-hidden="true">{who.map((a) => <AthleteAvatar key={a.id} name={a.name ?? ''} colour={a.colour} size="sm" />)}</span>
        <b>{k('for', { names })}</b>
        <button type="button" className="cd-link cd-link--light" onClick={changeWho} aria-label={k('changeAria')}>{k('change')}</button>
        <span className="cd-sp" />
        <ol className="cd-steps" aria-label={k('stepsLabel')}>
          {steps.map((s, i) => (
            <li key={s.key} className={`cd-steps__i cd-steps__i--${s.state}`} aria-current={s.state === 'on' ? 'step' : undefined}>
              <b aria-hidden="true">{s.state === 'done' ? <VhIcon name="check" /> : i + 1}</b>{s.label}
            </li>
          ))}
        </ol>
      </header>
      <div className="cd-tray__b" aria-live="polite">
        {flow.problem && <ProblemNote problem={flow.problem} athletes={athletes} requestedOn={requestedOn} onRetry={retry} t={t} />}
        {confirm ? (
          <div className="cd-tray__c">
            <RequestSummary flow={flow} athletes={athletes} t={t} />
            <div className="cd-go">
              <Button variant="contained" color="gold" startIcon={<VhIcon name="check" />} disabled={flow.sending} onClick={retry}>
                {flow.sending ? k('sending') : k('send')}
              </Button>
              <button type="button" className="cd-link" onClick={flow.back}>{k('back')}</button>
              <span className="cd-fine">{k('promise')}</span>
            </div>
          </div>
        ) : (
          <div className="cd-tray__f">
            <RequestFields flow={flow} t={t} className="cd-fields cd-fields--row" />
            <div className="cd-go">
              <Button variant="contained" color="primary" endIcon={<VhIcon name="arrow-right" />} onClick={() => { flow.next(); }}>{k('next')}</Button>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}

/** A guest's bar: "Request Combine Day" asks for a free account (G6-C4's prompt keeps the card). */
export function GuestTray({ onRequest, t }: { onRequest: () => void; t: Translate }) {
  const k = (key: string) => t(`combineDay.bar.${key}`);
  return (
    <div className="cd-tray cd-tray--idle">
      <VhIcon name="ticket" />
      <span><b>{k('idleLead')}</b> {k('idleGuest')}</span>
      <Button variant="contained" color="gold" startIcon={<VhIcon name="ticket" />} onClick={onRequest}>{k('requestButton')}</Button>
    </div>
  );
}
