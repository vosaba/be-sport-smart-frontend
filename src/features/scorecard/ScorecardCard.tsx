import { LetterPatch } from '../../components/vh';

import { eventCountText } from './copy';
import { CombineDayFootLine, ProfileNote } from './EventNotes';
import { eventName } from './events';
import type { ScoreBox as ScoreBoxModel, ScorecardModel } from './model';
import { ScoreBox } from './ScoreBox';
import type { Translate } from './translate';

export interface ScorecardCardProps {
  model: ScorecardModel;
  name: string | null;
  athleteId: string | null;
  /** The measure's label (B3b helpers). */
  label: (measure: string) => string;
  t: Translate;
  /** The shared link (G6): boxes are not buttons, no slip, no action links. */
  readOnly?: boolean;
  /** Signed-in parents get "Edit profile" (the edit dialog); other sources get no link. */
  profileEditable?: boolean;
  onOpenBox?: (box: ScoreBoxModel) => void;
}

/**
 * Desktop: the card as five columns S M A R T, each headed once by its large letter patch, event name and count.
 * S ends with "From {Name}’s profile. Edit profile"; T with the foot line of its Combine Day phase.
 */
export function ScorecardCard({ model, name, athleteId, label, t, readOnly = false, profileEditable = false, onOpenBox }: ScorecardCardProps) {
  return (
    <div className="sc-card">
      {model.events.map((event) => {
        const title = eventName(event.letter, t);
        const count = eventCountText(event.count, name, t);
        return (
          <div key={event.letter} className={event.letter === 'T' ? 'sc-col sc-col--fac' : 'sc-col'} role="group" aria-label={`${title} · ${count}`}>
            <div className="sc-colh">
              <LetterPatch letter={event.letter} state={event.patch} size="lg" />
              <div>
                <h2>{title}</h2>
                <p>{count}</p>
              </div>
            </div>
            {event.boxes.map((box) => (
              <ScoreBox key={box.measure} box={box} label={label(box.measure)} name={name} t={t} readOnly={readOnly} onOpen={onOpenBox} />
            ))}
            {event.letter === 'S' && (
              <ProfileNote name={name} athleteId={athleteId} t={t} editable={profileEditable && !readOnly}
                guest={event.count.kind === 'profile' ? event.count.guest : undefined} />
            )}
            {event.letter === 'T' && <CombineDayFootLine info={model.combineDay} athleteId={athleteId} t={t} links={!readOnly} />}
          </div>
        );
      })}
    </div>
  );
}
