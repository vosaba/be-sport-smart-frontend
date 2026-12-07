// The sport catalogue and grouped ranking (01-base B4, spec in G2-C1). Pure logic; the loaded catalogue lives in
// src/stores/SportCatalogStore.ts, display names in src/hooks/useSportName.ts.
export {
  byKey, bySlug, type CatalogueEntry, type CataloguePosition, type CatalogueSport, countsMostFor, entryKeys,
  groupOfPosition, notUsedFor, requiresFor, slugOf, type SportCatalogue, type SportUse, type UseLevel, usesFor,
} from './catalogue';
export { ordinal, ordinalCategory, type OrdinalCategory } from './ordinal';
export { isRanked, rankOf, rankSports, type RawSportResult, type Ranking, topSports, toScore, withRanking } from './ranking';
export { allResultsEqual, finiteSorted, TIER_GAP, tierBoundaries, tierOf, TIERS } from './tiers';
