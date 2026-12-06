// Small counts in words ("three heights in seven months", G3; "five home boxes", G2-C3): one to twelve in words,
// digits above and below (static i18n `common.numberWords.*`).
import { defaultsOnly, type Translate } from './translate';

const WORDS = ['one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'] as const;

/** 1 → "one" … 12 → "twelve"; any other number (0, 13, 2.5) as digits. */
export function numberWord(n: number, t: Translate = defaultsOnly): string {
  if (!Number.isInteger(n) || n < 1 || n > WORDS.length) return String(n);
  const word = WORDS[n - 1];
  return t(`common.numberWords.${word}`, { defaultValue: word });
}
