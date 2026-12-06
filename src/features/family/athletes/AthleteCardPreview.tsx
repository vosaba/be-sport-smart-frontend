import { type ReactNode, useEffect, useId, useMemo } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { Trans } from 'react-i18next';

import {
  athleteColourStyle, AthleteAvatar, LetterPatch, LetterPatches, type PatchLetter, type PatchState, SharpnessRuler, Tag,
} from '../../../components/vh';
import type { Athlete } from '../../../domain/athlete';
import { toAthleteView } from '../../../domain/athleteView';
import { useSportName } from '../../../hooks/useSportName';
import type { FamilyResults } from '../../../stores/athleteSource';
import { useAthleteStore } from '../../../stores/AthleteStore';
import type { Translate } from '../../scorecard/translate';
import { athleteLine, genderWord } from '../familyCopy';
import { useAthleteCard } from '../useAthleteCard';

import { ColourField } from './AthleteForm';
import type { AthleteFormMode, AthleteFormValues, TakenColours } from './athleteFormSchema';
import { addPatches, previewFacts, type PreviewFacts, type ProfilePoints } from './previewModel';

import '../family.css';

export interface AthleteCardPreviewProps {
  form: UseFormReturn<AthleteFormValues>;
  mode: AthleteFormMode;
  /** Edit: the athlete as stored (its real patches and sharpness). */
  athlete?: Athlete | null;
  taken: TakenColours;
  today: Date;
  /** B2 `points` of age and gender, and the home boxes' reach. */
  profile: ProfilePoints;
  /** The catalogue length ("re-ranks all {total} sports"); null while it loads. */
  total: number | null;
  t: Translate;
}

/**
 * Design B's right column (G4-C4): the athlete's card as it will look, in the colour being picked, with the colour
 * field under it and a note on what saving does. Add: S lit once birth and gender are set, sharpness = the points of
 * age and gender. Edit: the athlete's real patches and sharpness, and the re-rank note. The card follows the fields
 * live; it is read as one image with a short summary (never announced while typing), since the fields beside it say
 * the same.
 */
export function AthleteCardPreview(props: AthleteCardPreviewProps) {
  return props.mode === 'edit' && props.athlete ? <EditPreview {...props} athlete={props.athlete} /> : <AddPreview {...props} />;
}

function AddPreview({ form, taken, today, profile, total, t }: AthleteCardPreviewProps) {
  const facts = useFacts(form, today);
  return (
    <PreviewColumn form={form} facts={facts} taken={taken} t={t} label={t('family.athletes.preview.label')}
      patches={addPatches(facts.profileSet)} sharpness={facts.profileSet ? profile.points ?? 0 : 0} homeMax={profile.homeMax}
      note={<PreviewNote mode="add" points={profile.points} total={total} t={t} />} />
  );
}

function EditPreview({ form, athlete, taken, today, total, t }: AthleteCardPreviewProps & { athlete: Athlete }) {
  const facts = useFacts(form, today);
  const card = useOwnCard(athlete, today);
  return (
    <PreviewColumn form={form} facts={facts} taken={taken} t={t} label={t('family.athletes.preview.labelEdit', { name: athlete.name })}
      patches={card.patches} sharpness={card.sharpness} homeMax={card.homeMax}
      note={<PreviewNote mode="edit" points={null} total={total} t={t} />} />
  );
}

/**
 * The edited athlete's card as Family draws it (useAthleteCard: G1-C2's patches, GetAthletes' sharpness), from this
 * athlete's own cached values only: no sibling is read or evaluated, and nothing is fetched again after a save.
 */
function useOwnCard(athlete: Athlete, today: Date) {
  const { id } = athlete;
  const stored = useAthleteStore((s) => s.athletes.find((a) => a.id === id)) ?? athlete;
  const values = useAthleteStore((s) => s.values[id]);
  const remeasureAfterDays = useAthleteStore((s) => s.remeasureAfterDays);
  useEffect(() => {
    useAthleteStore.getState().ensureValues(id).catch(() => undefined);
  }, [id]);
  const view = useMemo(() => toAthleteView(stored, today), [stored, today]);
  const own = useMemo<FamilyResults>(() => ({
    athletes: [view],
    resultsById: {},
    latestById: values?.data ? { [id]: values.data } : {},
    summaryById: { [id]: stored.latest },
    statusById: { [id]: values?.status === 'error' ? 'error' : values?.data ? 'ready' : 'loading' },
    listStatus: 'ready',
    remeasureAfterDays,
    status: 'ready',
  }), [view, values, id, stored.latest, remeasureAfterDays]);
  return useAthleteCard(view, own);
}

function useFacts(form: UseFormReturn<AthleteFormValues>, today: Date): PreviewFacts {
  const [name, birthMonth, birthYear, gender, plays, colour] = form.watch(['name', 'birthMonth', 'birthYear', 'gender', 'plays', 'colour']);
  return previewFacts({ name, birthMonth, birthYear, gender, plays, colour }, today);
}

/** "6 · Boy · born March 2020", whatever part is known; null while nothing is. */
function factsLine(facts: PreviewFacts, t: Translate): string | null {
  if (!facts.born && !facts.gender) return null;
  return athleteLine({ age: facts.age, gender: facts.gender, birthYear: facts.born?.year, birthMonth: facts.born?.month }, t) || null;
}

/** The card's summary for screen readers: who, the patches earned, sharpness, plays. */
function summary(facts: PreviewFacts, line: string | null, patches: Partial<Record<PatchLetter, PatchState>> | null, sharpness: number, playsText: string[], t: Translate) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.preview.${key}`, options);
  const earned = patches ? (Object.entries(patches) as [PatchLetter, PatchState][]).filter(([, s]) => s === 'earned').map(([l]) => l) : [];
  return [
    `${facts.name ?? k('unnamed')}.`,
    `${line ?? k('noProfile')}.`,
    earned.length ? k('ariaPatches', { list: earned.join(', ') }) : k('ariaNoPatches'),
    k('ariaSharpness', { value: sharpness }),
    playsText.length ? `${playsText.join(', ')}.` : `${k('noSports')}.`,
  ].join(' ');
}

interface PreviewColumnProps {
  form: UseFormReturn<AthleteFormValues>;
  facts: PreviewFacts;
  taken: TakenColours;
  label: string;
  /** Null while an edited athlete's values load (a skeleton shows). */
  patches: Partial<Record<PatchLetter, PatchState>> | null;
  sharpness: number;
  homeMax: number | null;
  note: ReactNode;
  t: Translate;
}

function PreviewColumn({ form, facts, taken, label, patches, sharpness, homeMax, note, t }: PreviewColumnProps) {
  const { sportName } = useSportName();
  const labelId = useId();
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.preview.${key}`, options);
  const line = factsLine(facts, t);
  const playsText = facts.plays.map((p) => k('plays', { sport: sportName(p.sport).toLowerCase() }));

  return (
    <div className="ap-col" role="group" aria-labelledby={labelId} style={athleteColourStyle(facts.colour)} data-testid="athlete-card-preview">
      <p className="ap-lab" id={labelId}>{label}</p>
      <article className="fam-card ap-card" role="img" aria-label={summary(facts, line, patches, sharpness, playsText, t)}>
        <header className="fam-card__head ap-card__head">
          <AthleteAvatar name={facts.name ?? ''} colour={facts.colour} size="xl" />
          <div className="fam-card__who">
            <b className="ap-card__name">{facts.name ?? k('unnamed')}</b>
            <p>{line ?? k('noProfile')}</p>
          </div>
        </header>
        <div className="fam-card__body ap-card__body">
          <div className="ap-card__p">
            {patches ? <LetterPatches states={patches} size="sm" /> : <span className="fam-skel fam-skel--patches" />}
            <SharpnessRuler variant="slim" value={sharpness} homeMax={homeMax ?? undefined} label={k('sharpness')} legend={null} />
          </div>
          <div className="ap-tags">
            {playsText.length
              ? playsText.map((text, i) => <Tag key={facts.plays[i].sport} variant="plays" colour={facts.colour}>{text}</Tag>)
              : <span className="ap-none">{k('noSports')}</span>}
          </div>
        </div>
      </article>
      <ColourField form={form} taken={taken} t={t} hint={t('family.athletes.colour.hintPreview')} />
      {note}
    </div>
  );
}

/**
 * Under the preview, with a lit S patch. Add: "Saving fills Event S. Age and gender are worth {p} of the 100 sharpness
 * points, and the S patch is earned." Edit: "Changing the birth date or gender re-ranks all {total} sports. …"
 */
export function PreviewNote({ mode, points, total, t }: { mode: AthleteFormMode; points: number | null; total: number | null; t: Translate }) {
  let key: string;
  if (mode === 'add') key = points !== null ? 'noteAdd' : 'noteAddNoPoints';
  else key = total ? 'noteEdit' : 'noteEditNoTotal';
  return (
    <p className="ap-note">
      <LetterPatch letter="S" state="earned" size="sm" />
      <span>
        <Trans t={t as never} i18nKey={`family.athletes.preview.${key}`} values={{ points, total }} components={{ b: <b /> }} />
      </span>
    </p>
  );
}

/** The phone steps' mini card (design `pc-mini`): avatar, name, "6 · Boy", patches, repainted with the colour. */
export function MiniCard({ facts, t }: { facts: PreviewFacts; t: Translate }) {
  const k = (key: string, options?: Record<string, unknown>) => t(`family.athletes.${key}`, options);
  const parts = [facts.age !== null ? String(facts.age) : null, facts.gender ? genderWord(facts.gender, t) : null].filter(Boolean);
  const sub = parts.length ? parts.join(' · ') : k('steps.miniNoProfile');
  const patches = addPatches(facts.profileSet);
  const label = [
    `${facts.name ?? k('preview.unnamed')}.`,
    parts.length ? `${parts.join(' · ')}.` : `${k('preview.noProfile')}.`,
    facts.profileSet ? k('preview.ariaPatches', { list: 'S' }) : k('preview.ariaNoPatches'),
  ].join(' ');
  return (
    <div className="ap-mini" style={athleteColourStyle(facts.colour)} role="img" aria-label={label} data-testid="athlete-mini-card">
      <AthleteAvatar name={facts.name ?? ''} colour={facts.colour} size="lg" />
      <span className="ap-mini__who">
        <b>{facts.name ?? k('preview.unnamed')}</b>
        <small>{sub}</small>
      </span>
      <LetterPatches states={patches} size="sm" />
    </div>
  );
}
