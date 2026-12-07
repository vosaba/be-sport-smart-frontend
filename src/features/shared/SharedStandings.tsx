import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import type { RankedSportRow } from '../../domain/athlete';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { paths } from '../../routes';
import type { AthleteColour, RankTier } from '../../theme/vh/tokens';
import type { StandingsRowView } from '../standings/rows';
import { StandingsList } from '../standings/StandingsList';
import { StandingsTable } from '../standings/StandingsTable';

import { standingsCaption } from './sharedCopy';

import '../standings/standings.css';

/** Rows of the table or list that name no child: a sport opens the public sport page. */
export const sharedSportHref = paths.sport;

export interface SharedRowsProps {
  rows: RankedSportRow[];
  name: string;
  colour: AthleteColour;
  /** The sports whose positions start open (the ones the athlete plays; the phone list opens them in place). */
  openKeys: ReadonlySet<string>;
  /** Phones draw the list; wider screens the table with the chip under the name (no "What counts most" column). */
  phone: boolean;
  /** Names the table for screen readers when the caption isn't the standings' ("Volleyball positions"). */
  caption?: string;
}

/**
 * The top-10 rows (and a played sport's positions), drawn with G2's own table and list (p05 A) through the shared
 * source: ranks with ties, tiers over all 48 entries, "Plays" marks, "1st of 6 positions". No highlight chip, no compare
 * tick box, no "What counts most" column: the link has no profile to go with it.
 */
export function SharedRows({ rows, name, colour, openKeys, phone, caption }: SharedRowsProps) {
  const { t: ts } = useStaticTranslation();
  const { sportName, positionName, ordinal } = useSportName();
  const navigate = useNavigate();
  const [toggled, setToggled] = useState<ReadonlySet<string>>(new Set());

  const isOpen = useCallback((key: string) => openKeys.has(key) !== toggled.has(key), [openKeys, toggled]);
  const onToggle = useCallback((key: string) => setToggled((s) => {
    const next = new Set(s);
    if (next.has(key)) next.delete(key); else next.add(key);
    return next;
  }), []);
  const onOpen = useCallback((slug: string) => navigate(sharedSportHref(slug)), [navigate]);
  const tierLabel = useCallback((tier: RankTier) => ts(`sport.table.labels.${tier}`), [ts]);
  const t = useCallback((key: string, options?: Record<string, unknown>) => ts(key, options ?? {}) as string, [ts]);

  const views = useMemo<StandingsRowView[]>(() => rows.map((row) => ({
    row,
    name: sportName(row.key),
    countsMost: '—',
    needs: null,
    open: row.positions.length > 0 && isOpen(row.key),
    positions: row.positions.map((position) => ({
      position, name: positionName(position.key), ordinal: position.rankInGroup === null ? null : ordinal(position.rankInGroup),
    })),
  })), [rows, sportName, positionName, ordinal, isOpen]);

  const props = {
    rows: views, caption: caption ?? standingsCaption(name, t), name, colour, highlight: false, selectedSlug: null,
    onToggle, onOpen, replace: false, tierLabel, sportHref: sharedSportHref, t,
  };
  return phone ? <StandingsList {...props} /> : <StandingsTable {...props} compact />;
}
