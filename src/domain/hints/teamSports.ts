// Team sports, as B4 catalogue row keys (G4-C6): a hint whose first sport is a team sport asks "Train together?",
// any other "Training partners?".
// - The design's eight (redesign/03-varsity-heritage-individual-layouts/_src/d_g4.py TEAM_SPORTS): Volleyball,
//   Basketball, Team Handball, Soccer, Water Polo, Softball, Field Hockey, Lacrosse.
// - Added rule (not in the design; the architect may drop it): Football, Ice Hockey, Rugby, Baseball, Stunt Cheer.

export const DESIGN_TEAM_SPORTS: readonly string[] = [
  'volleyball', 'basketball', 'team_handball', 'soccer', 'water_polo', 'softball', 'field_hockey', 'lacrosse',
];

/** Added rule (see above). */
export const ADDED_TEAM_SPORTS: readonly string[] = ['football', 'ice_hockey', 'rugby', 'baseball', 'stunt_cheer'];

export const TEAM_SPORTS: ReadonlySet<string> = new Set([...DESIGN_TEAM_SPORTS, ...ADDED_TEAM_SPORTS]);

export const isTeamSport = (key: string): boolean => TEAM_SPORTS.has(key);
