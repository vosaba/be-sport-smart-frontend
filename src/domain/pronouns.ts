// Pronouns from an athlete's gender (the gender measure's options: "Male", "Female"). Anything else, or no gender
// yet, falls back to "they", so copy never guesses.

export type Pronouns = {
  /** she / he / they */
  subject: string;
  /** her / him / them */
  object: string;
  /** her / his / their (before a noun: "her scorecard") */
  possessive: string;
  /** hers / his / theirs */
  possessivePronoun: string;
  /** herself / himself / themselves */
  reflexive: string;
};

const she: Pronouns = { subject: 'she', object: 'her', possessive: 'her', possessivePronoun: 'hers', reflexive: 'herself' };
const he: Pronouns = { subject: 'he', object: 'him', possessive: 'his', possessivePronoun: 'his', reflexive: 'himself' };
const they: Pronouns = { subject: 'they', object: 'them', possessive: 'their', possessivePronoun: 'theirs', reflexive: 'themselves' };

export function pronounsFor(gender: string | null | undefined): Pronouns {
  switch (gender?.trim().toLowerCase()) {
    case 'female':
    case 'girl':
      return she;
    case 'male':
    case 'boy':
      return he;
    default:
      return they;
  }
}
