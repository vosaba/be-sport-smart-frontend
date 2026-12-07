import { describe, expect, it } from 'vitest';

import en from '../../../../public/locales/en/translate.json';
import {
  captionText, COMPARE_TEXT, goLabel, inSentenceText, leadText, limitText, MEASURE_IN_SENTENCE, noneText, phoneLeadText, placeText, tickLabel,
} from '../compareCopy';

// G2-C5: Compare's words. The code's English defaults and public/locales/en say the same.

describe('compare copy', () => {
  it('the static English file has every key, with the same words as the code', () => {
    const file = { ...(en as unknown as { compare: Record<string, unknown> }).compare };
    delete file.sentence; // the sentences' words are checked beside the pure helpers (compareSentences.test.ts)
    const measureInSentence = file.measureInSentence;
    delete file.measureInSentence;
    expect(file).toEqual({ ...COMPARE_TEXT });
    expect(measureInSentence).toEqual({ ...MEASURE_IN_SENTENCE });
  });

  it('words the titles, labels and counts', () => {
    expect(leadText('Volleyball, Swimming and Basketball', 'Mia')).toBe('Volleyball, Swimming and Basketball for Mia.');
    expect(leadText('Volleyball and Swimming', null)).toBe('Volleyball and Swimming.');
    expect(phoneLeadText(3, 'Mia')).toBe('Three sports for Mia, side by side.');
    expect(phoneLeadText(2, 'Mia')).toBe('Two sports for Mia, side by side.');
    expect(phoneLeadText(3, null)).toBe('Three sports, side by side.');
    expect(captionText('Mia')).toBe('Tale of the tape for Mia');
    expect(captionText(null)).toBe('Tale of the tape');
    expect(placeText(1, 1.71)).toBe('No. 1 · 1.71');
    expect(placeText(null, 4.2)).toBe('No. —');
    expect(placeText(null, null)).toBe('No. —');
    expect(tickLabel('Volleyball')).toBe('Compare Volleyball');
    expect(goLabel(3)).toBe('Compare 3 sports');
    expect(limitText()).toBe('Up to 3 sports. Remove one to swap.');
    expect(noneText(3, 'face type, blood type')).toBe('None of the three uses: face type, blood type.');
    expect(noneText(2, 'face type')).toBe('Neither uses: face type.');
  });

  it('names a measure in a sentence: the static name, else the lower-case label', () => {
    expect(inSentenceText('shuttle_run', 'shuttle run')).toBe('the shuttle run');
    expect(inSentenceText('throw', 'throw')).toBe('throw speed');
    expect(inSentenceText('grip', 'grip strength')).toBe('grip strength');
  });
});
