// C3's `panel` slot for /standings and /standings/:sport (G2-C4): the sport detail by width.
import type { StandingsPanelContext } from '../standings/StandingsPage';

import { SportDetailSlot } from './SportDetailPanel';

export const sportDetailPanel = (ctx: StandingsPanelContext) => <SportDetailSlot {...ctx} />;
