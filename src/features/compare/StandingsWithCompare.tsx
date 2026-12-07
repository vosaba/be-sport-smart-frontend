import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';

import { slugsInAddress, validPicks } from '../../domain/compare';
import { useCompareStore } from '../../stores/CompareStore';
import { useSportCatalog } from '../../stores/SportCatalogStore';
import { PHONE_QUERY } from '../shell/useShell';
import { useT } from '../sport/useSportDetail';
import { StandingsPage, type StandingsPanelContext, type StandingsSlots } from '../standings/StandingsPage';

import { CompareBar } from './CompareBar';
import { cmpText } from './compareCopy';
import { CompareNote } from './CompareNote';
import { CompareTick } from './CompareTick';
import { TaleOfTheTape } from './TaleOfTheTape';

const bar = <CompareBar />;
const note = <CompareNote />;
const tape: NonNullable<StandingsSlots['tape']> = (ctx) => <TaleOfTheTape {...ctx} />;

/**
 * Standings with Compare (G2-C5): fills C3's slots (the tick box column, the note, the bar after the list and the compare
 * view) and keeps the picks in step with a compare address: opening `/standings?compare=a,b,c` makes those sports the
 * picks, so "Change sports" finds them ticked. On a phone the ticks appear only in compare mode.
 */
export function StandingsWithCompare({ panel }: { panel?: (ctx: StandingsPanelContext) => React.ReactNode }) {
  const t = useT();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const picking = useCompareStore((s) => s.picking);
  const { search } = useLocation();
  const { catalogue, bySlug } = useSportCatalog(false);

  useEffect(() => {
    const slugs = slugsInAddress(search);
    if (slugs.length === 0 || !catalogue) return;
    const valid = validPicks(slugs, (slug) => { const entry = bySlug(slug); return !!entry && !entry.position; });
    if (valid.length > 0) useCompareStore.getState().set(valid);
  // bySlug changes with the catalogue only.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, catalogue]);

  const header = cmpText('column', t);
  const lead = useMemo(() => (phone && !picking ? undefined : { header, cell: (row: Parameters<typeof CompareTick>[0]['row']) => <CompareTick row={row} /> }),
    [phone, picking, header]);
  return <StandingsPage panel={panel} lead={lead} filtersExtra={note} after={bar} tape={tape} />;
}
