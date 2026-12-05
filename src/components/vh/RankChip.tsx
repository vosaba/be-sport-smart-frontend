import type { RankTier } from '../../theme/vh/tokens';

import { rankTierText } from './strings';

import './vh.css';

// Glyphs from the brand book (redesign/03-varsity-heritage/_src/ui.py): the glyph carries the order as well as the
// colour does, so the chip reads without colour.
const GLYPH: Record<RankTier, JSX.Element> = {
  top1: <path d="M8 1.6l1.9 4 4.3.6-3.1 3 .8 4.3L8 11.4l-3.9 2.1.8-4.3-3.1-3 4.3-.6z" fill="currentColor" />,
  top2: <path d="M2.5 4h11M2.5 8h11M2.5 12h11" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />,
  top3: <path d="M2.5 5.5h11M2.5 10.5h11" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />,
  top4: <path d="M2.5 8h11" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" />,
  top5: <circle cx="8" cy="8" r="3.6" fill="currentColor" />,
  top6: <circle cx="8" cy="8" r="4.4" fill="none" stroke="currentColor" strokeWidth={2.2} />,
  top7: <circle cx="8" cy="8" r="4.8" fill="none" stroke="currentColor" strokeWidth={2} strokeDasharray="2.6 2.4" />,
  unknown: (
    <>
      <path d="M5.7 6.2a2.4 2.4 0 1 1 3.6 2.1c-.9.5-1.3 1-1.3 1.9" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" />
      <circle cx="8" cy="13" r="1.2" fill="currentColor" />
    </>
  ),
};

export interface RankChipProps {
  tier: RankTier;
  /** The recommendation's words; defaults to the design's. */
  label?: string;
  /** Glyph only (tight rows); it keeps its name for screen readers. */
  short?: boolean;
  className?: string;
}

/** The ranking (recommendation) chip: one of seven tiers, plus Unknown. */
export function RankChip({ tier, label, short = false, className }: RankChipProps) {
  const text = label ?? rankTierText[tier];
  const cls = ['vh-chip', `vh-chip--${tier}`, short && 'vh-chip--glyph', className].filter(Boolean).join(' ');
  const glyph = <svg viewBox="0 0 16 16" aria-hidden="true" focusable="false">{GLYPH[tier]}</svg>;
  if (short) return <span className={cls} role="img" aria-label={text}>{glyph}</span>;
  return <span className={cls}>{glyph}{text}</span>;
}
