import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

import { Badge, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import type { Translate } from '../../domain/translate';
import { routes } from '../../routes';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';

import {
  bookedText, combineDayIntroText, requestedText, resultsPendingText, sdText,
} from './sportDetailCopy';
import type { CombineDayBlock } from './sportDetailModel';

export interface SportCombineDayProps {
  block: CombineDayBlock;
  /** G5's status (the base contract's shape); none until G5-C8 passes the real one. */
  combineDay?: CombineDayStatus;
  /** The athlete a new request is for (router state `requestFor`, G5-C8). */
  athleteId: string | null;
  label: (measure: string) => string;
  icon: (measure: string) => VhIconName;
  t: Translate;
}

/**
 * "At Combine Day" (p06 A), while the sport uses a timed event the athlete has no value for: "A coach times these
 * three. They add the last 35 sharpness points.", the events without a value, then by the status: "Request Combine
 * Day" (to /combine-day, router state requestFor), "Requested · Requested 5 Dec. We'll contact you.", "Asked to move ·
 * We'll call you.", "Booked · Sat 13 Mar, 10:30, {place}.", "Measured 13 Mar. Results are on their way…" with
 * "View request". G5's pages are placeholders until G5 builds them.
 */
export function SportCombineDay({ block, combineDay = NO_COMBINE_DAY, athleteId, label, icon, t }: SportCombineDayProps) {
  const view = (
    <Button component={RouterLink} to={routes.combineDay} size="small" variant="outlined" color="primary">{sdText('viewRequest', t)}</Button>
  );
  let act;
  switch (block.state) {
    case 'request':
      act = (
        <Button component={RouterLink} to={routes.combineDay} state={athleteId ? { requestFor: athleteId } : undefined}
          variant="contained" color="gold" size="small" startIcon={<VhIcon name="ticket" />}>
          {sdText('request', t)}
        </Button>
      );
      break;
    case 'requested':
      act = <><Badge kind="booked">{sdText('requestedBadge', t)}</Badge><span>{requestedText(combineDay.requestedOn, t)}</span>{view}</>;
      break;
    case 'askedToMove':
      act = <><Badge kind="booked">{sdText('askedToMoveBadge', t)}</Badge><span>{sdText('askedToMove', t)}</span>{view}</>;
      break;
    case 'booked': {
      const when = bookedText(combineDay.scheduledOn, combineDay.startTime ?? combineDay.startsAt, combineDay.placeName, t);
      act = <><Badge kind="booked">{sdText('bookedBadge', t)}</Badge>{when && <span>{when}</span>}{view}</>;
      break;
    }
    case 'resultsPending':
      act = <><span>{resultsPendingText(combineDay.scheduledOn, t)}</span>{view}</>;
      break;
  }
  return (
    <section className="sd-sec sd-cd">
      <h3>{sdText('combineDay', t)}</h3>
      <p>{combineDayIntroText(block.events.length, block.points, t)}</p>
      <ul className="sd-evs">
        {block.events.map((m) => <li key={m} className="sd-ev"><VhIcon name={icon(m)} />{label(m)}</li>)}
      </ul>
      <div className="sd-cd__act">{act}</div>
    </section>
  );
}
