import Button from '@mui/material/Button';
import { Link } from 'react-router-dom';

import { Badge, VhIcon } from '../../components/vh';
import { paths, routes } from '../../routes';
import type { Translate } from '../scorecard/translate';

import type { NextStep, NextStepCopy } from './nextStep';

export interface NextStepBoxProps {
  step: NextStep;
  copy: NextStepCopy;
  athleteId: string;
  /** Opens this athlete's scorecard (selectAthlete(id, 'link'), then /scorecard). */
  onOpenScorecard: () => void;
  t: Translate;
}

/**
 * The card's one next step (design `nextbox`): gold with a "Next" label; the Combine Day waiting phases sunken with
 * their badge and "View request"; "Every box is stamped." without an action.
 */
export function NextStepBox({ step, copy, athleteId, onOpenScorecard, t }: NextStepBoxProps) {
  const waiting = step.kind === 'combineDay';
  const { action } = copy;
  return (
    <div className={waiting ? 'fam-next fam-next--wait' : 'fam-next'} data-step={step.kind}>
      {waiting && copy.badge ? <Badge kind="booked">{copy.badge}</Badge> : <span className="fam-next__lab">{t('family.next.label')}</span>}
      <p>
        {copy.title && <><b>{t('family.next.headline', { title: copy.title })}</b> </>}
        {copy.text}
      </p>
      {action?.kind === 'scorecard' && (
        <Button variant="contained" color="primary" size="small" startIcon={<VhIcon name="scorecard" />} onClick={onOpenScorecard}>
          {action.text}
        </Button>
      )}
      {action?.kind === 'request' && (
        <Button component={Link} to={paths.forAthlete(routes.combineDay, athleteId)} variant="contained" color="gold" size="small"
          startIcon={<VhIcon name="ticket" />}>
          {action.text}
        </Button>
      )}
      {action?.kind === 'viewRequest' && (
        <Link className="fam-linkbtn" to={routes.combineDay}>
          {action.text}<VhIcon name="chevron-right" />
        </Link>
      )}
    </div>
  );
}
