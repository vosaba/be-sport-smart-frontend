import { Link } from 'react-router-dom';

import { AthleteAvatar, athleteColourStyle, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { routes } from '../../routes';
import type { Translate } from '../scorecard/translate';

import { cardTitle, homeLabel, phoneTitle, readOnlyText, sharedBy } from './sharedCopy';

export interface SharedBarProps {
  /** Null while there is no card to name (loading, link off, errors): the bar is only the logo. */
  athlete: Pick<AthleteView, 'name' | 'colour' | 'gender'> | null;
  phone: boolean;
  t: Translate;
}

/**
 * The slim bar (p11 B): the logo (to the home page) and, once there is a card, "Leo’s card · shared by his parent" and
 * the "Read only" pill. No athlete switcher, no tabs, no bell, no sign-in. On phones the crest, "Leo’s card (shared)"
 * and the pill as an eye.
 */
export function SharedBar({ athlete, phone, t }: SharedBarProps) {
  const name = athlete?.name ?? null;
  const pill = (
    <span className="shr-pill" title={readOnlyText(t)}>
      <VhIcon name="eye" />
      {phone ? <span className="shr-sr">{readOnlyText(t)}</span> : readOnlyText(t)}
    </span>
  );
  return (
    <header className="shr-bar">
      <Link className="shr-logo" to={routes.home} title={homeLabel(t)}>
        <img src={phone ? '/assets/vh/logo-mark.svg' : '/assets/vh/logo-primary.svg'} alt={homeLabel(t)} />
      </Link>
      {athlete && name && (
        phone ? (
          <>
            <b className="shr-bar__title">{phoneTitle(name, t)}</b>
            <span className="shr-sp" />
            {pill}
          </>
        ) : (
          <>
            <span className="shr-bar__mid" style={athleteColourStyle(athlete.colour)}>
              <AthleteAvatar name={name} colour={athlete.colour} />
              <span><b>{cardTitle(name, t)}</b> · {sharedBy(athlete.gender, t)}</span>
            </span>
            <span className="shr-sp" />
            {pill}
          </>
        )
      )}
    </header>
  );
}
