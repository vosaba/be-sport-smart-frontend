import { describe, expect, it } from 'vitest';

import { row } from './__fixtures__/designStates';
import { splitTiles } from './boardCopy';
import { scoreboardTiles, TOP_SPORTS_COUNT } from './model';

const keys = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];
const tilesFor = (ranks: (number | null)[]) =>
  scoreboardTiles(ranks.map((r, i) => row(keys[i], r, r === null ? 0 : r)), []);

describe('the band keeps 5 tiles when ties push past 5', () => {
  it('ranks 1, 1, 3, 4, 4, 4, 4, 4: eight from B4, five shown with real ranks, "+3 tied"', () => {
    const tiles = tilesFor([1, 1, 3, 4, 4, 4, 4, 4]);
    expect(tiles).toHaveLength(8);
    const { shown, extra } = splitTiles(tiles, TOP_SPORTS_COUNT);
    expect(shown.map((x) => x.rank)).toEqual([1, 1, 3, 4, 4]);
    expect(shown.map((x) => x.key)).toEqual(tiles.slice(0, 5).map((x) => x.key));
    expect(extra).toBe(3);
  });

  it('exactly 5: all shown, nothing extra', () => {
    const { shown, extra } = splitTiles(tilesFor([1, 2, 3, 4, 5]), TOP_SPORTS_COUNT);
    expect(shown).toHaveLength(5);
    expect(extra).toBe(0);
  });

  it('fewer than 5: all shown, nothing extra', () => {
    const { shown, extra } = splitTiles(tilesFor([1, 2, 3]), TOP_SPORTS_COUNT);
    expect(shown.map((x) => x.rank)).toEqual([1, 2, 3]);
    expect(extra).toBe(0);
  });

  it('all equal (decision 15): no tiles, so no ranks and no "+n tied"', () => {
    const tiles = scoreboardTiles(keys.map((k) => row(k, null, 0)), []);
    expect(splitTiles(tiles, TOP_SPORTS_COUNT)).toEqual({ shown: [], extra: 0 });
  });
});
