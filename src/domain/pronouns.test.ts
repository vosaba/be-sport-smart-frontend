import { describe, expect, it } from 'vitest';

import { pronounsFor } from './pronouns';

describe('pronounsFor(gender)', () => {
  it('girl: she, her, her, hers, herself', () => {
    expect(pronounsFor('Female')).toEqual({ subject: 'she', object: 'her', possessive: 'her', possessivePronoun: 'hers', reflexive: 'herself' });
  });

  it('boy: he, him, his, his, himself', () => {
    expect(pronounsFor('Male')).toEqual({ subject: 'he', object: 'him', possessive: 'his', possessivePronoun: 'his', reflexive: 'himself' });
  });

  it.each([[undefined], [null], [''], ['Other'], ['NotSure']])('unknown (%s) falls back to they, them, their', (g) => {
    expect(pronounsFor(g)).toEqual({ subject: 'they', object: 'them', possessive: 'their', possessivePronoun: 'theirs', reflexive: 'themselves' });
  });

  it('reads the gender option case-insensitively, and accepts the profile words Boy and Girl', () => {
    expect(pronounsFor('female').subject).toBe('she');
    expect(pronounsFor(' MALE ').subject).toBe('he');
    expect(pronounsFor('Girl').possessive).toBe('her');
    expect(pronounsFor('Boy').possessive).toBe('his');
  });
});
