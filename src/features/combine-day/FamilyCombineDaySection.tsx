import Button from '@mui/material/Button';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';

import { AthleteAvatar, athleteColourStyle, VhIcon } from '../../components/vh';
import type { VhIconName } from '../../components/vh/VhIcon';
import { now } from '../../domain/clock';
import { shortDate } from '../../domain/dates';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useFamilyResults } from '../../stores/athleteSource';
import { useCombineDayStore } from '../../stores/CombineDayStore';
import type { FamilyLayout } from '../family/familySlots';
import type { Translate } from '../scorecard/translate';

import { type AthleteCombineDayKind, athleteCombineDay } from './combineDayStatus';
import { whenText } from './copy';

import './combineDay.css';

const OPEN_KINDS: readonly AthleteCombineDayKind[] = ['requested', 'inTouch', 'askedToMove', 'booked', 'resultsPending'];
const ICON: Record<string, VhIconName> = { requested: 'ticket', inTouch: 'ticket', askedToMove: 'reschedule', booked: 'calendar', resultsPending: 'stopwatch' };

/**
 * "Combine Day requests" on Family (G4's slot, p02 option A `cd-strip`): one row per athlete who has a request open:
 * "Mia · Requested 5 Dec. We'll contact you within 2 days …" with "View request" to /combine-day. Confirmed, asked to
 * move and results pending say so in their own words. Nothing without a request.
 */
export function FamilyCombineDaySection({ layout }: { layout: FamilyLayout }) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const navigate = useNavigate();
  const { athletes } = useFamilyResults();
  const requests = useCombineDayStore((s) => s.requests);
  useCombineDayStore((s) => s.minute);
  const at = now();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDay.family.${key}`, options);
  const rows = athletes.flatMap((a) => {
    const state = athleteCombineDay(requests, a.id, at);
    return OPEN_KINDS.includes(state.kind) ? [{ athlete: a, state }] : [];
  });
  if (rows.length === 0) return null;
  const phone = layout === 'phone';

  const text = (kind: AthleteCombineDayKind, state: ReturnType<typeof athleteCombineDay>): string => {
    const { ticket, request } = state;
    switch (kind) {
      case 'booked': {
        const when = ticket ? whenText(ticket) : null;
        return [when, ticket?.placeName].filter(Boolean).join(' · ');
      }
      case 'askedToMove': return k('asked');
      case 'resultsPending': return k('pending');
      case 'inTouch': return k('inTouch');
      default: return k('requested', { date: request ? shortDate(request.requestedOn) : '' });
    }
  };
  const badge = (kind: AthleteCombineDayKind): string =>
    kind === 'booked' ? k('badgeBooked') : kind === 'askedToMove' ? k('badgeAsked') : kind === 'resultsPending' ? k('badgeMeasured') : k('badgeRequested');

  return (
    <section className={phone ? 'cd-strip cd-strip--phone' : 'cd-strip'} aria-labelledby="cd-strip-h">
      <h3 id="cd-strip-h"><VhIcon name="ticket" />{k('title')}</h3>
      <ul>
        {rows.map(({ athlete, state }) => (
          <li key={athlete.id} className="cd-row" style={athleteColourStyle(athlete.colour)}>
            <AthleteAvatar name={athlete.name ?? ''} colour={athlete.colour} size="sm" />
            <b>{athlete.name}</b>
            <span className={`cd-badge cd-badge--${state.kind}`}><VhIcon name={ICON[state.kind]} />{badge(state.kind)}</span>
            <span className="cd-row__t">{text(state.kind, state)}</span>
            <Button variant="outlined" size="small" endIcon={<VhIcon name="chevron-right" />} onClick={() => navigate(routes.combineDay)}
              aria-label={k('viewAria', { name: athlete.name ?? '' })}>
              {k('view')}
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
