// Display names for catalogue keys (01-base B4, spec in G2-C1).
// - Sports: standalone sports and Volleyball keep the runtime (dynamic) `sports.<key>.name`; the three groups
//   without a computation of their own use the static `sports.groups.<key>` ("Football", "Softball", "Stunt Cheer").
// - Positions: the static short names `sports.positions.<key>` ("Setter", "Libero", "Right Side Hitter"), keyed by
//   the position's computation name (`volleyball_rightside_hitter`, the database spelling).
// Anything missing (a sport an admin just added, translations still loading) falls back to the key in words.
import { useCallback, useMemo } from 'react';

import { DynamicNamespace, StaticNamespace } from '../constants/LocalizationConstants';
import { ordinal } from '../domain/sports/ordinal';

import { useDynamicTranslation, useStaticTranslation } from './UseTranslation';

/** `team_handball` → "Team Handball". */
export const keyInWords = (key: string): string =>
  key.split(/[_-]+/).filter(Boolean).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');

export interface SportNames {
  /** A catalogue row's name: "Volleyball", "Team Handball", "Football". */
  sportName: (key: string) => string;
  /** A position's short name: "Setter", "Libero", "Quarterback". */
  positionName: (key: string) => string;
  /** "1st", "2nd", "3rd" in the current language (position ranks: "1st of 6 positions"). */
  ordinal: (n: number) => string;
}

export function useSportName(): SportNames {
  const { t: ts, i18n } = useStaticTranslation();
  const { t: td } = useDynamicTranslation();

  const has = useCallback((key: string) => i18n.exists(key, { ns: StaticNamespace }), [i18n]);

  const sportName = useCallback((key: string): string => {
    if (has(`sports.groups.${key}`)) return ts(`sports.groups.${key}`);
    return td(`sports.${key}.name`, { ns: DynamicNamespace, defaultValue: keyInWords(key) });
  }, [has, ts, td]);

  const positionName = useCallback((key: string): string => {
    if (has(`sports.positions.${key}`)) return ts(`sports.positions.${key}`);
    return td(`sports.${key}.name`, { ns: DynamicNamespace, defaultValue: keyInWords(key) });
  }, [has, ts, td]);

  const ordinalText = useCallback((n: number) => ordinal(n, ts, i18n.resolvedLanguage || 'en'), [ts, i18n]);

  return useMemo(() => ({ sportName, positionName, ordinal: ordinalText }), [sportName, positionName, ordinalText]);
}
