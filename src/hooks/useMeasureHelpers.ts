import { useCallback, useMemo } from 'react';

import type { Measure } from '../api/core';
import { measureIcon, measureLabel, measureUnit } from '../domain/measures';
import { useMeasures } from '../stores/MeasuresStore';

import { useStaticTranslation } from './UseTranslation';

/** The cached measure list with its labels, units and icons (01-base B3b, measure helpers). */
export function useMeasureHelpers() {
  const { t } = useStaticTranslation();
  const { status, measures, error, retry } = useMeasures();
  const byName = useMemo(() => new Map(measures.map((m) => [m.name, m])), [measures]);
  const label = useCallback((name: string) => measureLabel(name, (key, options) => t(key, options)), [t]);

  return {
    status,
    error,
    retry,
    measures,
    measure: (name: string): Measure | undefined => byName.get(name),
    label,
    unit: measureUnit,
    icon: measureIcon,
  };
}
