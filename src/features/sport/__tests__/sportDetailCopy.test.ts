import { describe, expect, it } from 'vitest';

import en from '../../../../public/locales/en/translate.json';
import {
  bookedCellText, bookedText, combineDayIntroText, rankLineText, regionLabelText, requestedText, resultsPendingText, scoreLineText,
  SPORT_DETAIL_TEXT, startTimeText,
} from '../sportDetailCopy';

// G2-C4: the sport detail's words. The code's English defaults and public/locales/en say the same.

describe('sportDetail copy', () => {
  it('the static English file has every key, with the same words as the code', () => {
    const file = { ...(en as unknown as { sportDetail: Record<string, unknown> }).sportDetail };
    delete file.verdict; // the verdict's words are checked beside the pure helpers (sportVerdict.test.ts)
    delete file.share; // the share dialog's words are checked in Share.test.tsx
    expect(file).toEqual({ ...SPORT_DETAIL_TEXT });
  });

  it('names the region, the rank and the score', () => {
    expect(regionLabelText('Volleyball', 'Leo')).toBe('Volleyball for Leo');
    expect(regionLabelText('Volleyball', null)).toBe('Volleyball');
    expect(rankLineText(2, 33, 'Leo')).toBe('No. 2 of 33 for Leo');
    expect(rankLineText(2, 33, null)).toBe('No. 2 of 33');
    expect(rankLineText(null, 33, 'Leo')).toBe('Not ranked yet for Leo');
    expect(rankLineText(null, null, null)).toBe('Not ranked yet');
    expect(scoreLineText(2.1)).toBe('score 2.10');
    expect(scoreLineText(null)).toBeNull();
  });

  it('counts the timed events in words and takes the points from the caller', () => {
    expect(combineDayIntroText(3, 35)).toBe('A coach times these three. They add the last 35 sharpness points.');
    expect(combineDayIntroText(2, 24)).toBe('A coach times these two. They add the last 24 sharpness points.');
    expect(combineDayIntroText(1, 11)).toBe('A coach times this one. It adds the last 11 sharpness points.');
    expect(combineDayIntroText(4, 40)).toBe('A coach times these 4. They add the last 40 sharpness points.');
  });

  it('words the Combine Day lines, leaving out what isn’t known', () => {
    expect(startTimeText('10:30:00')).toBe('10:30');
    expect(startTimeText('2027-03-13T09:05:00')).toBe('09:05');
    expect(startTimeText(undefined)).toBeNull();
    expect(bookedText('2027-03-13', '10:30', 'Riverside Gym')).toBe('Sat 13 Mar, 10:30, Riverside Gym.');
    expect(bookedText('2027-03-13', undefined, undefined)).toBe('Sat 13 Mar.');
    expect(bookedText(undefined, undefined, undefined)).toBeNull();
    expect(requestedText('2026-12-05')).toBe('Requested 5 Dec. We’ll contact you.');
    expect(requestedText(undefined)).toBe('Requested. We’ll contact you.');
    expect(resultsPendingText('2027-03-13')).toBe('Measured 13 Mar. Results are on their way: we’ll tell you when they’re in.');
    expect(resultsPendingText(undefined)).toBe('Measured. Results are on their way: we’ll tell you when they’re in.');
    expect(bookedCellText('2027-03-13')).toBe('Booked · 13 Mar');
    expect(bookedCellText(null)).toBe('Booked');
  });
});
