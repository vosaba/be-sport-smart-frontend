// The standings rows' model and the helpers the table (600 px and wider) and the phone list share.
import type { MouseEvent, ReactNode } from 'react';

import type { RankedPositionRow, RankedSportRow } from '../../domain/athlete';
import type { Translate } from '../../domain/translate';
import type { AthleteColour, RankTier } from '../../theme/vh/tokens';

/** One sport row, ready to draw. */
export interface StandingsRowView {
  row: RankedSportRow;
  /** "Volleyball", "Stunt Cheer". */
  name: string;
  /**
   * The "What counts most" cell: "Height · Wing span"; "—" while profiles aren't ready; for an Unknown row what is
   * missing ("Needs throw speed (Combine Day)") or "—".
   */
  countsMost: string;
  /** Unknown rows: what is missing, or null. Phones and the 600–899 px table show it under the name. */
  needs: string | null;
  /** Its positions are shown. */
  open: boolean;
  positions: StandingsPositionView[];
}

export interface StandingsPositionView {
  position: RankedPositionRow;
  /** "Setter". */
  name: string;
  /** "1st"; null without a score. */
  ordinal: string | null;
}

/**
 * C5's hook: a leading cell per sport row (the compare tick box) and its column header (visually hidden). Positions
 * get an empty cell. Clicks and key presses inside it never open the sport (see onRowClick).
 */
export interface StandingsRowLead {
  header: string;
  cell: (row: RankedSportRow) => ReactNode;
}

export interface StandingsRowsProps {
  rows: StandingsRowView[];
  /** "All 33 sports ranked for Mia. A lower score is a closer match." */
  caption: string;
  name: string | null;
  colour: AthleteColour | null;
  /** "Highlight Mia's sports" is on: played rows and positions get the athlete's tint and a left bar. */
  highlight: boolean;
  /** The sport in the address (/standings/:sport), drawn as selected. */
  selectedSlug: string | null;
  onToggle: (key: string) => void;
  /** Opens a sport (/standings/<slug>). */
  onOpen: (slug: string) => void;
  /** Between sports the address is replaced, so Back returns to /standings (C4's rule). */
  replace: boolean;
  /** "The Best Choice" … from `sport.table.labels.*`. */
  tierLabel: (tier: RankTier) => string;
  lead?: StandingsRowLead;
  /** The address of a sport's row link; default `/standings/<slug>`. The shared page (G6-C6) opens `/sports/<slug>`. */
  sportHref?: (slug: string) => string;
  t: Translate;
}

/** A click on a row opens the sport, unless it came from a control inside it (link, toggle, tick box, tooltip). */
export function onRowClick(event: MouseEvent, slug: string, open: (slug: string) => void): void {
  const target = event.target as Element | null;
  if (target?.closest('a, button, input, label, select, textarea, [data-row-ignore]')) return;
  open(slug);
}


/** Class names of a sport row: No. 1, selected, highlighted. */
export function rowClass(base: string, view: StandingsRowView, selectedSlug: string | null, highlight: boolean): string {
  return [
    base,
    view.row.rank === 1 && `${base}--one`,
    view.row.slug === selectedSlug && `${base}--sel`,
    highlight && view.row.played && `${base}--hl`,
  ].filter(Boolean).join(' ');
}
