import { type ReactNode, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';

import { AthleteAvatar, SportPatch, VhIcon } from '../../components/vh';
import type { AthleteView, RankedSportRow } from '../../domain/athlete';
import { isTeamSport, type SharedSportHint as Hint, sharedSportHints } from '../../domain/hints';
import { slugOf } from '../../domain/sports/catalogue';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { paths } from '../../routes';
import { useAthleteStore } from '../../stores/AthleteStore';
import type { Translate } from '../scorecard/translate';

import type { SharedSportHintsProps } from './familySlots';

/**
 * G4-C6: the shared-sport hints under the Family cards (design `famhint`): at most three, from sharedSportHints. One
 * athlete, or no overlap: nothing renders and nothing says so. The phone draws them without links.
 */
export function SharedSportHints({ athletes, resultsById, layout }: SharedSportHintsProps): ReactNode {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const hints = useMemo(() => sharedSportHints(athletes, resultsById), [athletes, resultsById]);
  if (hints.length === 0) return null;
  const byId = new Map(athletes.map((a) => [a.id, a]));
  const links = layout !== 'phone';
  return (
    <div className={links ? 'fam-hints' : 'fam-hints fam-hints--phone'}>
      {hints.map((hint) => {
        const a = byId.get(hint.athleteIds[0]);
        const b = byId.get(hint.athleteIds[1]);
        if (!a || !b) return null;
        return (
          <SharedSportHintCard key={hint.athleteIds.join(':')} hint={hint} athletes={[a, b]} links={links}
            rowsOf={(id) => resultsById[id]?.rows ?? []} t={t} />
        );
      })}
    </div>
  );
}

export interface SharedSportHintCardProps {
  hint: Hint;
  /** The pair, in the hint's order. */
  athletes: [AthleteView, AthleteView];
  /** Desktop: "{A}’s {sport} ›" and "{B}’s {sport} ›" for the first sport. Phone: none. */
  links: boolean;
  /** Each athlete's B4 rows, for the links' slugs. */
  rowsOf: (athleteId: string) => readonly RankedSportRow[];
  t: Translate;
}

/**
 * One hint (`<aside aria-label="A sport they share">`): both avatars, the sport patches, "{A} and {B} both have
 * {sports} in their top {3|5}.", then "Train together?" (team sport first) or "Training partners?". What two athletes
 * share, never who is ahead: no rank, no score, nothing side by side.
 */
export function SharedSportHintCard({ hint, athletes, links, rowsOf, t }: SharedSportHintCardProps) {
  const { sportName } = useSportName();
  const [a, b] = athletes;
  const low = hint.sports.map((key) => sportName(key).toLowerCase());
  const sports = low.length > 1 ? t('family.hint.two', { first: low[0], second: low[1] }) : low[0];
  const first = hint.sports[0];
  return (
    <aside className="fam-hint" aria-label={t('family.hint.label')}>
      <span className="fam-hint__av" aria-hidden="true">
        <AthleteAvatar name={a.name ?? ''} colour={a.colour} />
        <AthleteAvatar name={b.name ?? ''} colour={b.colour} />
      </span>
      <span className="fam-hint__sp" aria-hidden="true">
        {hint.sports.map((key) => <SportPatch key={key} sport={key} />)}
      </span>
      <div className="fam-hint__t">
        <b>{t('family.hint.headline', { a: a.name ?? '', b: b.name ?? '', sports, band: hint.band })}</b>
        <p>{isTeamSport(first) ? t('family.hint.team') : t('family.hint.partners')}</p>
      </div>
      {links && (
        <span className="fam-hint__go">
          {athletes.map((x) => <SportLink key={x.id} athlete={x} sportKey={first} sport={low[0]} rows={rowsOf(x.id)} t={t} />)}
        </span>
      )}
    </aside>
  );
}

/** "{Name}’s {sport} ›": selects that athlete ("link": the shell says "Now showing …") and opens /standings/{slug}. */
function SportLink({ athlete, sportKey, sport, rows, t }: { athlete: AthleteView; sportKey: string; sport: string; rows: readonly RankedSportRow[]; t: Translate }) {
  const slug = rows.find((r) => r.key === sportKey)?.slug ?? slugOf(sportKey);
  return (
    <Link className="fam-linkbtn" to={paths.standingsSport(slug)} onClick={() => useAthleteStore.getState().selectAthlete(athlete.id, 'link')}>
      {t('family.hint.link', { name: athlete.name ?? '', sport })}<VhIcon name="chevron-right" />
    </Link>
  );
}
