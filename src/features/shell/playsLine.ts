import type { Play } from '../../domain/athlete';

const words = (key: string) => key.replace(/[_-]+/g, ' ').trim().toLowerCase();

/**
 * The switcher's subtitle: what the athlete plays, e.g. "volleyball · setter". Built from the catalogue keys until
 * B4's sport names land (then the names come from the catalogue). A position key repeats its sport
 * ("volleyball_setter"), so the sport part is dropped.
 */
export function playsLine(plays: readonly Play[]): string {
  return plays.map(({ sport, position }) => {
    if (!position) return words(sport);
    const own = position.startsWith(`${sport}_`) ? position.slice(sport.length + 1) : position;
    return `${words(sport)} · ${words(own)}`;
  }).join(', ');
}
