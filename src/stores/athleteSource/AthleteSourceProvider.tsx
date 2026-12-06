import type { ReactNode } from 'react';

import type { AthleteSource } from '../../domain/athlete';

import { AthleteSourceContext } from './context';

/** Makes useCurrentAthlete() return `source` below this point (the shared link, tests). */
export function AthleteSourceProvider({ source, children }: { source: AthleteSource; children: ReactNode }) {
  return <AthleteSourceContext.Provider value={source}>{children}</AthleteSourceContext.Provider>;
}
