import { CheckMark, LockMark, Stamp, VhIcon } from '../../components/vh';

import { boxAria, boxPoints, boxText, opensSlip } from './boxCopy';
import { combineDayBoxText, combineDayIcon } from './combineDayCopy';
import { boxValueText } from './copy';
import type { ScoreBox as ScoreBoxModel } from './model';
import type { Translate } from './translate';

export interface ScoreBoxProps {
  box: ScoreBoxModel;
  /** The measure's label (B3b helpers). */
  label: string;
  /** The athlete's name; null for a guest card without one. */
  name: string | null;
  t: Translate;
  /** The shared link: boxes are not buttons, no slip. */
  readOnly?: boolean;
  /** Called on click for boxes that open a slip (C5's openEntrySlip). */
  onOpen?: (box: ScoreBoxModel) => void;
}

/** The value as drawn: big number with a small unit, or text (options, gender). */
function BoxValue({ box, t }: { box: ScoreBoxModel; t: Translate }) {
  const d = box.display;
  if (!d) return null;
  if (d.kind === 'number') {
    return <span className="sc-box__v">{d.text}{d.unit && <small>{d.unit}</small>}</span>;
  }
  return <span className="sc-box__v sc-box__v--txt">{boxValueText(box, t)}</span>;
}

function inner(box: ScoreBoxModel, t: Translate) {
  switch (box.state) {
    case 'profile':
      return (
        <>
          <BoxValue box={box} t={t} />
          {box.notUsedForRanking && <span className="sc-box__note">{t('scorecard.box.notUsedForRanking', { defaultValue: 'not used for ranking' })}</span>}
          <LockMark decorative />
        </>
      );
    case 'filled':
      // A stamp kept on this device shows its value with the "not saved yet" mark instead of the check (G1-C6).
      if (box.pending) return <BoxValue box={box} t={t} />;
      return <><BoxValue box={box} t={t} />{box.readOnly ? <LockMark decorative /> : <CheckMark decorative />}</>;
    case 'notSure':
      return <span className="sc-box__v" aria-hidden="true">NS<em>{boxText('notSure', t)}</em></span>;
    case 'didntTest':
      return <span className="sc-box__v" aria-hidden="true">DNT<em>{boxText('didntTest', t)}</em></span>;
    case 'coach':
      return <><BoxValue box={box} t={t} /><Stamp kind="coach" label={boxText('coach', t)} className="sc-box__coach" /></>;
    case 'private':
      return <span className="sc-box__e"><VhIcon name="lock" />{boxText('private', t)}</span>;
    case 'atFacility':
      return <span className="sc-box__e"><VhIcon name="facility" />{combineDayBoxText({ phase: 'none', date: null }, t)}</span>;
    case 'requested': {
      const info = box.combineDay ?? { phase: 'requested' as const, date: null };
      return <span className="sc-box__e"><VhIcon name={combineDayIcon(info.phase)} />{combineDayBoxText(info, t)}</span>;
    }
    case 'empty':
      // Age and gender are never typed: a guest card without a profile yet waits for the welcome sheet.
      if (box.event === 'S') return <span className="sc-box__e">{t('guest.scorecard.fromSheet')}</span>;
      return box.readOnly ? <LockMark decorative /> : <span className="sc-box__e">{boxText('tapToFill', t)}</span>;
  }
}

const STATE_CLASS: Record<ScoreBoxModel['state'], string> = {
  profile: 'sc-box--profile',
  empty: '',
  filled: 'sc-box--filled',
  notSure: 'sc-box--ns',
  didntTest: 'sc-box--dnt',
  atFacility: 'sc-box--fac',
  requested: 'sc-box--req',
  coach: 'sc-box--coach',
  private: 'sc-box--priv',
};

/** One box of the desktop card: label and "+points", then the value or the state's words (G1-C4 box table). */
export function ScoreBox({ box, label, name, t, readOnly = false, onOpen }: ScoreBoxProps) {
  const points = boxPoints(box, t);
  const interactive = !readOnly && opensSlip(box);
  const cls = ['sc-box', STATE_CLASS[box.state], box.active && interactive && 'sc-box--active', box.pending && 'sc-box--pending'].filter(Boolean).join(' ');
  const aria = boxAria(box, label, name, t);
  const content = (
    <>
      <span className="sc-box__l" aria-hidden="true"><span>{label}</span>{points && <i>{points}</i>}</span>
      {inner(box, t)}
      {box.pending && <span className="sc-box__pend" aria-hidden="true"><VhIcon name="offline" />{boxText('pending', t)}</span>}
    </>
  );
  if (!interactive) {
    return <div className={cls} role="group" aria-label={aria} data-measure={box.measure}>{content}</div>;
  }
  return (
    <button type="button" className={cls} aria-label={aria} aria-pressed={box.active ? true : undefined}
      data-measure={box.measure} onClick={() => onOpen?.(box)}>
      {content}
    </button>
  );
}
