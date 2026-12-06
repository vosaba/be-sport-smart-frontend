import Button from '@mui/material/Button';
import { type ReactNode, useId } from 'react';

import {
  athleteColourStyle, AthleteAvatar, LetterPatches, SharpnessRuler, SportPatch, Tag, VhIcon,
} from '../../components/vh';
import { useSportName } from '../../hooks/useSportName';
import type { Translate } from '../scorecard/translate';

import { openEdit } from './athletes/athleteEditorStore';
import { athleteLine } from './familyCopy';
import { nextStepCopy } from './nextStep';
import { NextStepBox } from './NextStepBox';
import type { AthleteCardModel } from './useAthleteCard';

export interface AthleteCardProps {
  card: AthleteCardModel;
  onOpenScorecard: (athleteId: string) => void;
  /** Slot `athleteCardActions` (G6-C6: "Share read-only link" for teens), at the footer's end. */
  actions?: ReactNode;
  t: Translate;
}

/**
 * One athlete's card on Family (design `tcard`), in the athlete's colour: who they are, the patches and sharpness,
 * No. 1 so far and the sport they play, one next step, and the way to the scorecard. Never compares siblings.
 */
export function AthleteCard({ card, onOpenScorecard, actions, t }: AthleteCardProps) {
  const { athlete, status, patches, no1, played, next, standingsFailed } = card;
  const { sportName } = useSportName();
  const headingId = useId();
  const name = athlete.name;
  const open = () => onOpenScorecard(athlete.id);
  const loading = status === 'loading';

  return (
    <article className="fam-card" style={athleteColourStyle(athlete.colour)} aria-labelledby={headingId} data-athlete-id={athlete.id}
      aria-busy={loading || undefined}>
      <header className="fam-card__head">
        <AthleteAvatar name={name} colour={athlete.colour} size="xl" />
        <div className="fam-card__who">
          <h3 id={headingId}>{name}</h3>
          <p>{athleteLine(athlete, t)}</p>
        </div>
        <button type="button" className="fam-iconbtn vh-hit" aria-label={t('family.card.edit', { name })} onClick={() => { void openEdit(athlete.id); }}>
          <VhIcon name="edit" />
        </button>
      </header>

      <div className="fam-card__body">
        <div className="fam-card__p">
          {patches
            ? <LetterPatches states={patches} size="sm" label={t('scorecard.card.patches', { defaultValue: 'Letter patches' })} />
            : <span className="fam-skel fam-skel--patches" aria-hidden="true" />}
          <SharpnessRuler variant="slim" value={card.sharpness} homeMax={card.homeMax} label={t('family.card.sharpness')} legend={null}
            ariaLabel={t('family.card.sharpnessAria', { value: card.sharpness })} />
        </div>

        {standingsFailed ? (
          <p className="fam-card__failed" role="status">{t('family.card.standingsFailed')}</p>
        ) : (
          <div className="fam-card__no1">
            {no1 ? <SportPatch sport={no1.key} size="lg" /> : <span className="fam-card__no1-none" aria-hidden="true" />}
            <div className="fam-card__no1-t">
              <small>{t('family.card.no1')}</small>
              {loading && !no1
                ? <span className="fam-skel fam-skel--line" aria-hidden="true" />
                : no1
                  ? <b>{sportName(no1.key)}</b>
                  : <b><span aria-hidden="true">{t('family.card.no1None')}</span><span className="fam-sr">{t('family.card.no1NoneAria')}</span></b>}
            </div>
            {played && (
              <span className="fam-card__pl">
                <Tag variant="plays" colour={athlete.colour}>{t('family.card.plays', { sport: sportName(played.key).toLowerCase() })}</Tag>
                {played.rank !== null && played.total !== null && <small>{t('family.card.rank', { rank: played.rank, total: played.total })}</small>}
              </span>
            )}
          </div>
        )}

        {next
          ? <NextStepBox step={next} copy={nextStepCopy(next, athlete, t)} athleteId={athlete.id} onOpenScorecard={open} t={t} />
          : status !== 'error' && <span className="fam-skel fam-skel--next" aria-hidden="true" />}
      </div>

      <footer className="fam-card__foot">
        <Button size="small" startIcon={<VhIcon name="scorecard" />} endIcon={<VhIcon name="chevron-right" />} onClick={open}
          aria-label={t('family.card.scorecardAria', { name })}>
          {t('family.card.scorecard')}
        </Button>
        {actions}
      </footer>
    </article>
  );
}
