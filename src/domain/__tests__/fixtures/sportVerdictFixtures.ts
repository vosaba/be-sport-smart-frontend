// Sport verdict fixtures (G2-C4), copied from the design's made-up data:
// - redesign/03-varsity-heritage-individual-layouts/_src/d_card.py: M (the 13 measures, in the design's order), and
//   the athletes' boxes MIA_ST, LEO_ST, AVA_ST (age and gender come from the profile; MIA_ST's "REQ" timed events
//   have no value);
// - _src/d_g2.py: USES (made-up levels for Volleyball, Basketball and Swimming).
// Made-up athletes; never the dev seed, never real data.
import type { LatestValue } from '../../athlete';
import type { SportUse, UseLevel } from '../../sports/catalogue';
import type { VerdictMeasure } from '../../sportVerdict';

/** The design's keys (d_card.py M) → the real measure names. */
const NAME: Record<string, string> = {
  age: 'age', gender: 'gender', height: 'height', weight: 'weight', wing: 'wing_span', body: 'somatotype', face: 'jawline',
  blood: 'blood_type', rhr: 'resting_hr', jump: 'long_jump', shuttle: 'shuttle_run', throw: 'throw', kick: 'kick',
};

/** d_card.py M, in its order; the three timed events are measured at a facility. */
export const DESIGN_ORDER: VerdictMeasure[] = Object.keys(NAME).map((k) => ({
  name: NAME[k], atFacility: k === 'shuttle' || k === 'throw' || k === 'kick',
}));

/** d_card.py M's names ("Wing span", "Resting pulse", "Throw speed"). */
const LABELS: Record<string, string> = {
  age: 'Age', gender: 'Gender', height: 'Height', weight: 'Weight', wing_span: 'Wing span', somatotype: 'Body type', jawline: 'Face type',
  blood_type: 'Blood type', resting_hr: 'Resting pulse', long_jump: 'Long jump', shuttle_run: 'Shuttle run', throw: 'Throw speed', kick: 'Kick speed',
};
export const label = (m: string): string => LABELS[m] ?? m;

/** d_g2.py USES, as the catalogue sends them: by level (highest first), then measure order. */
const DESIGN_USES: Record<string, Record<string, UseLevel>> = {
  volleyball: { height: 3, wing: 3, jump: 3, shuttle: 2, throw: 2, age: 1, gender: 1, weight: 1, body: 1, rhr: 1 },
  basketball: { height: 3, jump: 3, shuttle: 3, wing: 2, weight: 2, throw: 2, age: 1, gender: 1, body: 1, rhr: 1 },
  swimming: { wing: 3, rhr: 3, height: 2, weight: 2, body: 2, kick: 2, age: 1, gender: 1, jump: 1, shuttle: 1 },
};

const order = Object.keys(NAME);
export const USES: Record<string, SportUse[]> = Object.fromEntries(Object.entries(DESIGN_USES).map(([sport, levels]) => [
  sport,
  Object.entries(levels)
    .sort(([a, la], [b, lb]) => lb - la || order.indexOf(a) - order.indexOf(b))
    .map(([k, level]) => ({ measure: NAME[k], level })),
]));

type V = string | 'NS' | 'DNT';

/** Latest values as B2 sends them: age and gender with source "Profile", the rest "Home" (or `source`). */
export function latestOf(profile: { age: string; gender: 'Male' | 'Female' }, boxes: Record<string, V>, source: LatestValue['source'] = 'Home'): Record<string, LatestValue> {
  const out: Record<string, LatestValue> = {
    age: { measure: 'age', value: profile.age, notation: null, measuredOn: null, source: 'Profile' },
    gender: { measure: 'gender', value: profile.gender, notation: null, measuredOn: null, source: 'Profile' },
  };
  for (const [k, v] of Object.entries(boxes)) {
    const name = NAME[k] ?? k;
    const notation = v === 'NS' ? 'NotSure' : v === 'DNT' ? 'DidntTest' : null;
    out[name] = { measure: name, value: notation ? null : v, notation, measuredOn: '2026-09-12', source };
  }
  return out;
}

export const MIA_ST = latestOf({ age: '11', gender: 'Female' }, {
  height: '148', weight: '38', wing: '151', body: 'Mesomorph', face: 'NS', blood: 'NS', rhr: '78', jump: '162',
});
export const LEO_ST = latestOf({ age: '14.5', gender: 'Male' }, {
  height: '172', weight: '58', wing: '176', body: 'Ectomorph', face: 'U-shape', blood: 'NS', rhr: 'NS', jump: '205',
});
export const AVA_ST = latestOf({ age: '9.5', gender: 'Female' }, { height: '135.2', weight: '30.5', wing: 'NS' });
