import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { useId } from 'react';

import { VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import type { Translate } from '../scorecard/translate';

import { namesText } from './copy';
import { ProblemNote, RequestFields, RequestSummary } from './RequestParts';
import type { RequestFlow } from './useRequestFlow';

export interface PhoneRequestProps {
  flow: RequestFlow;
  athletes: readonly AthleteView[];
  requestedOn?: (athleteId: string) => string | null;
  t: Translate;
}

/**
 * The request on a phone (design 2 to 4): ticking an athlete swaps the bottom tabs for a bar "Leo and Ava ticked ·
 * Next: days and phone"; the next steps are one full screen each ("Request · 2 of 3", "Cancel" at the top).
 */
export function PhoneRequest({ flow, athletes, requestedOn, t }: PhoneRequestProps) {
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.bar.${key}`, options);
  const titleId = useId();
  const who = athletes.filter((a) => flow.ticked.includes(a.id));
  const names = namesText(who.map((a) => a.name ?? ''), t);
  const confirm = flow.stage === 'confirm';
  const retry = () => { void flow.send(); };

  return (
    <>
      {who.length > 0 && !flow.phoneOpen && (
        <div className="cd-pbar" role="region" aria-label={k('for', { names })}>
          <span>{k('phoneTicked', { names })}</span>
          <Button variant="contained" color="primary" endIcon={<VhIcon name="arrow-right" />} onClick={flow.openPhone}>{k('phoneNext')}</Button>
        </div>
      )}
      {flow.phoneOpen && who.length > 0 && (
        <Dialog open fullScreen aria-labelledby={titleId} onClose={flow.closePhone} PaperProps={{ className: 'cd-psteps' }}>
          <VhThemeProvider className="cd-psteps__in">
            <div className="cd-psteps__top">
              <button type="button" className="cd-link" onClick={flow.closePhone}>{k('phoneCancel')}</button>
              <span>{k('phoneStep', { n: confirm ? 3 : 2 })}</span>
              <span aria-hidden="true" />
            </div>
            <div className="cd-psteps__body">
              <h2 id={titleId}>{confirm ? k('phoneConfirmTitle') : k('phoneDaysTitle')}</h2>
              {flow.problem && <ProblemNote problem={flow.problem} athletes={athletes} requestedOn={requestedOn} onRetry={retry} t={t} />}
              {confirm ? (
                <>
                  <RequestSummary flow={flow} athletes={athletes} t={t} />
                  <p className="cd-note"><VhIcon name="info" /><span>{k('phoneNote')}</span></p>
                </>
              ) : (
                <RequestFields flow={flow} t={t} />
              )}
            </div>
            <div className="cd-psteps__foot">
              {confirm ? (
                <>
                  <Button variant="contained" color="gold" fullWidth startIcon={<VhIcon name="check" />} disabled={flow.sending} onClick={retry}>
                    {flow.sending ? k('sending') : k('send')}
                  </Button>
                  <button type="button" className="cd-link" onClick={flow.back}>{k('back')}</button>
                </>
              ) : (
                <Button variant="contained" color="primary" fullWidth endIcon={<VhIcon name="arrow-right" />} onClick={() => { flow.next(); }}>{k('next')}</Button>
              )}
            </div>
          </VhThemeProvider>
        </Dialog>
      )}
    </>
  );
}
