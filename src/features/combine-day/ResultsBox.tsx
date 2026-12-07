import { Stamp, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import type { Translate } from '../scorecard/translate';

import { COMBINE_DAY_MEASURES, type TicketResultValue } from './types';

export interface ResultsBoxProps {
  /** Coach values by measure; a measure without one is left out of the row. */
  values: readonly TicketResultValue[];
  label: (measure: string) => string;
  unit: (measure: string) => string;
  icon: (measure: string) => VhIconName;
  t: Translate;
}

/** The three coach-stamped values of a finished Combine Day (design `csts`): value with unit, DNT dashed. */
export function ResultsBox({ values, label, unit, icon, t }: ResultsBoxProps) {
  const byMeasure = new Map(values.map((v) => [v.measure, v]));
  return (
    <ul className="cd-csts">
      {COMBINE_DAY_MEASURES.filter((m) => byMeasure.has(m)).map((m) => {
        const v = byMeasure.get(m)!;
        return (
          <li key={m} className={v.didntTest ? 'cd-cst cd-cst--dnt' : 'cd-cst'}>
            <span className="cd-cst__l"><VhIcon name={icon(m)} />{label(m)}</span>
            {v.didntTest ? (
              <span className="cd-cst__v"><Stamp kind="dnt" short /> <em>{t('combineDay.results.dnt')}</em></span>
            ) : (
              <span className="cd-cst__v">{v.value}<small>{unit(m)}</small></span>
            )}
            <Stamp kind="coach" label={t('combineDay.results.coachAria')} />
          </li>
        );
      })}
    </ul>
  );
}
