import { createContext, useContext } from 'react';

import type { AthleteSource } from '../../domain/athlete';

/**
 * A source provided for a part of the page tree wins over the default one. G6's shared link page provides its
 * read-only source this way; tests use it to inject a mocked source.
 */
export const AthleteSourceContext = createContext<AthleteSource | null>(null);

export const useInjectedAthleteSource = (): AthleteSource | null => useContext(AthleteSourceContext);
