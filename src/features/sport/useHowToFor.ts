// How to measure for a measure, from the static and runtime translations (G1-C5's howToFor), for the public sport page.
import { useCallback } from 'react';

import { DynamicNamespace, StaticNamespace } from '../../constants/LocalizationConstants';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { type HowTo, howToFor } from '../scorecard/howTo';
import type { Translate } from '../scorecard/translate';

/** True when there is anything to show: a picture, steps, a description or a video. */
export const hasHowTo = (h: HowTo): boolean => h.picture !== null || h.steps.length > 0 || h.description !== null || h.videoId !== null;

export function useHowToFor(): (measure: string, label: string) => HowTo {
  const { t: ts, i18n } = useStaticTranslation();
  return useCallback((measure, label) => {
    const t: Translate = (key, options) => ts(key, options ?? {}) as string;
    return howToFor(measure, label, t, {
      staticLookup: (key) => (i18n.exists(key, { ns: StaticNamespace }) ? i18n.t(key, { ns: StaticNamespace, returnObjects: true }) : undefined),
      runtime: (key) => {
        if (!i18n.exists(key, { ns: DynamicNamespace })) return null;
        const v = i18n.t(key, { ns: DynamicNamespace });
        return typeof v === 'string' && v.trim() !== '' ? v.trim() : null;
      },
    });
  }, [ts, i18n]);
}
