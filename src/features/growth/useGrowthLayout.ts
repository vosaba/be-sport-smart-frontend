import useMediaQuery from '@mui/material/useMediaQuery';

import { PHONE_QUERY } from '../shell/useShell';

import type { GrowthLayout } from './growthHeaderText';

/** p08 Growth C's desktop layout from 1200 px; the stacked layout from 600 px. */
export const DESKTOP_QUERY = '(min-width: 1200px)';

export function useGrowthLayout(): GrowthLayout {
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const desktop = useMediaQuery(DESKTOP_QUERY, { noSsr: true });
  return phone ? 'phone' : desktop ? 'desktop' : 'tablet';
}
