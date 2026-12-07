import { Link } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { paths, routes } from '../../routes';
import { openEdit } from '../family/athletes/athleteEditorStore';
import { openWelcomeSheet } from '../guest/welcomeStore';

import { combineDayFoot, combineDayIcon } from './combineDayCopy';
import type { CombineDayPhaseInfo } from './combineDayPhase';
import type { Translate } from './translate';

/** Event S's end: "From Mia’s profile. Edit profile" ("Edit profile" opens "Edit Mia", G4-C3's openEdit). */
export function ProfileNote({ name, athleteId, t, editable, guest }: {
  name: string | null; athleteId: string | null; t: Translate; editable: boolean; guest?: 'card' | 'waits';
}) {
  if (guest) {
    // A guest's profile is the welcome sheet: "From Mia’s card. Edit", or "Skipped for now. Who are you measuring?".
    return (
      <p className="sc-note">
        <VhIcon name="lock" />
        <span>
          {guest === 'card'
            ? (name ? t('guest.scorecard.cardNote', { name }) : t('guest.scorecard.cardNoteNoName'))
            : t('guest.scorecard.skipped')}
          {' '}
          <button type="button" className="sc-lk sc-lkbtn" onClick={openWelcomeSheet}>
            {guest === 'card' ? t('guest.scorecard.edit') : t('guest.scorecard.whoAreYou')}
          </button>
        </span>
      </p>
    );
  }
  const text = name
    ? t('scorecard.card.profileNote', { defaultValue: 'From {{name}}’s profile.', name })
    : t('scorecard.card.profileNoteNoName', { defaultValue: 'From the profile.' });
  return (
    <p className="sc-note">
      <VhIcon name="lock" />
      <span>
        {text}
        {editable && athleteId && (
          <> <button type="button" className="sc-lk sc-lkbtn" onClick={() => { void openEdit(athleteId); }}>
            {t('scorecard.card.editProfile', { defaultValue: 'Edit profile' })}
          </button></>
        )}
      </span>
    </p>
  );
}

/**
 * Event T's foot line by Combine Day phase (C4's copy table): "A coach measures these three at a Combine Day.
 * Request one" (to /combine-day?a={id}, which only preselects), "Requested 5 Dec. Combine Day", "Booked for Sat
 * 13 Mar. Combine Day", "Measured 13 Mar. Results are on their way. Combine Day", "Measured by a coach on 13 Mar.".
 */
export function CombineDayFootLine({ info, athleteId, t, links }: { info: CombineDayPhaseInfo; athleteId: string | null; t: Translate; links: boolean }) {
  const foot = combineDayFoot(info, t);
  const to = foot.link?.kind === 'request' && athleteId ? paths.forAthlete(routes.combineDay, athleteId) : routes.combineDay;
  return (
    <p className={foot.waiting ? 'sc-foot sc-foot--wait' : 'sc-foot'}>
      <VhIcon name={combineDayIcon(info.phase)} />
      <span>
        {foot.text}
        {links && foot.link && <> <Link className="sc-lk" to={to}>{foot.link.text}</Link></>}
      </span>
    </p>
  );
}
