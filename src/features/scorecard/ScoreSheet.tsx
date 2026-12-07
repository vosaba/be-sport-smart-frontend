import { Fragment } from 'react';

import { VhIcon } from '../../components/vh';
import { measureIcon } from '../../domain/measures';
import { openWelcomeSheet } from '../guest/welcomeStore';

import { boxAria, boxPoints, boxText, opensSlip } from './boxCopy';
import { combineDayIcon, combineDayPhoneLine } from './combineDayCopy';
import { boxValueText, eventCountText } from './copy';
import { CombineDayFootLine } from './EventNotes';
import { eventName } from './events';
import type { ScoreBox as ScoreBoxModel, ScorecardModel } from './model';
import type { Translate } from './translate';

export interface ScoreSheetProps {
  model: ScorecardModel;
  name: string | null;
  athleteId: string | null;
  label: (measure: string) => string;
  t: Translate;
  readOnly?: boolean;
  onOpenBox?: (box: ScoreBoxModel) => void;
}

const LINE_CLASS: Record<ScoreBoxModel['state'], string> = {
  profile: 'sc-line--profile',
  empty: 'sc-line--empty',
  filled: '',
  notSure: 'sc-line--ns',
  didntTest: 'sc-line--ns',
  atFacility: 'sc-line--fac',
  requested: 'sc-line--req',
  coach: 'sc-line--coach',
  private: 'sc-line--priv',
};

/** The value and the mark at the end of a line: lock, check, "NS", "DNT", the phase's T line, "COACH". */
function valueAndMark(box: ScoreBoxModel, t: Translate): [JSX.Element, JSX.Element] {
  const d = box.display;
  const value = d?.kind === 'number'
    ? <span className="sc-line__v">{d.text}{d.unit && <small>{d.unit}</small>}</span>
    : <span className="sc-line__v">{boxValueText(box, t)}</span>;
  const mark = (icon: Parameters<typeof VhIcon>[0]['name']) => <span className="sc-line__mk"><VhIcon name={icon} /></span>;
  switch (box.state) {
    case 'profile':
      return [value, mark('lock')];
    case 'filled':
      return [value, mark(box.readOnly ? 'lock' : 'check')];
    case 'notSure':
      return [<span className="sc-line__v sc-line__v--s">NS</span>, mark('unknown')];
    case 'didntTest':
      return [<span className="sc-line__v sc-line__v--s">DNT</span>, mark('skip')];
    case 'coach':
      return [value, <span className="sc-line__mk">{boxText('coach', t)}</span>];
    case 'private':
      return [<span className="sc-line__v sc-line__v--s">{boxText('private', t)}</span>, mark('lock')];
    case 'atFacility':
      return [<span className="sc-line__v sc-line__v--s">{combineDayPhoneLine('none', t)}</span>, mark('facility')];
    case 'requested': {
      const phase = box.combineDay?.phase ?? 'requested';
      return [<span className="sc-line__v sc-line__v--s">{combineDayPhoneLine(phase, t)}</span>, mark(combineDayIcon(phase))];
    }
    case 'empty':
      if (box.event === 'S') return [<span className="sc-line__v sc-line__v--s sc-line__v--e">{t('guest.scorecard.fromSheetShort')}</span>, <span className="sc-line__mk sc-line__mk--none" />];
      return box.readOnly
        ? [<span className="sc-line__v" />, mark('lock')]
        : [<span className="sc-line__v sc-line__v--s sc-line__v--e">{boxText('tapToFill', t)}</span>, <span className="sc-line__mk sc-line__mk--none" />];
  }
}

function ScoreLine({ box, label, name, t, readOnly, onOpen }: { box: ScoreBoxModel; label: string; name: string | null; t: Translate; readOnly: boolean; onOpen?: (box: ScoreBoxModel) => void }) {
  const interactive = !readOnly && opensSlip(box);
  const points = boxPoints(box, t);
  const [value, drawnMark] = valueAndMark(box, t);
  // A stamp kept on this device (G1-C6): the "not saved" mark instead of the check.
  const mark = box.pending ? <span className="sc-line__mk" title={boxText('pending', t)}><VhIcon name="offline" /></span> : drawnMark;
  const cls = ['sc-line', LINE_CLASS[box.state], box.active && interactive && 'sc-line--active', box.pending && 'sc-line--pending'].filter(Boolean).join(' ');
  const content = (
    <>
      <span className="sc-line__i" aria-hidden="true"><VhIcon name={measureIcon(box.measure)} /></span>
      <span className="sc-line__n" aria-hidden="true">{label}</span>
      <span className="sc-line__p" aria-hidden="true">{points}</span>
      <span aria-hidden="true">{value}</span>
      <span aria-hidden="true">{mark}</span>
    </>
  );
  const aria = boxAria(box, label, name, t);
  if (!interactive) return <div className={cls} role="group" aria-label={aria} data-measure={box.measure}>{content}</div>;
  return (
    <button type="button" className={cls} aria-label={aria} aria-pressed={box.active ? true : undefined} data-measure={box.measure} onClick={() => onOpen?.(box)}>
      {content}
    </button>
  );
}

/**
 * Phone: the card as a score sheet, one line per box, grouped by event (letter, name, count); the T group is followed
 * by its foot line. As drawn, the phone has no "Edit profile" line (the S count says "From Mia’s profile").
 */
export function ScoreSheet({ model, name, athleteId, label, t, readOnly = false, onOpenBox }: ScoreSheetProps) {
  return (
    <div className="sc-sheet">
      {model.events.map((event) => {
        const title = eventName(event.letter, t);
        const count = eventCountText(event.count, name, t);
        return (
          <Fragment key={event.letter}>
            <div className={event.letter === 'T' ? 'sc-group sc-group--fac' : 'sc-group'} role="group" aria-label={`${title} · ${count}`}>
              <div className="sc-group__h">
                <h2><b>{event.letter}</b>{title}</h2>
                <p>{count}</p>
                {event.letter === 'S' && event.count.kind === 'profile' && event.count.guest && (
                  <button type="button" className="sc-lkbtn sc-group__edit" onClick={openWelcomeSheet}>
                    {event.count.guest === 'card' ? t('guest.scorecard.edit') : t('guest.scorecard.whoShort')}
                  </button>
                )}
              </div>
              {event.boxes.map((box) => (
                <ScoreLine key={box.measure} box={box} label={label(box.measure)} name={name} t={t} readOnly={readOnly} onOpen={onOpenBox} />
              ))}
            </div>
            {event.letter === 'T' && <CombineDayFootLine info={model.combineDay} athleteId={athleteId} t={t} links={!readOnly} />}
          </Fragment>
        );
      })}
    </div>
  );
}

