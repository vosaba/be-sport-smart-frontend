import Button from '@mui/material/Button';

import { CardFrame, Stamp, VhIcon } from '../../components/vh';
import { shortDate, shortDateYear } from '../../domain/dates';
import { changeBetween, changeText, formatAge, type HeightPoint } from '../../domain/growth';
import type { GrowthData } from '../../domain/growthData';
import type { Translate } from '../../domain/translate';

import type { GrowthText } from './growthCopy';
import type { GrowthLayout } from './growthHeaderText';

export const HEIGHTS_ID = 'heights';

export interface HeightLogProps {
  data: GrowthData;
  layout: GrowthLayout;
  text: GrowthText;
  t: Translate;
  /** "Add today’s height" (the Today row, the phone list's top); left out: no button (a read-only view). */
  onAddHeight?: () => void;
}

type LogRow = { point: HeightPoint; change: ReturnType<typeof changeBetween>; today: boolean };

/** Newest first, each with its change from the height before it; a height saved today is the Today row. */
function logRows(data: GrowthData): LogRow[] {
  return data.heights
    .map((point, i) => ({ point, change: changeBetween(data.heights[i - 1], point), today: point.date === data.today }))
    .reverse();
}

/**
 * The line under the title, from G1-C2's remeasureDue (the bell's rule): history state only, signed-in only (guests
 * get no remeasure). One height: the chart's message has the date instead. Placement proposed (Growth C draws none).
 */
function remeasureLine(data: GrowthData, text: GrowthText): string | null {
  const { remeasure } = data;
  if (data.state.kind !== 'history' || !remeasure) return null;
  if (remeasure.due) return text('remeasureDue');
  return remeasure.dueOn ? text('remeasureOn', { date: shortDate(remeasure.dueOn) }) : null;
}

/**
 * "Heights so far" (p08 Growth C): the chart's table view and the place to add a height. Desktop and tablet: a table
 * (Date · Age · Height · Since the last one) with a Today row on top; phone: a list with the add button on top.
 */
export function HeightLog({ data, layout, text, t, onAddHeight }: HeightLogProps) {
  const rows = logRows(data);
  const todayRow = rows[0]?.today ? rows[0] : null;
  const line = remeasureLine(data, text);
  const name = data.subject.name;
  const cm = (p: HeightPoint) => text('heightCm', { cm: String(p.cm) });
  const coach = (p: HeightPoint) => (p.source === 'Coach' ? <Stamp kind="coach" label={text('coach')} className="gr-log__coach" /> : null);
  const lineEl = line ? <p className={data.remeasure?.due ? 'gr-log__line gr-log__line--due' : 'gr-log__line'} data-testid="growth-remeasure">{line}</p> : null;
  const addButton = () => onAddHeight && (
    <Button size="small" variant="contained" color="gold" startIcon={<VhIcon name="plus" />} onClick={onAddHeight}>{text('addHeight')}</Button>
  );

  if (layout === 'phone') {
    return (
      <CardFrame className="gr-log gr-log--phone" component="section">
        <h2 className="gr-lab">{text('logTitle')}</h2>
        {lineEl}
        <ul className="gr-mlog" id={HEIGHTS_ID} aria-label={name ? text('caption', { name }) : text('captionNoName')}>
          {onAddHeight && <li className="gr-mlog__add">{addButton()}</li>}
          {rows.map(({ point, change, today }) => (
            <li key={point.date} className={today ? 'gr-mlog__today' : undefined}>
              <b>{cm(point)}{coach(point)}</b>
              <span>{text('phoneRow', {
                date: today ? text('today', { date: shortDate(point.date) }) : shortDateYear(point.date),
                change: changeText(change, t, { short: true }),
              })}</span>
            </li>
          ))}
        </ul>
      </CardFrame>
    );
  }

  const todayLabel = text('today', { date: shortDate(data.today) });
  return (
    <CardFrame className="gr-log" title={text('logTitle')} titleAs="h2"
      actions={<span className="gr-muted" data-testid="growth-log-count">{text('logCount', { count: data.heights.length })}</span>}>
      {lineEl}
      <table className="gr-table" id={HEIGHTS_ID}>
        <caption className="gr-sr">{name ? text('caption', { name }) : text('captionNoName')}</caption>
        <thead>
          <tr>
            <th scope="col">{text('colDate')}</th>
            <th scope="col">{text('colAge')}</th>
            <th scope="col">{text('colHeight')}</th>
            <th scope="col">{text('colSince')}</th>
          </tr>
        </thead>
        <tbody>
          {!todayRow && (
            <tr className="gr-table__today" data-testid="growth-today-add">
              <th scope="row">{todayLabel}</th>
              <td>{formatAge(data.ageMonthsToday, t)}</td>
              <td colSpan={2}>{addButton()}</td>
            </tr>
          )}
          {rows.map(({ point, change, today }) => (
            <tr key={point.date} className={today ? 'gr-table__today' : undefined}>
              <th scope="row">{today ? todayLabel : shortDateYear(point.date)}</th>
              <td>{formatAge(point.ageMonths, t)}</td>
              <td className="gr-table__num">{cm(point)}{coach(point)}</td>
              <td className="gr-muted">
                {changeText(change, t)}
                {today && onAddHeight && (
                  <>{' '}<button type="button" className="gr-lkbtn" aria-label={text('changeTodayLabel')} onClick={onAddHeight}>{text('changeToday')}</button></>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="gr-fine" data-testid="growth-weight-foot">
        {data.latestWeight
          ? text('weightFoot', { kg: String(data.latestWeight.kg), date: shortDate(data.latestWeight.date) })
          : text('noWeightFoot')}
      </p>
    </CardFrame>
  );
}
