import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useId } from 'react';
import { useNavigate } from 'react-router-dom';

import { EmptyState, VhIcon } from '../../components/vh';
import { type AthleteView, MAX_ATHLETES } from '../../domain/athlete';
import { pronounsFor } from '../../domain/pronouns';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { type FamilyResults, useFamilyResults } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import type { Translate } from '../scorecard/translate';
import { PHONE_QUERY } from '../shell/useShell';
import { AthletesLoadError } from '../states/AthletesLoadError';
import { PageLoading } from '../states/PageLoading';

import { AddAthleteTile } from './AddAthleteTile';
import { AthleteCard } from './AthleteCard';
import { AthleteCardCompact } from './AthleteCardCompact';
import { openAdd } from './athletes/athleteEditorStore';
import { familySubtitle, showAddTile } from './familyCopy';
import { AthleteCardActions, FamilyAccountSlot, FamilyCombineDaySlot, type FamilyLayout, SharedSportHints } from './familySlots';
import { useAthleteCard } from './useAthleteCard';

import './family.css';

const capital = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * `/family` (G4-C5), Family A: one card per athlete with one next step each; with one athlete the same page is that
 * athlete's Profile (it stays on /family). Reads every athlete only through useFamilyResults(), in family order.
 * - GetAthletes failed → the Retry state (never the no-athlete page);
 * - no athlete → the first-athlete page (G4-C4 replaces FamilyEmpty with FirstAthletePage);
 * - one → the Profile layout; two or more → the Family layout.
 * Under the cards: the shared-sport hints (C6), Combine Day requests (G5), the account (C7): see familySlots.tsx.
 */
export function FamilyPage() {
  const family = useFamilyResults();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const navigate = useNavigate();

  const openScorecard = useCallback((athleteId: string) => {
    useAthleteStore.getState().selectAthlete(athleteId, 'link');
    navigate(routes.scorecard);
  }, [navigate]);
  const add = useCallback(() => { void openAdd(); }, []);

  if (family.listStatus === 'error') return <AthletesLoadError />;
  if (family.listStatus === 'loading') return <PageLoading />;

  const layout: FamilyLayout = phone ? 'phone' : family.athletes.length === 1 ? 'profile' : 'family';
  let body;
  if (family.athletes.length === 0) body = <FamilyEmpty onAdd={add} t={t} phone={phone} />;
  else if (phone) body = <PhoneFamily family={family} onAdd={add} onOpenScorecard={openScorecard} t={t} />;
  else if (layout === 'profile') body = <ProfileLayout family={family} onAdd={add} onOpenScorecard={openScorecard} t={t} />;
  else body = <FamilyLayoutView family={family} onAdd={add} onOpenScorecard={openScorecard} t={t} />;

  return <VhThemeProvider className={phone ? 'fam-page fam-page--phone' : 'fam-page'}>{body}</VhThemeProvider>;
}

interface LayoutProps {
  family: FamilyResults;
  onAdd: () => void;
  onOpenScorecard: (athleteId: string) => void;
  t: Translate;
}

/** One card: the hook per athlete (G5's status and the pending stamps are per athlete). */
function Card({ athlete, family, compact, onOpenScorecard, t }: { athlete: AthleteView; family: FamilyResults; compact: boolean; onOpenScorecard: (id: string) => void; t: Translate }) {
  const card = useAthleteCard(athlete, family);
  return compact
    ? <AthleteCardCompact card={card} onOpenScorecard={onOpenScorecard} t={t} />
    : <AthleteCard card={card} onOpenScorecard={onOpenScorecard} actions={<AthleteCardActions athlete={athlete} />} t={t} />;
}

/** "Add athlete" (primary), or "Add" on the phone; off at the limit, with the reason beside it. */
function AddButton({ count, onAdd, small = false, t }: { count: number; onAdd: () => void; small?: boolean; t: Translate }) {
  const full = count >= MAX_ATHLETES;
  const reasonId = useId();
  return (
    <div className="fam-add">
      <Button variant="contained" color="primary" size={small ? 'small' : 'medium'} startIcon={<VhIcon name="plus" />} onClick={onAdd}
        disabled={full} aria-describedby={full ? reasonId : undefined}>
        {small ? t('family.page.addPhone') : t('family.page.add')}
      </Button>
      {full && <p id={reasonId} className="fam-add__full">{t('family.page.limit')}</p>}
    </div>
  );
}

function FamilyLayoutView({ family, onAdd, onOpenScorecard, t }: LayoutProps) {
  const { athletes } = family;
  return (
    <div className="fam-pad">
      <header className="fam-head">
        <div>
          <h1>{t('family.page.title')}</h1>
          <p>{familySubtitle(athletes, t)}</p>
        </div>
        <AddButton count={athletes.length} onAdd={onAdd} t={t} />
      </header>
      <ul className="fam-grid" aria-label={t('family.page.cards')}>
        {athletes.map((a) => <li key={a.id}><Card athlete={a} family={family} compact={false} onOpenScorecard={onOpenScorecard} t={t} /></li>)}
        {showAddTile(athletes.length, MAX_ATHLETES) && <li><AddAthleteTile onAdd={onAdd} t={t} /></li>}
      </ul>
      <SharedSportHints athletes={athletes} resultsById={family.resultsById} layout="family" />
      <FamilyCombineDaySlot layout="family" />
      <FamilyAccountSlot layout="family" />
    </div>
  );
}

function ProfileLayout({ family, onAdd, onOpenScorecard, t }: LayoutProps) {
  const [athlete] = family.athletes;
  const name = athlete.name ?? '';
  return (
    <div className="fam-pad">
      <header className="fam-head">
        <div>
          <h1>{t('family.page.profileTitle', { name })}</h1>
          <p>{t('family.page.profileSub', { possessive: capital(pronounsFor(athlete.gender).possessive) })}</p>
        </div>
      </header>
      <div className="fam-pgrid">
        <Card athlete={athlete} family={family} compact={false} onOpenScorecard={onOpenScorecard} t={t} />
        <div className="fam-pgrid__side">
          <FamilyAccountSlot layout="profile" />
          <AddQuiet onAdd={onAdd} t={t} />
        </div>
      </div>
      <FamilyCombineDaySlot layout="profile" />
    </div>
  );
}

/** One athlete: "Another athlete in the family? + Add athlete" (design ADD_QUIET). */
function AddQuiet({ onAdd, t }: { onAdd: () => void; t: Translate }) {
  return (
    <p className="fam-addquiet">
      {t('family.page.addQuiet')}
      <Button variant="text" size="small" startIcon={<VhIcon name="plus" />} onClick={onAdd}>{t('family.page.add')}</Button>
    </p>
  );
}

function PhoneFamily({ family, onAdd, onOpenScorecard, t }: LayoutProps) {
  const { athletes } = family;
  const one = athletes.length === 1;
  return (
    <div className="fam-phone">
      {one ? (
        <h1 className="fam-mh">{t('family.page.profileTitle', { name: athletes[0].name ?? '' })}</h1>
      ) : (
        <div className="fam-mrow">
          <h1 className="fam-mh">{t('family.page.title')}</h1>
          <AddButton count={athletes.length} onAdd={onAdd} small t={t} />
        </div>
      )}
      <ul className="fam-mlist" aria-label={t('family.page.cards')}>
        {athletes.map((a) => <li key={a.id}><Card athlete={a} family={family} compact onOpenScorecard={onOpenScorecard} t={t} /></li>)}
      </ul>
      {one && <AddQuiet onAdd={onAdd} t={t} />}
      <SharedSportHints athletes={athletes} resultsById={family.resultsById} layout="phone" />
      <FamilyCombineDaySlot layout="phone" />
      <FamilyAccountSlot layout="phone" />
    </div>
  );
}

/**
 * No athlete yet. Until G4-C4's FirstAthletePage lands (it replaces this, keeping the branch in FamilyPage), a plain
 * empty state whose "Add athlete" opens the athlete form (openAdd: the dialog serves it), and the account slot.
 */
function FamilyEmpty({ onAdd, t, phone }: { onAdd: () => void; t: Translate; phone: boolean }) {
  return (
    <div className={phone ? 'fam-phone' : 'fam-pad'}>
      <div className="fam-empty">
        <EmptyState
          titleAs="h1"
          title={t('family.page.emptyTitle')}
          text={t('family.page.emptyText')}
          action={<Button variant="contained" color="primary" startIcon={<VhIcon name="plus" />} onClick={onAdd}>{t('family.page.add')}</Button>}
        />
      </div>
      <FamilyAccountSlot layout="none" />
    </div>
  );
}
