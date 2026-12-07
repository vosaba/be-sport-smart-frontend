import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { type FormEvent, useId, useMemo, useState } from 'react';

import type { Measure } from '../../api/core';
import { ageOn } from '../../domain/age';
import type { Gender } from '../../domain/athlete';
import { birthYears } from '../../features/family/athletes/athleteFormSchema';
import { useMonthNames } from '../../features/family/athletes/useAthleteForm';
import { birthAllowed, ageRange } from '../../features/guest/guestCard';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { cleanGuestName, GUEST_NAME_MAX, type GuestProfile } from '../../stores/GuestCardStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { BottomSheet } from '../vh/BottomSheet';
import { SegmentedControl } from '../vh/SegmentedControl';
import { VhIcon } from '../vh/VhIcon';

import '../../features/family/athletes/athletes.css';
import './welcome.css';

export interface WelcomeSheetProps {
  /** first: the first visit ("Start the card", "Skip"); edit: the card's answers again ("Save", "Cancel"). */
  mode: 'first' | 'edit';
  /** What the card holds now (all null on the first visit). */
  initial: { name: string | null; birthYear: number | null; birthMonth: number | null; gender: string | null };
  /** The browser's local date. */
  today: Date;
  /** The measure list, for the age measure's range; the default range holds while it loads. */
  measures: readonly Measure[];
  /** A bottom sheet on phones, a dialog on desktop. */
  phone: boolean;
  onSubmit: (profile: GuestProfile) => void;
  /** "Skip" (first visit) or "Cancel" (edit), ✕ and Escape. */
  onDismiss: () => void;
}

/**
 * "Who are you measuring?" (guest p12 A, state 2): first name or nickname, birth month and year, gender (README
 * decision 6: Event S needs it). "Start the card" saves the three answers to the card on this device; "Skip" leaves
 * the card without a profile. A birth month and year outside the age measure's range are refused, the same rule as
 * CreateAthlete, so the card can always become an athlete later.
 */
export function WelcomeSheet({ mode, initial, today, measures, phone, onSubmit, onDismiss }: WelcomeSheetProps) {
  const { t, i18n } = useStaticTranslation();
  const monthNames = useMonthNames(i18n.resolvedLanguage);
  const ids = { name: useId(), birth: useId(), birthHint: useId(), gender: useId(), titleId: useId() };
  const [name, setName] = useState(initial.name ?? '');
  const [month, setMonth] = useState<number | ''>(initial.birthMonth ?? '');
  const [year, setYear] = useState<number | ''>(initial.birthYear ?? '');
  const [gender, setGender] = useState<Gender | null>(initial.gender === 'Male' || initial.gender === 'Female' ? initial.gender : null);
  const years = useMemo(() => birthYears(today), [today]);
  const range = useMemo(() => ageRange(measures), [measures]);

  const birthSet = month !== '' && year !== '';
  const future = month !== '' && year !== '' && year === today.getFullYear() && month > today.getMonth() + 1;
  const outside = month !== '' && year !== '' && !future && !birthAllowed(year, month, today, measures);
  const birthError = future ? t('guest.welcome.future') : outside ? t('guest.welcome.range', { min: range.min, max: range.max }) : null;
  const clean = cleanGuestName(name);
  const valid = clean !== null && birthSet && !birthError && gender !== null;
  const age = month !== '' && year !== '' && !birthError ? ageOn(year, month, today) : null;

  const submit = (e?: FormEvent) => {
    e?.preventDefault();
    // `valid` already says all four are set; the checks narrow the types.
    if (!valid || gender === null || clean === null) return;
    onSubmit({ name: clean, birthYear: year, birthMonth: month, gender });
  };

  const first = mode === 'first';
  const fields = (
    <div className="af-form wl-fields">
      <div className="af-field">
        <label className="af-label" htmlFor={ids.name}>{t('guest.welcome.nameLabel')}</label>
        <input id={ids.name} className="af-input" type="text" autoComplete="off" maxLength={GUEST_NAME_MAX} autoFocus
          placeholder={t('guest.welcome.nameLabel')} value={name} onChange={(e) => setName(e.target.value)} />
      </div>
      <div className="af-field" role="group" aria-labelledby={ids.birth} aria-describedby={ids.birthHint}>
        <span className="af-label" id={ids.birth}>{t('family.athletes.birth.label')}</span>
        <div className="af-2 af-2--tight">
          <select className={month === '' ? 'af-select af-select--ph' : 'af-select'} aria-label={t('family.athletes.birth.monthLabel')}
            aria-invalid={!!birthError} value={month} onChange={(e) => setMonth(e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">{t('family.athletes.birth.month')}</option>
            {monthNames.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
          </select>
          <select className={year === '' ? 'af-select af-select--ph' : 'af-select'} aria-label={t('family.athletes.birth.yearLabel')}
            aria-invalid={!!birthError} value={year} onChange={(e) => setYear(e.target.value === '' ? '' : Number(e.target.value))}>
            <option value="">{t('family.athletes.birth.year')}</option>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
        {birthError && <span className="af-err" role="alert">{birthError}</span>}
        <span id={ids.birthHint} className="af-hint">
          {age !== null ? t('guest.welcome.ageHint', { age }) : t('family.athletes.birth.hint')}
        </span>
      </div>
      <div className="af-field">
        <span className="af-label" id={ids.gender}>{t('family.athletes.gender.label')}</span>
        <SegmentedControl<Gender> label={t('family.athletes.gender.label')} value={gender} onChange={setGender}
          options={[{ value: 'Female', label: t('family.athletes.gender.girl') }, { value: 'Male', label: t('family.athletes.gender.boy') }]} />
        <span className="af-hint">{t('family.athletes.gender.hint')}</span>
      </div>
      <p className="wl-note"><VhIcon name="lock" /><span>{t('guest.welcome.note')}</span></p>
    </div>
  );

  const actions = (
    <>
      <Button type="submit" variant="contained" color="gold" startIcon={<VhIcon name="check" />} disabled={!valid}>
        {first ? t('guest.welcome.start') : t('guest.welcome.save')}
      </Button>
      <Button type="button" variant="text" onClick={onDismiss}>{first ? t('guest.welcome.skip') : t('guest.welcome.cancel')}</Button>
    </>
  );

  if (phone) {
    return (
      <BottomSheet open onClose={onDismiss} title={t('guest.welcome.title')} closeLabel={t('guest.welcome.close')}>
        <VhThemeProvider className="wl-scope">
          <form onSubmit={submit} noValidate className="wl-form">
            {fields}
            <div className="wl-actions">{actions}</div>
          </form>
        </VhThemeProvider>
      </BottomSheet>
    );
  }

  return (
    <Dialog open aria-labelledby={ids.titleId} onClose={onDismiss} PaperProps={{ className: 'wl-dlg' }}>
      <VhThemeProvider className="wl-scope">
        <form onSubmit={submit} noValidate className="wl-form">
          <header className="wl-head">
            <span className="wl-kline" aria-hidden="true" />
            <VhIcon name="user" size={26} />
            <h2 id={ids.titleId}>{t('guest.welcome.title')}</h2>
            <button type="button" className="wl-close" aria-label={t('guest.welcome.close')} onClick={onDismiss}><VhIcon name="close" size={20} /></button>
          </header>
          <div className="wl-body">{fields}</div>
          <footer className="wl-foot">
            {actions}
            <span className="wl-sp" />
            {first && <span className="wl-skipnote">{t('guest.welcome.skipNote')}</span>}
          </footer>
        </form>
      </VhThemeProvider>
    </Dialog>
  );
}
