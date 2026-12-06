import { ageOn } from './age';
import type { Athlete, AthleteView } from './athlete';

/** What pages show about a signed-in parent's athlete, with the age in whole years on `today`. */
export function toAthleteView(athlete: Athlete, today: Date): AthleteView {
  return {
    id: athlete.id,
    name: athlete.name,
    colour: athlete.colour,
    age: ageOn(athlete.birthYear, athlete.birthMonth, today),
    gender: athlete.gender,
    plays: athlete.plays,
    birthYear: athlete.birthYear,
    birthMonth: athlete.birthMonth,
  };
}
