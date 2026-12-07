// Default English copy of the core components. Every component also takes its text as props, so pages can pass
// translated strings (i18n keys arrive with B3b); these are the fallbacks and the design's wording.
import type { RankTier } from '../../theme/vh/tokens';

export const patchStateText = {
  earned: 'earned',
  inProgress: 'in progress',
  notStarted: 'not earned yet',
  requested: 'requested, waiting for Combine Day',
} as const;

export const rankTierText: Record<RankTier, string> = {
  top1: 'The Best Choice',
  top2: 'Excellent Choice',
  top3: 'Highly Recommended',
  top4: 'Recommended',
  top5: 'Good Option',
  top6: 'Considerable Choice',
  top7: 'Not Recommended',
  unknown: 'Unknown',
};

export const pipsText = { 0: 'not used', 1: 'uses it a little', 2: 'uses it some', 3: 'uses it a lot' } as const;
