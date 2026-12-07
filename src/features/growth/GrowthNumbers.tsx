import type { ReactNode } from 'react';

import { Tag } from '../../components/vh';
import { shortDate } from '../../domain/dates';
import { aboutCm, signedCm, sinceWords } from '../../domain/growth';
import type { GrowthData } from '../../domain/growthData';
import type { Translate } from '../../domain/translate';

import { DASH, type GrowthText, oneDp } from './growthCopy';

/** overlay: on the wide chart (desktop); card: above the chart (600 to 1199 px); phone: the two height numbers. */
export type GrowthNumbersVariant = 'overlay' | 'card' | 'phone';

export interface GrowthNumbersProps {
  data: GrowthData;
  variant: GrowthNumbersVariant;
  text: GrowthText;
  t: Translate;
}

function Num({ label, tag, value, note, hero = false, sample = false, testId }: {
  label: string; tag?: ReactNode; value: ReactNode; note?: string; hero?: boolean; sample?: boolean; testId: string;
}) {
  const cls = ['gr-num', hero && 'gr-num--hero', sample && 'gr-num--sample'].filter(Boolean).join(' ');
  return (
    <div className={cls} data-testid={testId}>
      <span className="gr-num__k">{label}{tag}</span>
      <span className={hero ? 'gr-num__v' : 'gr-num__v gr-num__v--s'}>{value}</span>
      {note && <span className="gr-num__d">{note}</span>}
    </div>
  );
}

/**
 * The growth numbers (p08 Growth C): projected height at 18 (the headline), growth velocity and, on wider screens,
 * the gain since the first height. Projected values wear the "Estimate" tag, the phone's velocity too (brand rule;
 * the phone design draws none). Adults: "Projections stop at 18." instead of the two estimates. G6's sample flags turn
 * velocity into a hatched sample.
 */
export function GrowthNumbers({ data, variant, text, t }: GrowthNumbersProps) {
  const { state } = data;
  const phone = variant === 'phone';
  const noHeight = state.kind === 'noHeight';
  const estimate = <Tag variant="est">{text('estimate')}</Tag>;
  const unit = (u: string) => <small>{u}</small>;

  const about = aboutCm(data.metrics.heightAt18);
  const sampleHero = !!data.sample?.heightAt18;
  const hero = (
    <Num hero testId="growth-height-at-18" label={text('heightAt18')} sample={sampleHero} tag={sampleHero ? <Tag>{text('sample')}</Tag> : estimate}
      value={(!noHeight || sampleHero) && about !== null ? <><span className="gr-num__ab">{text('about')}</span>{about}{unit(text('cm'))}</> : DASH}
      note={sampleHero ? text('sampleNote') : noHeight ? text('needsHeight') : about === null ? text('notYet') : undefined} />
  );

  const sampleVelocity = !!data.sample?.velocity;
  const velocityValue = (!noHeight || sampleVelocity) && data.velocity !== null
    ? <>{oneDp(data.velocity)}{unit(text(phone ? 'cmPerYearShort' : 'cmPerYear'))}</>
    : DASH;
  const velocityNote = sampleVelocity
    ? text('sampleNote')
    : noHeight ? text('needsHeight') : data.velocity === null ? text('notYet') : phone ? undefined : text('velocityNote');
  const velocity = (
    <Num testId="growth-velocity" label={text(phone ? 'velocityShort' : 'velocity')} sample={sampleVelocity}
      tag={sampleVelocity ? <Tag>{text('sample')}</Tag> : estimate} value={velocityValue} note={velocityNote} />
  );

  // "Since 7 Feb": the measured gain, desktop and tablet only (as drawn). One height: "—", "needs a second height".
  const first = data.heights[0];
  const since = !phone && first ? (
    <Num testId="growth-since" label={text('since', { date: shortDate(data.since?.fromDate ?? first.date) })}
      value={data.since ? <>{signedCm(data.since.cm)}{unit(text('cm'))}</> : DASH}
      note={data.since ? sinceWords(data.since, t) : text('needsSecond')} />
  ) : null;

  return (
    <div className={`gr-nums gr-nums--${variant}`} data-testid="growth-numbers">
      {state.adult
        ? <p className="gr-nums__adult" data-testid="growth-adult">{text('adult')}</p>
        : <>{hero}{velocity}</>}
      {since}
    </div>
  );
}
