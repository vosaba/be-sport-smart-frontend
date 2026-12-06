// The sport catalogue (01-base B4, spec in G2-C1): 33 rows from GetSportCatalog. A row is a standalone sport
// (`swimming`), a sport with its own computation and positions (`volleyball`), or a group without one (`football`,
// `softball`, `stunt_cheer`). Keys are computation names (a group: its group key); slugs replace `_` with `-`.
// Pure: no React, no store. The catalogue store (src/stores/SportCatalogStore.ts) binds these to the loaded catalogue.

export interface CataloguePosition {
  /** The position entry's computation name: `volleyball_setter`, `libero`, `volleyball_rightside_hitter`. */
  key: string;
  /** `volleyball-setter`, `libero`. Unique across sports and positions. */
  slug: string;
  /** Measure names evaluation checks (README decision 14: empty for every row with today's config). */
  requires: string[];
}

export interface CatalogueSport {
  /** The standalone computation name (`team_handball`) or the group key (`football`). */
  key: string;
  slug: string;
  /** Its own computation; null for Football, Softball and Stunt Cheer. */
  computation: string | null;
  requires: string[];
  /** In the catalogue's (map) order; empty for a sport without positions. */
  positions: CataloguePosition[];
}

export interface SportCatalogue {
  /** The number of rows ("of 33"). Never hard-code it. */
  total: number;
  /** Sorted by key (as the server sends them). */
  sports: CatalogueSport[];
}

/** A sport, or a position with its sport (what `bySlug` resolves). */
export interface CatalogueEntry {
  sport: CatalogueSport;
  position?: CataloguePosition;
}

interface CatalogueIndex {
  sportsByKey: Map<string, CatalogueSport>;
  bySlug: Map<string, CatalogueEntry>;
  groupOfPosition: Map<string, CatalogueSport>;
  requires: Map<string, string[]>;
}

const indexes = new WeakMap<SportCatalogue, CatalogueIndex>();

function indexOf(catalogue: SportCatalogue): CatalogueIndex {
  let index = indexes.get(catalogue);
  if (index) return index;
  index = { sportsByKey: new Map(), bySlug: new Map(), groupOfPosition: new Map(), requires: new Map() };
  for (const sport of catalogue.sports) {
    index.sportsByKey.set(sport.key, sport);
    index.bySlug.set(sport.slug, { sport });
    index.requires.set(sport.key, sport.requires);
    for (const position of sport.positions) {
      index.bySlug.set(position.slug, { sport, position });
      index.groupOfPosition.set(position.key, sport);
      index.requires.set(position.key, position.requires);
    }
  }
  indexes.set(catalogue, index);
  return index;
}

/** The slug of a key: `_` → `-` (`stunt_cheer` → `stunt-cheer`). The catalogue's own slugs win when present. */
export const slugOf = (key: string): string => key.replace(/_/g, '-');

/**
 * A sport or position slug → the sport, with the position for a position slug:
 * `bySlug(c, 'volleyball-setter')` → Volleyball with Setter; `bySlug(c, 'libero')` → Volleyball with Libero.
 * Null for an unknown slug.
 */
export function bySlug(catalogue: SportCatalogue, slug: string): CatalogueEntry | null {
  return indexOf(catalogue).bySlug.get(slug) ?? null;
}

/** A sport key (a catalogue row) → the row. Position keys are not rows: use `groupOfPosition`. */
export function byKey(catalogue: SportCatalogue, key: string): CatalogueSport | null {
  return indexOf(catalogue).sportsByKey.get(key) ?? null;
}

/** A position key → its sport (`libero` → Volleyball, `football_quarterback` → Football). */
export function groupOfPosition(catalogue: SportCatalogue, positionKey: string): CatalogueSport | null {
  return indexOf(catalogue).groupOfPosition.get(positionKey) ?? null;
}

/** The measures a sport or position requires (its `requires`); [] for an unknown key. */
export function requiresFor(catalogue: SportCatalogue, key: string): string[] {
  return indexOf(catalogue).requires.get(key) ?? [];
}

/** Every sport and position key (48 with today's config), sports first, in catalogue order. */
export function entryKeys(catalogue: SportCatalogue): string[] {
  return [
    ...catalogue.sports.filter((s) => s.computation !== null).map((s) => s.computation as string),
    ...catalogue.sports.flatMap((s) => s.positions.map((p) => p.key)),
  ];
}
