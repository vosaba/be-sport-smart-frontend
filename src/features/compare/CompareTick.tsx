import type { RankedSportRow } from '../../domain/athlete';
import { MAX_PICKS } from '../../domain/compare';
import { useSportName } from '../../hooks/useSportName';
import { useCompareStore } from '../../stores/CompareStore';
import { useT } from '../sport/useSportDetail';

import { tickLabel } from './compareCopy';

import './compare.css';

/**
 * The tick box of a sport row ("Compare Volleyball"): a native checkbox, so Space ticks it. A click or key press in it
 * never opens the sport (the row's handler ignores controls). With three picked the others are disabled; the bar says why.
 */
export function CompareTick({ row }: { row: RankedSportRow }) {
  const t = useT();
  const { sportName } = useSportName();
  const checked = useCompareStore((s) => s.picked.includes(row.slug));
  const full = useCompareStore((s) => s.picked.length >= MAX_PICKS);
  const toggle = useCompareStore((s) => s.toggle);
  return (
    <label className="cmp-tick">
      <input type="checkbox" checked={checked} disabled={!checked && full} aria-label={tickLabel(sportName(row.key), t)}
        onChange={() => toggle(row.slug)} />
    </label>
  );
}
