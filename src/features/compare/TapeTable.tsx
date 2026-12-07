import { Fragment } from 'react';

import { SportPatch } from '../../components/vh';
import { athleteColourStyle } from '../../components/vh/athleteColour';
import type { Level, TapeRow } from '../../domain/compare';
import type { Translate } from '../../domain/translate';
import type { AthleteColour } from '../../theme/vh/tokens';
import type { ScorecardModel } from '../scorecard/model';
import { MeasureStateCell } from '../sport/MeasureStateCell';
import { sdText } from '../sport/sportDetailCopy';
import { PlaysTag } from '../standings/rowParts';

import { captionText, cmpText, placeText } from './compareCopy';
import type { TapeColumn } from './useCompareModel';

import '../sport/sportDetail.css';

const LEVEL_KEY = { 3: 'usesLot', 2: 'usesSome', 1: 'usesLittle', 0: 'usesNone' } as const;
/** p07 B's bar widths: a little 34%, some 67%, a lot 100%; not used draws a short dash. */
const WIDTH: Record<Level, string> = { 0: '0%', 1: '34%', 2: '67%', 3: '100%' };

export interface TapeTableProps {
  columns: TapeColumn[];
  differ: TapeRow[];
  agree: TapeRow[];
  /** Null while profiles aren't ready: the rows are skeletons. */
  loading: boolean;
  card: ScorecardModel;
  label: (measure: string) => string;
  name: string | null;
  colour: AthleteColour | null;
  /** Phones: narrow columns, no "Plays" tag. */
  phone: boolean;
  t: Translate;
}

function Bar({ level, gold, sport, t }: { level: Level; gold: boolean; sport: string; t: Translate }) {
  return (
    <td className={gold ? 'tp-bar tp-bar--top' : level === 0 ? 'tp-bar tp-bar--none' : 'tp-bar'}>
      <span className="sd-sr">{cmpText('levelHidden', t, { sport, level: sdText(LEVEL_KEY[level], t) })}</span>
      <i style={{ width: WIDTH[level] }} aria-hidden="true" />
    </td>
  );
}

/**
 * The table of p07 B: a column per sport (patch, name, "No. 1 · 1.71", "Plays"), then the group rows "Where they differ" and
 * "Where they agree". A row: the measure's short label with the athlete's state (C4's value cell, compact: no "fill to
 * sharpen" link, profile values with "From the profile" as hidden text), and one bar per sport. Every bar at the row's maximum
 * is gold (only when the row isn't all equal).
 */
export function TapeTable({ columns, differ, agree, loading, card, label, name, colour, phone, t }: TapeTableProps) {
  const span = columns.length + 1;
  const row = (r: TapeRow) => (
    <tr key={r.measure} data-measure={r.measure}>
      <th scope="row">
        <b>{label(r.measure)}</b>
        <MeasureStateCell box={card.boxesByMeasure[r.measure]} label={label(r.measure)} compact t={t} />
      </th>
      {columns.map((c, i) => <Bar key={c.slug} level={r.levels[i]} gold={r.gold[i]} sport={c.name} t={t} />)}
    </tr>
  );
  return (
    <table className={phone ? 'tp-tape tp-tape--m' : 'tp-tape'} style={colour ? athleteColourStyle(colour) : undefined}>
      <caption className="sd-sr">{captionText(name, t)}</caption>
      <thead>
        <tr>
          <td />
          {columns.map((c) => (
            <th key={c.slug} scope="col" data-sport={c.slug}>
              <SportPatch sport={c.key} size={phone ? 'md' : 'lg'} />
              <b>{c.name}</b>
              <small>{placeText(c.row?.rank ?? null, c.row?.score ?? null, t)}</small>
              {!phone && c.row?.played && <> <PlaysTag colour={colour} t={t} /></>}
            </th>
          ))}
        </tr>
      </thead>
      <tbody aria-busy={loading || undefined}>
        {loading ? (
          Array.from({ length: 5 }, (_, i) => (
            <tr key={i} aria-hidden="true"><td colSpan={span}><span className="tp-skel" /></td></tr>
          ))
        ) : (
          <>
            {differ.length > 0 && (
              <Fragment>
                <tr className="tp-grp"><th colSpan={span} scope="colgroup">{cmpText('differ', t)}</th></tr>
                {differ.map(row)}
              </Fragment>
            )}
            {agree.length > 0 && (
              <Fragment>
                <tr className="tp-grp"><th colSpan={span} scope="colgroup">{cmpText('agree', t)}</th></tr>
                {agree.map(row)}
              </Fragment>
            )}
          </>
        )}
      </tbody>
    </table>
  );
}
