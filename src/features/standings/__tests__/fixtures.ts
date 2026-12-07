// Standings test fixtures: the design's made-up scores (redesign/03-varsity-heritage-individual-layouts/_src/dk.py MIA,
// MIA_POS, LEO, LEO_POS) on the real 33-row catalogue, a few made-up sport profiles and required measures. Made-up
// athletes from the scorecard fixtures; never the dev seed, never real data.
import { toSportCatalogue } from '../../../api/core';
import type { SportCatalogDto, SportUseDto } from '../../../api/types';
import type { AthleteResults, AthleteSource, Play } from '../../../domain/athlete';
import type { SportCatalogue } from '../../../domain/sports/catalogue';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { rankedFor, sportCatalogDto } from '../../../test/catalogueFixture';
import { makeAthleteSource } from '../../../test/makeAthleteSource';
import { AVA, AVA_LATEST, LEO, LEO_LATEST, MIA, MIA_LATEST, results } from '../../scorecard/__fixtures__/designStates';

/** Mia's board in the design (dk.py MIA, MIA_POS), by entry name. Groups without a computation take their best position. */
export const MIA_SCORES: Record<string, number> = {
  volleyball: 1.71, volleyball_outside_hitter: 1.64, volleyball_setter: 1.79, volleyball_rightside_hitter: 2.05, volleyball_middle_blocker: 2.31,
  libero: 3.42, defensive_specialist: 3.77,
  rowing: 2.48, tennis: 2.83, basketball: 3.9, swimming: 4.35, badminton: 5.06, team_handball: 5.62, fencing: 6.21, water_polo: 6.57, soccer: 6.88,
  softball_outfielder: 7.34, softball_infielder: 7.42, softball_pitcher: 8.05, softball_catcher: 9.21,
  field_hockey: 7.71, lacrosse: 8.12, diving: 8.4, squash: 8.77, triathlon: 9.05, gymnastics: 9.63, cross_country_track_field: 9.98,
  synchronized_swimming: 10.41, sailing: 10.86, skiing_nordic: 11.2,
  stunt_cheer_flyer: 11.74, stunt_cheer_back_spot: 12.4, stunt_cheer_base: 14.02,
  acrobatics_and_tumbling: 12.15, baseball: 12.6, golf: 13.02, archery: 13.77, ice_hockey: 14.21, bowling: 14.8, equestrian_horseback: 15.36,
  rugby: 16.02, riflery: 16.55, wrestling: 17.4,
  football_wide_receiver: 18.26, football_quarterback: 19.8, football_running_back: 21.1, football_tight_end: 23.5, football_offensive_lineman: 25.9,
};

/** Leo's: Basketball No. 1, Volleyball No. 2 with Setter first of its positions (dk.py LEO, LEO_POS); the rest as Mia's, plus 4. */
export const LEO_SCORES: Record<string, number> = {
  ...Object.fromEntries(Object.entries(MIA_SCORES).map(([k, v]) => [k, v + 4])),
  basketball: 1.52, volleyball: 2.1, volleyball_setter: 1.88, volleyball_outside_hitter: 2.02, libero: 2.6, volleyball_middle_blocker: 2.74,
  volleyball_rightside_hitter: 3.3, defensive_specialist: 3.95, rowing: 2.66,
};

/** Made-up "what counts most" (G2-C2): measured boxes only (decision 17). */
export const USES: Record<string, SportUseDto[]> = {
  volleyball: [{ measure: 'height', level: 3 }, { measure: 'wing_span', level: 3 }, { measure: 'age', level: 1 }],
  rowing: [{ measure: 'height', level: 3 }, { measure: 'weight', level: 2 }],
  swimming: [{ measure: 'wing_span', level: 3 }, { measure: 'resting_hr', level: 3 }],
  team_handball: [{ measure: 'wing_span', level: 3 }, { measure: 'throw', level: 2 }],
};

export interface FixtureCatalogueOptions {
  profilesReady?: boolean;
  /** Required measures per sport key (README decision 14: [] for every row with today's config). */
  requires?: Record<string, string[]>;
}

export function catalogueDto({ profilesReady = true, requires = {} }: FixtureCatalogueOptions = {}): SportCatalogDto {
  const dto = sportCatalogDto({ profilesReady, uses: USES });
  return { ...dto, sports: (dto.sports ?? []).map((s) => ({ ...s, requires: requires[s.key as string] ?? s.requires })) };
}

export const fixtureCatalogue = (options: FixtureCatalogueOptions = {}): SportCatalogue => toSportCatalogue(catalogueDto(options));

/** Puts the fixture catalogue in the store, as if GetSportCatalog had answered. */
export function setCatalogue(options: FixtureCatalogueOptions = {}): SportCatalogue {
  const catalogue = fixtureCatalogue(options);
  useSportCatalogStore.setState({ status: 'ready', catalogue, error: null });
  return catalogue;
}

export const resultsFor = (scores: Record<string, number | null>, plays: Play[], over: Partial<AthleteResults> = {}): AthleteResults =>
  results({ ...rankedFor(scores, plays), ...over });

export const miaSource = (over: Partial<AthleteSource> = {}): AthleteSource =>
  makeAthleteSource({ athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: resultsFor(MIA_SCORES, MIA.plays), ...over });

export const leoSource = (over: Partial<AthleteSource> = {}): AthleteSource =>
  makeAthleteSource({ athleteId: LEO.id, athlete: LEO, latest: LEO_LATEST, results: resultsFor(LEO_SCORES, LEO.plays, { sharpness: 58 }), ...over });

export const avaSource = (over: Partial<AthleteSource> = {}): AthleteSource =>
  makeAthleteSource({ athleteId: AVA.id, athlete: AVA, latest: AVA_LATEST, results: resultsFor(MIA_SCORES, AVA.plays, { sharpness: 32 }), ...over });

/** README decision 15: only age and gender known, every one of the 48 results 0. */
export const allEqualScores = (): Record<string, number> => Object.fromEntries(Object.keys(MIA_SCORES).map((k) => [k, 0]));
