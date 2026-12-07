import type { ReactNode } from 'react';

import type { AthleteSource } from '../../domain/athlete';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import { CompareWithButton } from '../compare/CompareWithButton';

import { ShareSportButton } from './ShareSportButton';

/** What a slot gets to draw its action. */
export interface SportActionsContext {
  /** The sport (never a position: position addresses redirect to their sport). */
  entry: CatalogueEntry;
  /** "Volleyball". */
  sportName: string;
  /** The current athlete's source (for C5: nothing; C6 never reads the athlete: the shared page is about the sport). */
  source: AthleteSource;
  /** beside the list (1360 px and wider), over it (600 to 1359 px), or a full page (phones). */
  mode: SportPanelMode;
}

export type SportPanelMode = 'beside' | 'over' | 'page';

type Slot = ((ctx: SportActionsContext) => ReactNode) | null;

// ┌──────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ The two slots. C5 sets COMPARE_SLOT ("Compare with…", CompareWithButton); C6 sets SHARE_SLOT ("Share sport   │
// │ page" and its note, ShareSportButton). One line each.                                                         │
// └──────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
const COMPARE_SLOT: Slot = (ctx) => <CompareWithButton {...ctx} />;
const SHARE_SLOT: Slot = (ctx) => <ShareSportButton {...ctx} />;

export interface SportActionsProps extends SportActionsContext {
  /** Tests (and the dev demo) fill the slots here; the app uses the slots above. */
  slots?: { compare?: Slot; share?: Slot };
}

/**
 * The actions row at the panel's foot (p06 A: "Compare with…", "Share sport page"). Empty slots draw nothing, and the
 * row is hidden until one is filled. On phones it stays at the foot of the screen, above the bottom tabs.
 */
export function SportActions({ slots, ...ctx }: SportActionsProps) {
  const compare = (slots?.compare === undefined ? COMPARE_SLOT : slots.compare)?.(ctx) ?? null;
  const share = (slots?.share === undefined ? SHARE_SLOT : slots.share)?.(ctx) ?? null;
  if (compare === null && share === null) return null;
  return (
    <div className={ctx.mode === 'page' ? 'sd-acts sd-acts--foot' : 'sd-acts'} data-testid="sport-actions">
      {compare}
      {share}
    </div>
  );
}
