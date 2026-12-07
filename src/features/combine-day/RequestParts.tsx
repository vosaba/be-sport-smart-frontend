// The pieces of the request bar shared by the desktop tray and the phone's steps (G5-C8): the fields of step 2, the
// summary of step 3, and what went wrong when sending.
import Button from '@mui/material/Button';
import { useId } from 'react';

import { AthleteAvatar, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { shortDate } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { apiErrorMessage } from '../../helpers/apiErrors';
import type { Translate } from '../scorecard/translate';

import { daysText, namesText } from './copy';
import { DayChips } from './DayChips';
import type { RequestFlow, SendProblem } from './useRequestFlow';

/** Step 2: preferred days, ZIP code, contact phone. Errors show once the parent tried to go on. */
export function RequestFields({ flow, t, className }: { flow: RequestFlow; t: Translate; className?: string }) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.bar.${key}`, options);
  const e = (key: string) => t(`combineDay.errors.${key}`);
  const ids = { days: useId(), zip: useId(), phone: useId() };
  const { errors, showErrors } = flow;
  const daysBad = showErrors && errors.days;
  const zipBad = showErrors && errors.zip;
  const phoneBad = showErrors && errors.phone !== null;
  return (
    <div className={className ?? 'cd-fields'}>
      <div className="cd-field cd-field--days">
        <span className="cd-label" id={`${ids.days}-l`}>{k('days')}</span>
        <DayChips value={flow.days} onChange={flow.setDays} label={k('daysGroup')} invalid={daysBad}
          describedBy={daysBad ? `${ids.days}-e` : `${ids.days}-h`} />
        {daysBad
          ? <span className="cd-err" id={`${ids.days}-e`}><VhIcon name="info" />{e('days')}</span>
          : <span className="cd-hint" id={`${ids.days}-h`}>{k('daysHint')}</span>}
      </div>
      <div className="cd-field">
        <label className="cd-label" htmlFor={ids.zip}>{k('zip')}</label>
        <input id={ids.zip} className={zipBad ? 'cd-input cd-input--bad' : 'cd-input'} type="text" inputMode="text" autoComplete="postal-code"
          value={flow.zip} maxLength={10} placeholder={k('zipPlaceholder')} onChange={(ev) => flow.setZip(ev.target.value)}
          aria-invalid={zipBad || undefined} aria-describedby={zipBad ? `${ids.zip}-e` : `${ids.zip}-h`} />
        {zipBad
          ? <span className="cd-err" id={`${ids.zip}-e`}><VhIcon name="info" />{e('zip')}</span>
          : <span className="cd-hint" id={`${ids.zip}-h`}>{k('zipHint')}</span>}
      </div>
      <div className="cd-field">
        <label className="cd-label" htmlFor={ids.phone}>{k('phone')}</label>
        <input id={ids.phone} className={phoneBad ? 'cd-input cd-input--bad' : 'cd-input'} type="tel" autoComplete="tel"
          value={flow.phone} maxLength={20} onChange={(ev) => flow.setPhone(ev.target.value)}
          aria-invalid={phoneBad || undefined} aria-describedby={phoneBad ? `${ids.phone}-e` : `${ids.phone}-h`} />
        {phoneBad
          ? <span className="cd-err" id={`${ids.phone}-e`}><VhIcon name="info" />{errors.phone === 'chars' ? e('phoneChars') : e('phone')}</span>
          : <span className="cd-hint" id={`${ids.phone}-h`}>{k('phoneHint')}</span>}
      </div>
    </div>
  );
}

/** Step 3: who, days, ZIP and phone as one small table (design `cq-sum`). */
export function RequestSummary({ flow, athletes, t }: { flow: RequestFlow; athletes: readonly AthleteView[]; t: Translate }) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.bar.${key}`, options);
  const who = athletes.filter((a) => flow.ticked.includes(a.id));
  return (
    <dl className="cd-sum">
      <div>
        <dt>{k('summaryWho')}</dt>
        <dd>
          <span className="cd-avs" aria-hidden="true">{who.map((a) => <AthleteAvatar key={a.id} name={a.name ?? ''} colour={a.colour} size="sm" />)}</span>
          {namesText(who.map((a) => a.name ?? ''), t)}
        </dd>
      </div>
      <div><dt>{k('summaryDays')}</dt><dd>{daysText(flow.days)}</dd></div>
      <div><dt>{k('summaryNear')}</dt><dd>{k('summaryNearValue', { zip: flow.zip.trim() })}</dd></div>
      <div><dt>{k('summaryPhone')}</dt><dd>{flow.phone.trim()}</dd></div>
    </dl>
  );
}

/** What went wrong when sending: named kindly, with Retry where trying again can help. */
export function ProblemNote({ problem, athletes, requestedOn, onRetry, t }: {
  problem: SendProblem; athletes: readonly AthleteView[]; requestedOn?: (athleteId: string) => string | null; onRetry: () => void; t: Translate;
}) {
  const e = (key: string, options?: Record<string, unknown>) => t(`combineDay.errors.${key}`, options);
  let text: string;
  let retry = false;
  if (problem.kind === 'already') {
    const named = problem.athleteIds.map((id) => athletes.find((a) => a.id === id)).filter((a): a is AthleteView => !!a);
    const date = problem.requestedOn ?? (named[0] && requestedOn ? requestedOn(named[0].id) : null);
    text = e('already', {
      names: namesText(named.map((a) => a.name ?? ''), t) || t('family.page.namesMany', { count: problem.athleteIds.length }),
      has: named.length > 1 ? e('alreadyHave') : e('alreadyHas'),
      when: date ? e('alreadyWhen', { date: shortDate(date) }) : '',
      them: named.length === 1 ? pronounsFor(named[0].gender).object : 'them',
    });
  } else if (problem.kind === 'limit') {
    text = e('limit');
  } else if (problem.kind === 'offline') {
    text = `${e('sendFailedLead')} ${e('offline')}`;
    retry = true;
  } else {
    text = `${e('sendFailedLead')} ${apiErrorMessage(problem.error, t)}`;
    retry = true;
  }
  return (
    <div className="cd-problem" role="alert">
      <VhIcon name={problem.kind === 'offline' ? 'offline' : 'info'} />
      <span>{text}</span>
      {retry && <Button size="small" variant="outlined" startIcon={<VhIcon name="reschedule" />} onClick={onRetry}>{e('retry')}</Button>}
    </div>
  );
}
