import { describe, expect, it } from 'vitest';

import i18nForTests from '../../test/i18nForTests';

import {
  combineDayBoxAria, combineDayBoxText, combineDayFoot, combineDayPhoneLine, facilitySlipCopy,
} from './combineDayCopy';
import type { CombineDayPhase } from './combineDayPhase';
import type { Translate } from './translate';

// G1-C4's Combine Day copy table, row by row (static i18n and the defaults agree).
const t: Translate = (key, options) => i18nForTests.t(key, options ?? {}) as string;
const info = (phase: CombineDayPhase, date: string | null = null) => ({ phase, date });

describe('the Combine Day copy table', () => {
  it.each([
    ['none', null, 'At a facility', 'Shuttle run, measured at a facility', 'A coach measures these three at a Combine Day.', 'Request one', 'At a facility'],
    ['requested', '2026-12-05', 'Requested · 5 Dec', 'Shuttle run, Combine Day requested on 5 December', 'Requested 5 Dec.', 'Combine Day', 'Requested'],
    ['booked', '2027-03-13', 'Booked · 13 Mar', 'Shuttle run, Combine Day booked for 13 March', 'Booked for Sat 13 Mar.', 'Combine Day', 'Booked'],
    ['resultsPending', '2027-03-13', 'Measured · 13 Mar', 'Shuttle run, measured at Combine Day on 13 March, result on its way',
      'Measured 13 Mar. Results are on their way.', 'Combine Day', 'Results soon'],
  ] as const)('%s: box, aria, foot, link and phone line', (phase, date, box, aria, foot, link, phone) => {
    expect(combineDayBoxText(info(phase, date), t)).toBe(box);
    expect(combineDayBoxAria(info(phase, date), 'Shuttle run', t)).toBe(aria);
    expect(combineDayFoot(info(phase, date), t)).toMatchObject({ text: foot, link: { text: link } });
    expect(combineDayPhoneLine(phase, t)).toBe(phone);
  });

  it('results: the foot dates the newest coach value, no link; boxes without a coach value read as none', () => {
    expect(combineDayFoot(info('results', '2027-03-13'), t)).toEqual({ text: 'Measured by a coach on 13 Mar.', link: null, waiting: false });
    expect(combineDayBoxText(info('results', '2027-03-13'), t)).toBe('At a facility');
    expect(combineDayPhoneLine('results', t)).toBe('At a facility');
  });

  it('a missing date drops the date part', () => {
    expect(combineDayBoxText(info('requested'), t)).toBe('Requested');
    expect(combineDayBoxAria(info('booked'), 'Kick speed', t)).toBe('Kick speed, Combine Day booked');
    expect(combineDayFoot(info('requested'), t).text).toBe('Requested.');
    expect(combineDayFoot(info('results'), t).text).toBe('Measured by a coach.');
  });

  it('the facility slip (C5): badge and text by phase; a coach value is shown as is', () => {
    expect(facilitySlipCopy(info('none'), 'shuttle run', t)).toEqual({
      badge: 'At a facility', text: 'A coach measures shuttle run at a Combine Day, with the other two timed events.',
    });
    expect(facilitySlipCopy(info('requested', '2026-12-05'), 'shuttle run', t)).toEqual({ badge: 'Requested', text: 'Requested on 5 Dec. We’ll contact you within 2 days.' });
    expect(facilitySlipCopy(info('booked', '2027-03-13'), 'shuttle run', t)).toEqual({ badge: 'Booked', text: 'Booked for Sat 13 Mar.' });
    expect(facilitySlipCopy(info('resultsPending', '2027-03-13'), 'shuttle run', t)).toEqual({ badge: 'Results soon', text: 'Measured on 13 Mar. Results are on their way.' });
    expect(facilitySlipCopy(info('results', '2027-03-13'), 'shuttle run', t, '11.8 sec')).toEqual({ badge: '11.8 sec', text: 'Measured by a coach on 13 Mar.' });
  });
});
