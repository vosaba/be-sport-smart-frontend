// Compare's fixtures: the design's made-up levels (redesign/03-varsity-heritage-individual-layouts/_src/d_g2.py USES)
// with the real measure names, the design's measure order (d_card.py M), and Mia's design card (MIA_ST). Made-up
// athlete; never the dev seed.
import type { TapeSport } from '../../compare';
import type { SportUse } from '../../sports/catalogue';

export const M = {
  age: 'age', gender: 'gender', height: 'height', weight: 'weight', wing: 'wing_span', body: 'somatotype', face: 'jawline', blood: 'blood_type',
  rhr: 'resting_hr', jump: 'long_jump', shuttle: 'shuttle_run', throw: 'throw', kick: 'kick',
} as const;

/** The design's measure order (d_card.py M). */
export const ORDER: string[] = [M.age, M.gender, M.height, M.weight, M.wing, M.body, M.face, M.blood, M.rhr, M.jump, M.shuttle, M.throw, M.kick];
export const FACILITY = new Set<string>([M.shuttle, M.throw, M.kick]);

const uses = (levels: Record<string, 1 | 2 | 3>): SportUse[] => Object.entries(levels).map(([measure, level]) => ({ measure, level }));

/** d_g2.py USES: 3 a lot, 2 some, 1 a little. */
export const VOLLEYBALL: TapeSport = {
  key: 'volleyball',
  uses: uses({ [M.height]: 3, [M.wing]: 3, [M.jump]: 3, [M.shuttle]: 2, [M.throw]: 2, [M.age]: 1, [M.gender]: 1, [M.weight]: 1, [M.body]: 1, [M.rhr]: 1 }),
};
export const BASKETBALL: TapeSport = {
  key: 'basketball',
  uses: uses({ [M.height]: 3, [M.jump]: 3, [M.shuttle]: 3, [M.wing]: 2, [M.weight]: 2, [M.throw]: 2, [M.age]: 1, [M.gender]: 1, [M.body]: 1, [M.rhr]: 1 }),
};
export const SWIMMING: TapeSport = {
  key: 'swimming',
  uses: uses({ [M.wing]: 3, [M.rhr]: 3, [M.height]: 2, [M.weight]: 2, [M.body]: 2, [M.kick]: 2, [M.age]: 1, [M.gender]: 1, [M.jump]: 1, [M.shuttle]: 1 }),
};

export const NAMES: Record<string, string> = { volleyball: 'Volleyball', swimming: 'Swimming', basketball: 'Basketball' };

/** Mia's card as the sentences see it: stamped values by measure (d_card.py MIA_ST); the timed events and Not sure give null. */
export const MIA_VALUES: Record<string, string | null> = {
  [M.age]: '11 yrs', [M.gender]: 'Girl', [M.height]: '148 cm', [M.weight]: '38 kg', [M.wing]: '151 cm', [M.body]: 'Medium build',
  [M.face]: null, [M.blood]: null, [M.rhr]: '78 bpm', [M.jump]: '162 cm', [M.shuttle]: null, [M.throw]: null, [M.kick]: null,
};

const LOWER: Record<string, string> = {
  [M.height]: 'height', [M.weight]: 'weight', [M.wing]: 'wing span', [M.body]: 'body type', [M.rhr]: 'resting pulse', [M.jump]: 'long jump',
  [M.shuttle]: 'shuttle run', [M.throw]: 'throw speed', [M.kick]: 'kick speed', [M.age]: 'age', [M.gender]: 'gender', [M.face]: 'face type', [M.blood]: 'blood type',
};
export const nameOf = (m: string): string => LOWER[m] ?? m;
export const IN_SENTENCE: Record<string, string> = { [M.shuttle]: 'the shuttle run', [M.throw]: 'throw speed', [M.kick]: 'kick speed' };
export const inSentence = (m: string): string => IN_SENTENCE[m] ?? nameOf(m);
