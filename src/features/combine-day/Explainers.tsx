import { LetterPatch, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import type { Translate } from '../scorecard/translate';

import { COMBINE_DAY_MEASURES } from './types';

const DESCRIPTION: Record<(typeof COMBINE_DAY_MEASURES)[number], string> = { shuttle_run: 'shuttle', throw: 'throw', kick: 'kick' };

/** "What Combine Day measures": the three events and what they add (names from the measure labels). */
export function WhatItAdds({ points, label, icon, t }: { points: number; label: (m: string) => string; icon: (m: string) => VhIconName; t: Translate }) {
  return (
    <section className="cd-box cd-adds" aria-labelledby="cd-adds-h">
      <h3 id="cd-adds-h"><VhIcon name="sharpen" />{t('combineDay.adds.title')}</h3>
      <ul>
        {COMBINE_DAY_MEASURES.map((m) => (
          <li key={m}>
            <VhIcon name={icon(m)} />
            <span><b>{label(m)}</b><small>{t(`combineDay.adds.${DESCRIPTION[m]}`)}</small></span>
          </li>
        ))}
      </ul>
      <p className="cd-adds__arrow">
        <LetterPatch letter="T" state="requested" size="sm" />
        <span>{t('combineDay.adds.arrow', { points })}</span>
      </p>
    </section>
  );
}

/** "What happens on the day": proposed words until Leonid writes the real ones (question 2). */
export function WhatHappens({ t }: { t: Translate }) {
  const k = (key: string) => t(`combineDay.day.${key}`);
  return (
    <section className="cd-box cd-day" aria-labelledby="cd-day-h">
      <h3 id="cd-day-h"><VhIcon name="clock" />{k('title')} <span className="cd-tag">{k('placeholder')}</span></h3>
      <ol>
        <li><b>{k('step1Lead')}</b> {k('step1')}</li>
        <li><b>{k('step2Lead')}</b> {k('step2')}</li>
        <li><b>{k('step3Lead')}</b> {k('step3')}</li>
      </ol>
      <p className="cd-fine"><b>{k('bringLead')}</b> {k('bring')}</p>
    </section>
  );
}
