// The "Road to 18" height chart (G3-C2, p08 Growth C): measured heights by age, today, and the estimate at 18.
// SVG, no library. The path to 18 is a straight dashed line with no tooltip between today and 18 (README architect
// decision 4: the formulas give only the end point); measured dots keep their <title>. Measured and estimated
// marks differ by more than colour: solid line and filled dots against a dashed line and a hollow end marker.
import { useLayoutEffect, useRef, useState, type MouseEvent, type ReactNode } from 'react';

import { CardFrame, VhIcon } from '../../components/vh';
import { shortDate, shortDateYear } from '../../domain/dates';
import type { Pronouns } from '../../domain/pronouns';
import type { Translate } from '../../domain/translate';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import {
  CHART_FRAME, chartDomain, chartScale, labelDate, placeLabels, type ChartVariant, type HeightChartPoint, type TwoLineLabel,
} from './heightChartModel';

import './heightChart.css';

export type { HeightChartPoint } from './heightChartModel';

export interface HeightChartProps {
  /** Measured heights, oldest first. */
  points: readonly HeightChartPoint[];
  /** The estimate at 18 (`height_at_18`); none when the formulas gave none. Adults never draw it. */
  projection?: { cm: number } | null;
  /** Today's age in years (to the day, like the points). 18 or more: measured points only. */
  todayAgeYears: number;
  variant: ChartVariant;
  /** The athlete's name, for the text alternative; null for a guest card without one. */
  name: string | null;
  /** From B3a's pronounsFor(gender): "how she is growing". */
  pronoun: Pronouns;
  /** The overlay (wide only): sits in the plot's upper-left corner on the surface colour. */
  children?: ReactNode;
  /**
   * With exactly one height: "Measure again around {dueOn} to see the line." from G1-C2's remeasureDue (`due`
   * true: "now"). `dueOn` null (guests) keeps the design's "in a few months". Leave it out to show no message.
   */
  oneHeightMessage?: { dueOn: string | null; due?: boolean };
  /** No height yet: what the plot says instead (G3-C3 passes the words and the add button). */
  emptyMessage?: ReactNode;
  /** The heights log the "Show as a table" link moves focus to. */
  tableId?: string;
  /** Drawing width in px; measured from the card when left out. */
  width?: number;
}

const DEFAULTS = {
  legendTitle: 'Height in cm, by age',
  measuredAtHome: 'Measured at home',
  estimatedPath: 'Estimated path to 18',
  measured: 'Measured',
  estimate: 'Estimate',
  showTable: 'Show as a table',
  today: 'today',
  ageInYears: 'age in years',
  endLabel: 'about {{cm}} cm',
  endSub: 'at 18 · estimate',
  endLabelSmall: 'about {{cm}}',
  endSubSmall: 'cm at 18',
  latestLabel: '{{cm}} cm',
  latestOf: '{{date}} · latest of {{count}}',
  onlyHeight: '{{date}} · the only height so far',
  point: '{{cm}} cm on {{date}}',
  pointCoach: '{{cm}} cm on {{date}}, measured by a coach',
  aria: '{{name}}’s height by age: {{points}}.',
  ariaNoName: 'Height by age: {{points}}.',
  ariaNone: 'no heights yet',
  ariaEstimate: 'Estimated height at 18: about {{cm}} cm.',
  oneHeightTitle: 'Measure again around {{date}} to see the line.',
  oneHeightTitleNoDate: 'Measure again in a few months to see the line.',
  oneHeightTitleDue: 'Measure again now to see the line.',
  oneHeightBody: 'One height gives the estimate at 18; two or more draw how {{subject}} is growing.',
  oneHeightBodyThey: 'One height gives the estimate at 18; two or more draw how they are growing.',
} as const;

type Key = keyof typeof DEFAULTS;

function useChartText(): (key: Key, options?: Record<string, unknown>) => string {
  const { t } = useStaticTranslation();
  const tr: Translate = (key, options) => t(key, options ?? {}) as string;
  return (key, options) => tr(`growth.chart.${key}`, { defaultValue: DEFAULTS[key], ...options });
}

/** The drawing width: the card's content width, measured (the design's width until measured, and in tests). */
function useMeasuredWidth(fallback: number, fixed?: number) {
  const ref = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(fixed ?? fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (fixed !== undefined || !el) return;
    const read = () => { if (el.clientWidth > 0) setWidth(Math.round(el.clientWidth)); };
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(read);
    observer.observe(el);
    return () => observer.disconnect();
  }, [fixed]);
  return { ref, width: fixed ?? width };
}

/** "Show as a table": moves focus to the heights log (G3-C3's `#heights`). */
function focusTable(e: MouseEvent<HTMLAnchorElement>, id: string) {
  const target = document.getElementById(id);
  if (!target) return;
  e.preventDefault();
  if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
  target.focus({ preventScroll: true });
  target.scrollIntoView?.({ block: 'start', behavior: 'smooth' });
}

function Label({ label, className }: { label: TwoLineLabel; className: string }) {
  return (
    <g className={className}>
      <text className="gc-lab" x={label.x} y={label.y} textAnchor={label.anchor}>{label.lines[0]}</text>
      <text className="gc-sub" x={label.x} y={label.subY} textAnchor={label.anchor}>{label.lines[1]}</text>
    </g>
  );
}

export function HeightChart({
  points, projection = null, todayAgeYears, variant, name, pronoun, children, oneHeightMessage, emptyMessage,
  tableId = 'heights', width: fixedWidth,
}: HeightChartProps) {
  const text = useChartText();
  const small = variant === 'small';
  const frame = CHART_FRAME[variant];
  const { ref, width } = useMeasuredWidth(frame.width, fixedWidth);

  const domain = chartDomain({ points, projection, todayAgeYears, variant });
  const scale = chartScale(domain, variant, width);
  const { X, Y, plot } = scale;
  const end = !domain.adult && projection && Number.isFinite(projection.cm) ? projection : null;
  const last = points.length ? points[points.length - 1] : null;
  const aboutCm = end ? Math.round(end.cm) : null;
  const cmText = (cm: number) => String(cm);

  const latestTexts: [string, string] | null = last
    ? [
      text('latestLabel', { cm: cmText(last.cm) }),
      small
        ? labelDate(last.date, variant)
        : points.length > 1
          ? text('latestOf', { date: labelDate(last.date, variant), count: points.length })
          : text('onlyHeight', { date: labelDate(last.date, variant) }),
    ]
    : null;
  const endTexts: [string, string] | null = aboutCm !== null
    ? small ? [text('endLabelSmall', { cm: aboutCm }), text('endSubSmall')] : [text('endLabel', { cm: aboutCm }), text('endSub')]
    : null;
  const labels = placeLabels({ points, projection: end, todayAgeYears, domain, scale, variant, width, texts: { latest: latestTexts, end: endTexts } });

  // The text alternative: every height with its date, then the estimate.
  const pointText = (p: HeightChartPoint) => text('point', { cm: cmText(p.cm), date: shortDateYear(p.date) });
  const list = points.length ? points.map(pointText).join(', ') : text('ariaNone');
  const aria = [name ? text('aria', { name, points: list }) : text('ariaNoName', { points: list }), aboutCm !== null ? text('ariaEstimate', { cm: aboutCm }) : '']
    .filter(Boolean).join(' ');

  // The today line starts under the overlay's corner (design: 10 cm above the highest mark); small, or with nothing
  // drawn yet: at the top.
  const marked = [...points.map((p) => p.cm), ...(end ? [end.cm] : [])];
  const todayTop = small || !marked.length ? plot.top + 4 : Math.max(plot.top + 4, Y(Math.max(...marked) + 10));
  const showToday = !domain.adult && todayAgeYears >= domain.x0 && todayAgeYears <= domain.x1;

  const message = points.length === 1 && oneHeightMessage && !domain.adult ? (
    <p className="gc-msg" data-testid="height-chart-message">
      <VhIcon name="info" />
      <span>
        <b>
          {oneHeightMessage.due
            ? text('oneHeightTitleDue')
            : oneHeightMessage.dueOn
              ? text('oneHeightTitle', { date: shortDate(oneHeightMessage.dueOn) })
              : text('oneHeightTitleNoDate')}
        </b>{' '}
        {pronoun.subject === 'they' ? text('oneHeightBodyThey') : text('oneHeightBody', { subject: pronoun.subject })}
      </span>
    </p>
  ) : null;

  const legend = small ? (
    <div className="gc-leg">
      <span><i className="k1" aria-hidden="true" />{text('measured')}</span>
      {!domain.adult && <span><i className="k2" aria-hidden="true" />{text('estimate')}</span>}
    </div>
  ) : (
    <div className="gc-leg">
      <b>{text('legendTitle')}</b>
      <span><i className="k1" aria-hidden="true" />{text('measuredAtHome')}</span>
      {!domain.adult && <span><i className="k2" aria-hidden="true" />{text('estimatedPath')}</span>}
      <a className="gc-leg__table" href={`#${tableId}`} onClick={(e) => focusTable(e, tableId)}>{text('showTable')}</a>
    </div>
  );

  return (
    <CardFrame className={small ? 'gc-card gc-card--sm' : 'gc-card'} flush component="div">
      {legend}
      {small && message}
      <div className="gc-plot" ref={ref}>
        <svg className={small ? 'gc sm' : 'gc'} viewBox={`0 0 ${width} ${frame.height}`} width="100%" role="img" aria-label={aria} data-testid="height-chart">
          {domain.yTicks.map((v) => (
            <g key={`y${v}`} data-tick="y">
              <line className="gc-grid" x1={plot.left} x2={plot.right} y1={Y(v)} y2={Y(v)} />
              <text className="gc-tick" x={plot.left - 8} y={Y(v) + 4} textAnchor="end">{v}</text>
            </g>
          ))}
          <line className="gc-axis" x1={plot.left} x2={plot.right} y1={plot.bottom} y2={plot.bottom} />
          {domain.xTicks.map((a) => (
            <g key={`x${a}`} data-tick="x">
              <line className="gc-axis" x1={X(a)} x2={X(a)} y1={plot.bottom} y2={plot.bottom + 5} />
              <text className={a === 18 ? 'gc-tick b' : 'gc-tick'} x={X(a)} y={plot.bottom + 19} textAnchor="middle">{a}</text>
            </g>
          ))}
          <text className="gc-tick" x={plot.left} y={frame.height - 3}>{text('ageInYears')}</text>
          {showToday && (
            <g data-mark="today">
              <line className="gc-today" x1={X(todayAgeYears)} x2={X(todayAgeYears)} y1={todayTop} y2={plot.bottom} />
              <text className="gc-tick" x={X(todayAgeYears) + 5} y={todayTop + 8}>{text('today')}</text>
            </g>
          )}
          {end && last && points.length > 1 && (
            <line className="gc-proj" data-mark="path" x1={X(last.ageYears)} y1={Y(last.cm)} x2={X(18)} y2={Y(end.cm)} />
          )}
          {points.length > 1 && (
            <polyline className="gc-line" data-mark="line" points={points.map((p) => `${X(p.ageYears).toFixed(1)},${Y(p.cm).toFixed(1)}`).join(' ')} />
          )}
          {points.map((p) => (
            <circle key={p.date} className="gc-dot" data-mark="dot" cx={X(p.ageYears)} cy={Y(p.cm)} r={5}>
              <title>{text(p.source === 'Coach' ? 'pointCoach' : 'point', { cm: cmText(p.cm), date: shortDateYear(p.date) })}</title>
            </circle>
          ))}
          {end && <circle className="gc-end" data-mark="end" cx={X(18)} cy={Y(end.cm)} r={6} />}
          {labels.end && <Label label={labels.end} className="gc-label gc-label--end" />}
          {labels.latest && <Label label={labels.latest} className="gc-label gc-label--latest" />}
        </svg>
        {!small && message}
        {!points.length && emptyMessage && <div className="gc-empty">{emptyMessage}</div>}
        {!small && children && <div className="gc-over">{children}</div>}
      </div>
    </CardFrame>
  );
}
