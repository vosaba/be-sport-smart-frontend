import { Badge, Stamp, VhIcon } from '../../components/vh';
import type { Translate } from '../../domain/translate';
import { boxValueText } from '../scorecard/copy';
import type { ScoreBox } from '../scorecard/model';

import { bookedCellText, sdText } from './sportDetailCopy';

export interface MeasureStateCellProps {
  /** G1's box for the measure (buildScorecard); undefined when the measure list doesn't know it. */
  box: ScoreBox | undefined;
  /** The measure's short label ("Wing span"), for the link's name. */
  label: string;
  /**
   * C5's tale of the tape: no "fill to sharpen" link and no "Edit profile"; profile values keep "From the profile" as
   * visually hidden text.
   */
  compact?: boolean;
  /** "fill to sharpen": opens G1's entry slip. Left out for read-only sources (the state shows without the link). */
  onFill?: (measure: string) => void;
  /** "Edit profile": G4's editor (signed-in parents only). */
  onEditProfile?: () => void;
  t: Translate;
}

/**
 * The athlete's state for one measure (G2-C4 "What this sport uses"; reused by C5):
 * - from the profile (age, gender): the value and a check, "From the profile · Edit profile"; never "fill to sharpen".
 *   With ageOutOfRange the age adds "not used for ranking" (as G1's age box does);
 * - a home value: the value and a check; a coach's value carries the COACH stamp;
 * - Not sure, Didn't test, empty: "Not sure · fill to sharpen" (the link opens the entry slip);
 * - a timed event without a value, by the Combine Day phase: "Combine Day", "Requested", "Booked · 13 Mar",
 *   "Results on their way" (proposed).
 */
export function MeasureStateCell({ box, label, compact = false, onFill, onEditProfile, t }: MeasureStateCellProps) {
  if (!box) return <span className="sd-cell sd-cell--none">—</span>;
  const value = boxValueText(box, t);
  switch (box.state) {
    case 'profile': {
      if (compact) {
        return <span className="sd-cell sd-val"><b>{value}</b><VhIcon name="check" size={16} className="sd-check" /><span className="sd-sr"> {sdText('fromProfile', t)}</span></span>;
      }
      return (
        <span className="sd-cell sd-cell--profile">
          <span className="sd-val"><b>{value}</b><VhIcon name="check" size={16} className="sd-check" /></span>
          <small className="sd-note">
            {sdText('fromProfile', t)}
            {box.notUsedForRanking && <> · {sdText('notUsedForRanking', t)}</>}
            {onEditProfile && <> · <button type="button" className="sd-lk vh-hit" onClick={onEditProfile}>{sdText('editProfile', t)}</button></>}
          </small>
        </span>
      );
    }
    case 'filled':
      return <span className="sd-cell sd-val"><b>{value}</b><VhIcon name="check" size={16} className="sd-check" /></span>;
    case 'coach':
      return <span className="sd-cell sd-val"><b>{value}</b><Stamp kind="coach" label={sdText('coach', t)} /></span>;
    case 'notSure':
    case 'didntTest':
    case 'empty': {
      const state = sdText(box.state === 'notSure' ? 'notSure' : box.state === 'didntTest' ? 'didntTest' : 'empty', t);
      if (compact || !onFill || !box.stampable) return <span className="sd-cell sd-fill">{state}</span>;
      return (
        <span className="sd-cell sd-fill">
          {state} · <button type="button" className="sd-lk vh-hit" data-measure-fill={box.measure} onClick={() => onFill(box.measure)}>
            {sdText('fill', t)}<span className="sd-sr">: {label}</span>
          </button>
        </span>
      );
    }
    case 'atFacility':
      return <span className="sd-cell"><Badge kind="facility">{sdText('combineDayBadge', t)}</Badge></span>;
    case 'requested': {
      const phase = box.combineDay?.phase;
      let text: string;
      if (phase === 'booked') text = bookedCellText(box.combineDay?.date ?? null, t);
      else if (phase === 'resultsPending') text = sdText('resultsPendingCell', t);
      else text = sdText('requestedBadge', t);
      return <span className="sd-cell"><Badge kind="booked">{text}</Badge></span>;
    }
  }
}
