import type { ReactNode } from 'react';

import { CardFrame, Tag, VhIcon } from '../../components/vh';
import type { GrowthData } from '../../domain/growthData';

import { DASH, type GrowthText, oneDp } from './growthCopy';

export interface BmiPairProps {
  data: GrowthData;
  text: GrowthText;
  /** "Add weight" when there is no weight yet; left out: no link (a read-only view). */
  onAddWeight?: () => void;
}

function Half({ label, tag, value, note, sample, testId, children }: {
  label: string; tag?: ReactNode; value: string; note: string; sample?: boolean; testId: string; children?: ReactNode;
}) {
  return (
    <div className={sample ? 'gr-bmi__half gr-bmi__half--sample' : 'gr-bmi__half'} data-testid={testId}>
      <span className="gr-bmi__k">{label}{tag}</span>
      <span className="gr-bmi__v">{value}</span>
      <span className="gr-bmi__d">{note}</span>
      {children}
    </div>
  );
}

/**
 * BMI today and at 18 as one pair (p08 Growth C): plain navy figures, no bands; the one at 18 wears "Estimate".
 * Without a weight (or a height) both read "—" with what they need; "Add weight" opens the weight slip. Adults:
 * today only. G6's sample flags make either half a hatched sample.
 */
export function BmiPair({ data, text, onAddWeight }: BmiPairProps) {
  const { state, metrics } = data;
  const latest = data.heights[data.heights.length - 1];
  const noHeight = state.kind === 'noHeight';
  const needs = noHeight && state.noWeight ? text('needsBoth') : noHeight ? text('needsHeight') : state.noWeight ? text('needsWeight') : null;

  const sampleToday = !!data.sample?.bmi;
  const sampleAt18 = !!data.sample?.bmiAt18;
  const todayValue = (needs && !sampleToday) || metrics.bmi === null ? DASH : oneDp(metrics.bmi);
  const todayNote = sampleToday
    ? text('sampleNote')
    : needs ?? (metrics.bmi === null || !latest || !data.latestWeight
      ? text('notYet')
      : text('bmiFrom', { kg: String(data.latestWeight.kg), cm: String(latest.cm) }));
  const at18Value = (needs && !sampleAt18) || metrics.bmiAt18 === null ? DASH : oneDp(metrics.bmiAt18);
  const at18Note = sampleAt18 ? text('sampleNote') : needs ?? (metrics.bmiAt18 === null ? text('notYet') : text('bmiUsualPath'));

  return (
    <CardFrame className="gr-bmi" component="section">
      <h2 className="gr-lab">{text('bmiTitle')}</h2>
      <div className={state.adult ? 'gr-bmi__row gr-bmi__row--one' : 'gr-bmi__row'}>
        <Half testId="growth-bmi-today" label={text('bmiToday')} value={todayValue} note={todayNote} sample={sampleToday}
          tag={sampleToday ? <Tag>{text('sample')}</Tag> : undefined}>
          {state.noWeight && onAddWeight && (
            <button type="button" className="gr-lkbtn" onClick={onAddWeight}>{text('addWeight')}</button>
          )}
        </Half>
        {!state.adult && (
          <>
            <VhIcon name="arrow-right" className="gr-bmi__arrow" />
            <Half testId="growth-bmi-at-18" label={text('bmiAt18')} value={at18Value} note={at18Note} sample={sampleAt18}
              tag={<Tag variant={sampleAt18 ? 'default' : 'est'}>{text(sampleAt18 ? 'sample' : 'estimate')}</Tag>} />
          </>
        )}
      </div>
      <p className="gr-fine">{text('bmiFoot')}</p>
    </CardFrame>
  );
}
