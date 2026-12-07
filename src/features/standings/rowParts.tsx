// Parts the standings table (600 px and wider) and the phone list share: the recommendation chip with the kind
// "Not Recommended" tooltip, the group toggle and the "Plays" tag.
import { useId, useState } from 'react';

import { RankChip, Tag, VhIcon } from '../../components/vh';
import type { Translate } from '../../domain/translate';
import type { AthleteColour, RankTier } from '../../theme/vh/tokens';

import type { StandingsRowView } from './rows';
import { notRecommendedTip, playsText, positionsCountText } from './standingsCopy';

/**
 * The recommendation chip. "Not Recommended" carries the brand book's kind tooltip ("Suits Mia less right now. Bodies
 * change; check again next season."): the chip is a button described by the tip, shown on hover, on keyboard focus and
 * on a tap, never by hover only.
 */
export function TierChip({ tier, label, short = false, name, t }: { tier: RankTier; label: string; short?: boolean; name: string | null; t: Translate }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const chip = <RankChip tier={tier} label={label} short={short} />;
  if (tier !== 'top7') return chip;
  return (
    <span className="st-tip" onMouseEnter={() => setOpen(true)} onMouseLeave={() => setOpen(false)}>
      <button
        type="button"
        className="st-tip__btn vh-hit"
        aria-describedby={id}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={(e) => { if (e.key === 'Escape') setOpen(false); }}
      >
        {chip}
      </button>
      <span role="tooltip" id={id} className="st-tip__text" hidden={!open}>{notRecommendedTip(name, t)}</span>
    </span>
  );
}

/** "6 positions" with a chevron; its name adds the sport for screen readers ("Volleyball: 6 positions"). */
export function GroupToggle({ view, onToggle, t }: { view: StandingsRowView; onToggle: (key: string) => void; t: Translate }) {
  return (
    <button type="button" className="st-gtog vh-hit" aria-expanded={view.open} onClick={() => onToggle(view.row.key)}>
      <span className="st-sr">{view.name}: </span>
      {positionsCountText(view.row.positions.length, t)}
      <VhIcon name={view.open ? 'chevron-up' : 'chevron-down'} />
    </button>
  );
}

export function PlaysTag({ colour, t }: { colour: AthleteColour | null; t: Translate }) {
  return <Tag variant="plays" colour={colour ?? undefined}>{playsText(t)}</Tag>;
}

