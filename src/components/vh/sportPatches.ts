import badminton from './assets/patch-badminton.svg';
import basketball from './assets/patch-basketball.svg';
import fencing from './assets/patch-fencing.svg';
import rowing from './assets/patch-rowing.svg';
import soccer from './assets/patch-soccer.svg';
import swimming from './assets/patch-swimming.svg';
import tennis from './assets/patch-tennis.svg';
import volleyball from './assets/patch-volleyball.svg';

// The 8 drawn patches (brand book art, redesign/03-varsity-heritage/assets/illustrations/patch-*.svg).
export const ART = { badminton, basketball, fencing, rowing, soccer, swimming, tennis, volleyball } as const;

export const drawnSportPatches = Object.keys(ART) as (keyof typeof ART)[];

// Monograms the designs set by hand (redesign/.../_src/dk.py ABBR), keyed by the sport's words in lower case, so
// a display name ("Team Handball") and a catalogue key ("team_handball") both find them.
const ABBR: Record<string, string> = {
  'team handball': 'TH', 'water polo': 'WP', softball: 'SB', 'field hockey': 'FH', lacrosse: 'LX', diving: 'DV',
  squash: 'SQ', triathlon: 'TR', gymnastics: 'GY', 'cross country track and field': 'XC', 'synchronized swimming': 'SY',
  sailing: 'SA', 'nordic skiing': 'NS', 'stunt cheer': 'SC', 'acrobatics and tumbling': 'AT', baseball: 'BB', golf: 'GO',
  archery: 'AR', 'ice hockey': 'IH', bowling: 'BW', 'equestrian horseback': 'EQ', rugby: 'RU', riflery: 'RI',
  wrestling: 'WR', football: 'FB',
};

/** "Team Handball", "team_handball", "team-handball", "TeamHandball" → ["team", "handball"]. */
export function words(key: string): string[] {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .toLowerCase()
    .split(/[^\p{L}\p{N}]+/u)
    .filter(Boolean);
}

export function hasDrawnPatch(key: string): boolean {
  return words(key).join('') in ART;
}

/**
 * Two-letter monogram for any sport key or name: the design's own where it set one, else the initials of the
 * first two words, else the first two letters.
 */
export function sportMonogram(key: string): string {
  const w = words(key);
  if (w.length === 0) return '?';
  const set = ABBR[w.join(' ')];
  if (set) return set;
  const letters = w.length > 1 ? Array.from(w[0])[0] + Array.from(w[1])[0] : Array.from(w[0]).slice(0, 2).join('');
  return letters.toLocaleUpperCase();
}

