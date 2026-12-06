import { zodResolver } from '@hookform/resolvers/zod';
import { useMemo } from 'react';
import { useForm, type UseFormReturn } from 'react-hook-form';

import type { Athlete } from '../../../domain/athlete';
import type { SportCatalogue } from '../../../domain/sports/catalogue';

import {
  addDefaults, athleteFormSchema, type AthleteFormMode, type AthleteFormValues, type AthleteInitialValues, editDefaults,
  playsCatalogue, type TakenColours,
} from './athleteFormSchema';

export interface UseAthleteFormOptions {
  mode: AthleteFormMode;
  /** The athlete being edited (edit). */
  athlete?: Athlete | null;
  initialValues?: AthleteInitialValues;
  taken: TakenColours;
  catalogue: SportCatalogue | null;
  today: Date;
}

/** react-hook-form with the zod rules; validates on every change, so Save can stay off until the form is valid. */
export function useAthleteForm({ mode, athlete, initialValues, taken, catalogue, today }: UseAthleteFormOptions): UseFormReturn<AthleteFormValues> {
  const schema = useMemo(
    () => athleteFormSchema({ mode, today, catalogue: playsCatalogue(catalogue?.sports) }),
    // The day only matters for the month rule; re-making the schema each render would re-validate needlessly.
    [mode, catalogue, today.getFullYear(), today.getMonth()], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const defaultValues = useMemo(
    () => (mode === 'edit' && athlete ? editDefaults(athlete) : addDefaults(taken, initialValues)),
    [], // eslint-disable-line react-hooks/exhaustive-deps -- the form starts once; later changes don't reset it
  );
  // The schema's output (name trimmed) is the same shape as its input, so one type serves both.
  return useForm<AthleteFormValues>({ mode: 'onChange', defaultValues, resolver: zodResolver(schema) as never });
}

/** Month names for the birth month select, in the page's language. */
export function useMonthNames(language: string | undefined): string[] {
  return useMemo(() => {
    const format = new Intl.DateTimeFormat(language || 'en', { month: 'long' });
    return Array.from({ length: 12 }, (_, i) => format.format(new Date(2000, i, 1)));
  }, [language]);
}

