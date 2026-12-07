import type { ReactNode } from 'react';

import { Pips, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import type { Translate } from '../../domain/translate';

import { sdText } from './sportDetailCopy';
import type { UsesModel } from './sportDetailModel';

/** How many skeleton rows stand in while profiles aren't ready and the sport requires nothing (README decision 14). */
const SKELETON_ROWS = 4;

export interface SportUsesProps {
  model: UsesModel;
  /** A measure's short label ("Wing span"). */
  label: (measure: string) => string;
  icon: (measure: string) => VhIconName;
  /**
   * The athlete's state per measure (MeasureStateCell). Left out in C6's public mode: the page about the sport shows
   * the levels without any child's values.
   */
  renderState?: (measure: string) => ReactNode;
  /** C6: something after each row's state (the public page's "How to measure"). */
  rowExtra?: (measure: string) => ReactNode;
  /** C6 names the section "What {sport} asks for". */
  heading?: string;
  /** The heading's level: h3 in the sport detail, h2 on the public page (which has its own h1). */
  headingAs?: 'h2' | 'h3';
  t: Translate;
}

/**
 * "What this sport uses" (p06 A): the pip legend, a row per measure the sport uses (by level, then measure order) with
 * B3a's icon, short label and pips, and the athlete's state; then "Not used: face type, blood type, kick speed." A
 * sport C2 couldn't profile lists what it needs, without pips; while profiles aren't ready the pips are skeletons.
 */
export function SportUses({ model, label, icon, renderState, rowExtra, heading, headingAs: Heading = 'h3', t }: SportUsesProps) {
  const loading = model.kind === 'loading';
  const rows = model.rows;
  const lower = (m: string) => label(m).toLocaleLowerCase();
  return (
    <section className="sd-sec" aria-busy={loading || undefined}>
      <Heading>{heading ?? sdText('uses', t)}</Heading>
      {model.kind === 'levels' && (
        <p className="sd-leg">
          <span><span aria-hidden="true"><Pips level={3} /></span> {sdText('usesLot', t)}</span>
          <span><span aria-hidden="true"><Pips level={2} /></span> {sdText('usesSome', t)}</span>
          <span><span aria-hidden="true"><Pips level={1} /></span> {sdText('usesLittle', t)}</span>
          <span><span className="sd-leg__none" aria-hidden="true">—</span> {sdText('usesNone', t)}</span>
        </p>
      )}
      {model.kind === 'needs' && <p className="sd-leg">{sdText('needs', t)}</p>}
      {loading && <p className="sd-sr" role="status">{sdText('usesLoading', t)}</p>}
      {rows.length > 0 && (
        <ul className={renderState ? 'sd-uses' : 'sd-uses sd-uses--public'}>
          {rows.map((row) => (
            <li key={row.measure} data-measure={row.measure}>
              <span className="sd-u-i" aria-hidden="true"><VhIcon name={icon(row.measure)} /></span>
              <b className="sd-u-n">{label(row.measure)}</b>
              {row.level !== null && <Pips level={row.level} />}
              {row.level === null && loading && <span className="sd-pips-skel" aria-hidden="true"><i /><i /><i /></span>}
              {row.level === null && !loading && <span aria-hidden="true" />}
              {renderState && renderState(row.measure)}
              {rowExtra?.(row.measure)}
            </li>
          ))}
        </ul>
      )}
      {rows.length === 0 && loading && (
        <ul className="sd-uses sd-uses--skel" aria-hidden="true">
          {Array.from({ length: SKELETON_ROWS }, (_, i) => <li key={i}><span className="sd-skel" /></li>)}
        </ul>
      )}
      {rows.length === 0 && !loading && <p className="sd-fine">{sdText('usesUnknown', t)}</p>}
      {model.kind === 'levels' && model.notUsed.length > 0 && (
        <p className="sd-fine">{sdText('notUsed', t, { list: model.notUsed.map(lower).join(', ') })}</p>
      )}
    </section>
  );
}
