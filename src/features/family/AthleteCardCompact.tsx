import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';

import { athleteColourStyle, AthleteAvatar, Badge, LetterPatches, VhIcon } from '../../components/vh';
import { useSportName } from '../../hooks/useSportName';
import { routes } from '../../routes';
import type { Translate } from '../scorecard/translate';

import { openEdit } from './athletes/athleteEditorStore';
import { genderWord } from './familyCopy';
import { nextStepCopy } from './nextStep';
import type { AthleteCardModel } from './useAthleteCard';

export interface AthleteCardCompactProps {
  card: AthleteCardModel;
  onOpenScorecard: (athleteId: string) => void;
  /** Slot `athleteCardActions` (G6-C6) as a line at the card's foot, above the card's own link. */
  actions?: ReactNode;
  t: Translate;
}

/**
 * The phone card (design `tcard_m`): avatar, name, "14 · plays volleyball", sharpness as a number, the patches,
 * "No. 1: Basketball" and the next step as one line. The whole card opens that athlete's scorecard (one link,
 * stretched over the card); the pencil opens "Edit {Name}" (added: the phone has no other way to the editor).
 */
export function AthleteCardCompact({ card, onOpenScorecard, actions, t }: AthleteCardCompactProps) {
  const { athlete, patches, no1, played, next, standingsFailed, status } = card;
  const { sportName } = useSportName();
  const name = athlete.name;
  const age = athlete.age !== null ? String(athlete.age) : '';
  const line = played
    ? t('family.compact.line', { age, sport: sportName(played.key).toLowerCase() })
    : t('family.compact.lineNoPlays', { age, gender: genderWord(athlete.gender, t) });
  const copy = next ? nextStepCopy(next, athlete, t) : null;

  return (
    <article className="fam-mcard" style={athleteColourStyle(athlete.colour)} aria-label={name} data-athlete-id={athlete.id}
      aria-busy={status === 'loading' || undefined}>
      <header className="fam-mcard__head">
        <AthleteAvatar name={name} colour={athlete.colour} size="lg" />
        <div className="fam-mcard__who">
          <h3>
            <Link className="fam-mcard__open" to={routes.scorecard} aria-label={t('family.compact.open', { name })}
              onClick={(e) => { e.preventDefault(); onOpenScorecard(athlete.id); }}>
              {name}
            </Link>
          </h3>
          <p>{line}</p>
        </div>
        <span className="fam-shn" role="img" aria-label={t('family.compact.sharpnessAria', { value: card.sharpness })}>
          <b>{card.sharpness}</b>/100
        </span>
        <button type="button" className="fam-iconbtn fam-iconbtn--sm vh-hit" aria-label={t('family.card.edit', { name })}
          onClick={() => { void openEdit(athlete.id); }}>
          <VhIcon name="edit" />
        </button>
      </header>
      <div className="fam-mcard__body">
        {patches
          ? <LetterPatches states={patches} size="sm" label={t('scorecard.card.patches', { defaultValue: 'Letter patches' })} />
          : <span className="fam-skel fam-skel--patches" aria-hidden="true" />}
        {standingsFailed
          ? <span className="fam-mcard__no1" role="status">{t('family.card.standingsFailed')}</span>
          : no1 && <span className="fam-mcard__no1">{t('family.compact.no1')} <b>{sportName(no1.key)}</b></span>}
      </div>
      {copy && next && (
        <div className={next.kind === 'combineDay' ? 'fam-mcard__nx fam-mcard__nx--wait' : 'fam-mcard__nx'}>
          {next.kind === 'combineDay'
            ? <><Badge kind="booked">{copy.badge}</Badge><span>{copy.phoneText}</span></>
            : <><span><b>{t('family.compact.next')}</b> {copy.title}</span><VhIcon name="chevron-right" /></>}
        </div>
      )}
      {actions}
    </article>
  );
}
