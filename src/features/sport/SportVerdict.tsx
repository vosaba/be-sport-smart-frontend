import { AthleteAvatar, athleteColourStyle, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import type { SharedWithEntry } from '../../domain/hints';
import type { SportVerdict as Verdict } from '../../domain/sportVerdict';
import type { Translate } from '../../domain/translate';
import type { AthleteColour } from '../../theme/vh/tokens';

import { sdText } from './sportDetailCopy';

export interface SportVerdictProps {
  verdict: Verdict;
  name: string | null;
  colour: AthleteColour | null;
  /** G4's sharedWith for this sport: other athletes with it in their top 5 too. */
  shared: SharedWithEntry<AthleteView>[];
  /** Selects that athlete ('link'); the address stays on the sport. */
  onShared: (athleteId: string) => void;
  t: Translate;
}

/**
 * The kind verdict (p06 A): the athlete's initial in their colour when they play the sport, an info icon otherwise;
 * the title and text from src/domain/sportVerdict.ts. Under it, one line per brother or sister who has the sport in
 * their own top 5 too ("In Mia's top 3 too. Something they could train for together."): a button that shows them.
 */
export function SportVerdict({ verdict, name, colour, shared, onShared, t }: SportVerdictProps) {
  const style = colour ? athleteColourStyle(colour) : undefined;
  return (
    <div className={verdict.played ? 'sd-verdict' : 'sd-verdict sd-verdict--none'} style={style}>
      {verdict.played && name && colour
        ? <AthleteAvatar name={name} colour={colour} />
        : <span className="sd-mi" aria-hidden="true"><VhIcon name="info" /></span>}
      <div>
        <h3 className="sd-verdict__title">{verdict.title}</h3>
        <p className="sd-verdict__text">{verdict.text}</p>
        {shared.map(({ athleteId, athlete, band }) => {
          const other = athlete.name ?? '';
          return (
            <button key={athleteId} type="button" className="sd-fam" style={athleteColourStyle(athlete.colour)} onClick={() => onShared(athleteId)}>
              <AthleteAvatar name={other} colour={athlete.colour} size="sm" />
              <span>
                <b>{sdText('sharedLead', t, { other, band })}</b> {sdText('sharedText', t)}
                <span className="sd-sr"> {sdText('sharedSwitch', t, { other })}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
