import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteResults, AthleteSource } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { AthleteSourceProvider } from '../../stores/athleteSource';
import { useConnectionStore } from '../../stores/ConnectionStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { rankedFor } from '../../test/catalogueFixture';
import i18nForTests from '../../test/i18nForTests';
import { makeAthleteSource } from '../../test/makeAthleteSource';
import { NO_COMBINE_DAY, type CombineDayStatus } from '../combine-day/combineDayStatus';

import {
  AVA, AVA_LATEST, coachValues, DESIGN_MEASURES, LEO, LEO_LATEST, MIA, MIA_LATEST, results, TODAY,
} from './__fixtures__/designStates';
import { type OpenSlip, useEntrySlipStore } from './entrySlipStore';
import { MEASURE } from './events';
import { ScorecardPage } from './ScorecardPage';

// G1-C4: the Scorecard page, read-only (C5 adds the slip). Fixtures from the design's sample states; the ranked rows
// come from B4's ranking over the real 33-row catalogue (rankedFor); a fixed clock (5 Dec 2026).

vi.mock('../../i18', () => import('../../test/i18nForTests'));


const slip = vi.hoisted(() => ({ open: vi.fn(() => Promise.resolve({ saved: false })) }));
vi.mock('./entrySlipStore', async (importOriginal) => ({ ...(await importOriginal<typeof import('./entrySlipStore')>()), openEntrySlip: slip.open }));

const combineDay = vi.hoisted(() => ({ status: null as CombineDayStatus | null }));
vi.mock('../combine-day/combineDayStatus', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../combine-day/combineDayStatus')>();
  return { ...actual, useCombineDayStatus: () => combineDay.status ?? actual.NO_COMBINE_DAY };
});

/** The design's top 5 for Mia (dk.py MIA): Volleyball 1.71, Rowing 2.48, Tennis 2.83, Basketball 3.90, Swimming 4.35. */
const MIA_SCORES = { volleyball: 1.71, rowing: 2.48, tennis: 2.83, basketball: 3.9, swimming: 4.35, golf: 6.2, archery: 7.4 };

const miaResults = (over: Partial<AthleteResults> = {}): AthleteResults =>
  results({ ...rankedFor(MIA_SCORES, MIA.plays), metrics: { bmi: 17.3, bmi_at_18: 20.6, height_at_18: 165.4 }, ...over });

const miaSource = (over: Partial<AthleteSource> = {}): AthleteSource =>
  makeAthleteSource({ athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: miaResults(), ...over });

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const ui = (source: AthleteSource) => (
  <I18nextProvider i18n={i18nForTests}>
    <MemoryRouter initialEntries={['/scorecard']}>
      <AthleteSourceProvider source={source}><ScorecardPage /></AthleteSourceProvider>
    </MemoryRouter>
  </I18nextProvider>
);

const renderPage = (source: AthleteSource = miaSource()) => render(ui(source));

const column = (name: RegExp | string) => screen.getByRole('group', { name });
const box = (name: string) => screen.getByLabelText(name);

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  combineDay.status = null;
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
});
afterEach(() => {
  cleanup(); // before the reset, so no mounted page starts loading the measure list again
  resetClock();
  useMeasuresStore.getState().reset();
});

describe('desktop: the card (Mia, the design’s main state)', () => {
  it('five column heads with their letter patches, names and counts', () => {
    renderPage();
    expect(screen.getAllByRole('img', { name: /^Letter patch/ }).map((p) => p.getAttribute('aria-label'))).toEqual([
      'Letter patch S, earned', 'Letter patch M, earned', 'Letter patch A, earned', 'Letter patch R, earned', 'Letter patch T, not earned yet',
    ]);
    expect(screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent)).toEqual(['Sign-in', 'Measure', 'About me', 'Ready, set', 'Timed events']);
    for (const name of ['Sign-in · From Mia’s profile', 'Measure · 3 of 3', 'About me · 3 of 3 · 2 not sure', 'Ready, set · 2 of 2', 'Timed events · At a facility']) {
      expect(column(name)).toBeInTheDocument();
    }
  });

  it('13 boxes with the labels of the box table; profile boxes are not buttons', () => {
    renderPage();
    const labels = [
      'Age, 11, from Mia’s profile', 'Gender, Girl, from Mia’s profile',
      'Height, 148 cm, stamped', 'Weight, 38 kg, stamped', 'Wing span, 151 cm, stamped',
      'Body type, Medium build, stamped', 'Face type, marked not sure', 'Blood type, marked not sure',
      'Resting pulse, 78 bpm, stamped', 'Long jump, 162 cm, stamped',
      'Shuttle run, measured at a facility', 'Throw speed, measured at a facility', 'Kick speed, measured at a facility',
    ];
    for (const label of labels) expect(box(label)).toBeInTheDocument();
    expect(document.querySelectorAll('[data-measure]')).toHaveLength(13);
    expect(screen.getByRole('group', { name: 'Age, 11, from Mia’s profile' }).tagName).toBe('DIV');
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /stamped|not sure|facility/ })).toHaveLength(11);
    // Label and points as drawn.
    expect(within(box('Height, 148 cm, stamped')).getByText('+10')).toBeInTheDocument();
    expect(within(box('Shuttle run, measured at a facility')).getByText('+13')).toBeInTheDocument();
  });

  it('an empty box reads "Tap to fill"; "+points" hides at 0', () => {
    const latest = { ...MIA_LATEST };
    delete latest[MEASURE.weight];
    useMeasuresStore.setState({ measures: DESIGN_MEASURES.map((m) => (m.name === MEASURE.weight ? { ...m, points: 0 } : m)) });
    renderPage(miaSource({ latest }));
    const weight = screen.getByRole('button', { name: 'Weight, empty' });
    expect(weight).toHaveTextContent('Tap to fill');
    expect(within(weight).queryByText(/^\+/)).toBeNull();
  });

  it('Edit profile is a button (it opens "Edit Mia", G4-C3); Request one links to /combine-day?a={id}', () => {
    renderPage();
    expect(within(column('Sign-in · From Mia’s profile')).getByText(/From Mia’s profile\./)).toBeInTheDocument();
    expect(within(column('Sign-in · From Mia’s profile')).getByRole('button', { name: 'Edit profile' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Edit profile' })).toBeNull();
    const t = column('Timed events · At a facility');
    expect(within(t).getByText(/A coach measures these three at a Combine Day\./)).toBeInTheDocument();
    expect(within(t).getByRole('link', { name: 'Request one' })).toHaveAttribute('href', '/combine-day?a=mia-id');
  });

  it('Leo: "3 of 3 · 1 not sure", Lean build, Oval; Ava: A and R not earned yet', () => {
    const { unmount } = renderPage(makeAthleteSource({ athleteId: LEO.id, athlete: LEO, latest: LEO_LATEST, results: results({ ...rankedFor({ basketball: 1.52 }) }) }));
    expect(column('About me · 3 of 3 · 1 not sure')).toBeInTheDocument();
    expect(box('Body type, Lean build, stamped')).toBeInTheDocument();
    expect(box('Face type, Oval, stamped')).toBeInTheDocument();
    expect(box('Age, 14, from Leo’s profile')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Leo’s tryout scorecard');
    unmount();
    renderPage(makeAthleteSource({ athleteId: AVA.id, athlete: AVA, latest: AVA_LATEST, results: results({ ...rankedFor({ swimming: 1.2 }) }) }));
    expect(screen.getByRole('img', { name: 'Letter patch A, not earned yet' })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: 'Letter patch R, not earned yet' })).toBeInTheDocument();
    expect(box('Height, 135.2 cm, stamped')).toBeInTheDocument();
    expect(box('Wing span, marked not sure')).toBeInTheDocument();
  });

  it('a box opens the slip through openEntrySlip, by click and from the keyboard; facility boxes too', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Height, 148 cm, stamped' }));
    expect(slip.open).toHaveBeenLastCalledWith({ athleteId: 'mia-id', measure: MEASURE.height });
    screen.getByRole('button', { name: 'Weight, 38 kg, stamped' }).focus();
    await user.keyboard('{Enter}');
    expect(slip.open).toHaveBeenLastCalledWith({ athleteId: 'mia-id', measure: MEASURE.weight });
    await user.click(screen.getByRole('button', { name: 'Kick speed, measured at a facility' }));
    expect(slip.open).toHaveBeenLastCalledWith({ athleteId: 'mia-id', measure: MEASURE.kick });
    expect(slip.open).toHaveBeenCalledTimes(3);
  });
});

const openSlip = (athleteId: string, measure: string): OpenSlip => ({
  id: 1, athleteId, measure, measuredOn: TODAY, today: TODAY, returnFocus: null, path: '/scorecard',
});

describe('the open slip (C5 fills the store)', () => {
  it('the box whose slip is open is raised with aria-pressed; on the phone its line too', () => {
    useEntrySlipStore.setState({ open: openSlip('mia-id', MEASURE.height) });
    const { unmount } = renderPage();
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Weight, 38 kg, stamped' })).not.toHaveAttribute('aria-pressed');
    unmount();
    setPhone(true);
    renderPage();
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveClass('sc-line--active');
    useEntrySlipStore.setState({ open: null });
  });

  it('another athlete’s open slip raises nothing here', () => {
    useEntrySlipStore.setState({ open: openSlip('leo-id', MEASURE.height) });
    renderPage();
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).not.toHaveAttribute('aria-pressed');
    useEntrySlipStore.setState({ open: null });
  });
});

describe('Combine Day: one test per row of the copy table', () => {
  const T_BOXES = ['Shuttle run', 'Throw speed', 'Kick speed'];

  function setStatus(status: Partial<CombineDayStatus>) {
    combineDay.status = { ...NO_COMBINE_DAY, ...status };
  }

  it('requested 5 Dec: T head "Requested", three "Requested · 5 Dec" boxes, foot "Requested 5 Dec." + Combine Day', () => {
    setStatus({ state: 'requested', requestedOn: TODAY });
    renderPage();
    const t = column('Timed events · Requested');
    expect(within(t).getByRole('img', { name: 'Letter patch T, requested, waiting for Combine Day' })).toBeInTheDocument();
    for (const m of T_BOXES) {
      const b = screen.getByRole('button', { name: `${m}, Combine Day requested on 5 December` });
      expect(b).toHaveTextContent('Requested · 5 Dec');
    }
    expect(within(t).getByText('Requested 5 Dec.')).toBeInTheDocument();
    expect(within(t).getByRole('link', { name: 'Combine Day' })).toHaveAttribute('href', '/combine-day');
    expect(within(t).queryByRole('link', { name: 'Request one' })).toBeNull();
  });

  it('requested with askedToMove: the same', () => {
    setStatus({ state: 'requested', requestedOn: TODAY, askedToMove: true });
    renderPage();
    expect(column('Timed events · Requested')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Combine Day requested on 5 December$/ })).toHaveLength(3);
    expect(screen.getByText('Requested 5 Dec.')).toBeInTheDocument();
  });

  it('a missing requestedOn reads "Requested"', () => {
    setStatus({ state: 'requested' });
    renderPage();
    const b = screen.getByRole('button', { name: 'Shuttle run, Combine Day requested' });
    expect(b).toHaveTextContent(/Requested$/);
    expect(screen.getByText('Requested.')).toBeInTheDocument();
  });

  it('confirmed 13 Mar: "Booked", boxes "Booked · 13 Mar", foot "Booked for Sat 13 Mar."', () => {
    setStatus({ state: 'confirmed', scheduledOn: '2027-03-13' });
    renderPage();
    const t = column('Timed events · Booked');
    expect(screen.getByRole('button', { name: 'Shuttle run, Combine Day booked for 13 March' })).toHaveTextContent('Booked · 13 Mar');
    expect(within(t).getByText('Booked for Sat 13 Mar.')).toBeInTheDocument();
    expect(within(t).getByRole('link', { name: 'Combine Day' })).toBeInTheDocument();
  });

  it('confirmed with resultsPending: "Results on their way", boxes "Measured · 13 Mar", phone lines "Results soon"', () => {
    setStatus({ state: 'confirmed', scheduledOn: '2027-03-13', resultsPending: true });
    const { unmount } = renderPage();
    const t = column('Timed events · Results on their way');
    expect(screen.getByRole('button', { name: 'Throw speed, measured at Combine Day on 13 March, result on its way' })).toHaveTextContent('Measured · 13 Mar');
    expect(within(t).getByText('Measured 13 Mar. Results are on their way.')).toBeInTheDocument();
    expect(within(t).getByRole('img', { name: 'Letter patch T, requested, waiting for Combine Day' })).toBeInTheDocument();
    unmount();
    setPhone(true);
    renderPage();
    expect(screen.getAllByText('Results soon')).toHaveLength(3);
  });

  it('results: coach boxes with COACH and "Measured by a coach on 13 Mar."; the band says it is sharpened', () => {
    setStatus({ state: 'results' });
    const latest = { ...MIA_LATEST, ...coachValues({ [MEASURE.shuttleRun]: '11.8', [MEASURE.throw]: '14.2', [MEASURE.kick]: '15.8' }, '2027-03-13') };
    renderPage(miaSource({ latest }));
    const t = column('Timed events · 3 of 3 · by a coach');
    const shuttle = screen.getByRole('button', { name: 'Shuttle run, 11.8 sec, measured by a coach' });
    expect(within(shuttle).getByText('COACH')).toBeInTheDocument();
    expect(within(t).getByText('Measured by a coach on 13 Mar.')).toBeInTheDocument();
    expect(within(t).getByRole('img', { name: 'Letter patch T, earned' })).toBeInTheDocument();
    expect(screen.getByText('Sharpened by the timed events from Combine Day.')).toBeInTheDocument();
  });

  it('a coach value while requested keeps COACH on that box; the others read Requested', () => {
    setStatus({ state: 'requested', requestedOn: TODAY });
    renderPage(miaSource({ latest: { ...MIA_LATEST, ...coachValues({ [MEASURE.kick]: '15.8' }, '2026-11-20') } }));
    expect(screen.getByRole('button', { name: 'Kick speed, 15.8 m/s, measured by a coach' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /Combine Day requested on 5 December$/ })).toHaveLength(2);
    expect(column('Timed events · Requested')).toBeInTheDocument();
  });

  it('none: "At a facility" and "Request one" to /combine-day?a={id}; the phone lines read "At a facility"', () => {
    const { unmount } = renderPage();
    expect(screen.getAllByRole('button', { name: /measured at a facility$/ })).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Request one' })).toHaveAttribute('href', '/combine-day?a=mia-id');
    unmount();
    setPhone(true);
    renderPage();
    expect(screen.getAllByText('At a facility')).toHaveLength(4); // three lines and the T count
  });

  it('phone: the T lines read "Requested" and the foot line follows the group', () => {
    setStatus({ state: 'requested', requestedOn: TODAY });
    setPhone(true);
    renderPage();
    const group = column('Timed events · Requested');
    expect(within(group).getAllByText('Requested')).toHaveLength(4); // the count and three lines
    expect(screen.getByText('Requested 5 Dec.')).toBeInTheDocument();
  });
});

describe('desktop: the scoreboard band', () => {
  it('title, sub, ruler with label and legend from the points', () => {
    renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeInTheDocument();
    expect(screen.getByText('Fill any box, in any order. The scoreboard above the card moves with every stamp.')).toBeInTheDocument();
    const ruler = screen.getByRole('img', { name: /^Ranking sharpness 61 out of 100/ });
    expect(ruler).toHaveTextContent('Ranking sharpness61/100');
    expect(within(ruler).getByText('home boxes: up to 65')).toBeInTheDocument();
    expect(within(ruler).getByText('Combine Day adds the rest')).toBeInTheDocument();
    expect(screen.getByText('Built from home boxes so far. The timed events at Combine Day will sharpen it.')).toBeInTheDocument();
  });

  it('tiles in rank order from topSports(rows, 5), "Plays" on Volleyball only, chips, scores with two decimals', () => {
    renderPage();
    const list = screen.getByRole('list', { name: 'Sports ranked for Mia. A lower score is a closer match.' });
    const tiles = within(list).getAllByRole('link');
    expect(tiles.map((l) => l.textContent?.replace(/[^A-Za-z]/g, ''))).toEqual([
      expect.stringMatching(/^VolleyballPlays/), expect.stringMatching(/^Rowing/), expect.stringMatching(/^Tennis/),
      expect.stringMatching(/^Basketball/), expect.stringMatching(/^Swimming/),
    ]);
    expect(within(list).getAllByText('Plays')).toHaveLength(1);
    expect(within(tiles[0]).getByText('Plays')).toBeInTheDocument();
    expect(within(tiles[0]).getByText('The Best Choice')).toBeInTheDocument();
    expect(within(tiles[0]).getByText('1.71')).toBeInTheDocument();
    expect(within(tiles[3]).getByText('3.90')).toBeInTheDocument();
    expect(tiles[0]).toHaveAttribute('href', '/standings/volleyball');
    expect(tiles[0]).toHaveAccessibleName('No. 1, Volleyball, Mia plays it. The Best Choice. Score 1.71');
    expect(screen.getByText('Standings · top 5 of 33')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All 33\s*sports/ })).toHaveAttribute('href', '/standings');
  });

  it('a tile links by slug (Team Handball → /standings/team-handball); counts come from the catalogue total', () => {
    renderPage(miaSource({ results: miaResults({ ...rankedFor({ ...MIA_SCORES, team_handball: 1.1 }, MIA.plays), total: 34 }) }));
    const list = screen.getByRole('list', { name: /^Sports ranked for Mia/ });
    expect(within(list).getAllByRole('link')[0]).toHaveAttribute('href', '/standings/team-handball');
    expect(within(list).getAllByRole('link')[0]).toHaveTextContent('Team Handball');
    expect(screen.getByText('Standings · top 5 of 34')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /All 34\s*sports/ })).toBeInTheDocument();
  });

  it('a tie at No. 5 still shows five tiles, the tied one counted on the All card; fewer ranked rows show fewer tiles', () => {
    const { unmount } = renderPage(miaSource({ results: miaResults({ ...rankedFor({ ...MIA_SCORES, golf: 4.35 }, MIA.plays) }) }));
    expect(within(screen.getByRole('list', { name: /^Sports ranked/ })).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.getByText('+1 tied')).toBeInTheDocument();
    unmount();
    renderPage(miaSource({ results: miaResults({ ...rankedFor({ volleyball: 1.71, rowing: 2.48 }, MIA.plays) }) }));
    expect(within(screen.getByRole('list', { name: /^Sports ranked/ })).getAllByRole('listitem')).toHaveLength(2);
  });

  it('not ranked yet while all results are equal (decision 15); no rows at all: "Stamp a few boxes…"', () => {
    const equal = Object.fromEntries(Object.keys(MIA_SCORES).map((k) => [k, 0]));
    const { unmount } = renderPage(miaSource({ results: miaResults({ ...rankedFor(equal, MIA.plays) }) }));
    expect(screen.queryByRole('list', { name: /^Sports ranked/ })).toBeNull();
    expect(screen.getByText('Fill a few more boxes to see Mia’s standings.')).toBeInTheDocument();
    unmount();
    renderPage(miaSource({ results: miaResults({ rows: [], total: null }) }));
    expect(screen.getByText('Stamp a few boxes and the top 5 appears here.')).toBeInTheDocument();
    expect(screen.getByText('Standings · top 5')).toBeInTheDocument();
  });

  it('evaluation failure keeps the last tiles; without any, it says so with Try again and the announcer strip', async () => {
    const { rerender } = renderPage();
    rerender(ui(miaSource({ status: 'error' })));
    expect(within(screen.getByRole('list', { name: /^Sports ranked/ })).getAllByRole('link')).toHaveLength(5);
    expect(useConnectionStore.getState().serverError).toBeNull();

    const refresh = vi.fn(() => Promise.resolve());
    rerender(ui(miaSource({ status: 'error', results: null, refresh })));
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t work out the standings just now.');
    expect(useConnectionStore.getState().serverError).toMatchObject({
      source: 'scorecard', lead: 'Couldn’t refresh the results.', rest: 'These are the last ones we had.',
    });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalled();
    // The card still shows the values.
    expect(box('Height, 148 cm, stamped')).toBeInTheDocument();
  });
});

describe('growth line and save bar', () => {
  it('with the metric: "about 165 cm" (rounded), Estimate, Growth →; without: the waiting line', () => {
    const { unmount } = renderPage();
    const line = screen.getByRole('link', { name: /Projected height at 18: about 165 cm/ });
    expect(line).toHaveAttribute('href', '/growth');
    expect(line).toHaveTextContent('Estimate');
    expect(line).toHaveTextContent('From Mia’s age, gender and height today.');
    expect(screen.getByRole('status')).toHaveTextContent('Stamps save to Mia’s card by themselves.');
    unmount();
    renderPage(miaSource({ results: miaResults({ metrics: { bmi: null, bmi_at_18: null, height_at_18: null } }) }));
    expect(screen.getByText('Projected height at 18 appears once Height is stamped.')).toBeInTheDocument();
  });
});

describe('other sources and states', () => {
  it('a guest source with a card renders the same page: "From Mia’s card · Edit", Add another child, Kept on this device', () => {
    renderPage(miaSource({ kind: 'guest' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: /stamped/ }).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(column('Sign-in · From Mia’s card')).toBeInTheDocument();
    expect(screen.getAllByRole('button', { name: 'Add another child' }).length).toBeGreaterThan(0);
    expect(screen.getByText('Kept on this device')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear card' })).toBeInTheDocument();
  });

  it('a read-only source renders no box buttons, no slip, no action links and no save bar', async () => {
    renderPage(miaSource({ kind: 'shared', readOnly: true }));
    expect(screen.queryAllByRole('button')).toHaveLength(0);
    expect(box('Height, 148 cm, stamped').tagName).toBe('DIV');
    expect(screen.queryByRole('link', { name: 'Request one' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('loading: skeleton band and boxes, busy', () => {
    renderPage(miaSource({ status: 'loading', results: null }));
    expect(screen.getByRole('status', { name: 'Loading the scorecard' })).toHaveAttribute('aria-busy', 'true');
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('the measure list failing shows Try again, which loads it again', async () => {
    const retry = vi.spyOn(useMeasuresStore.getState(), 'retry').mockResolvedValue([]);
    useMeasuresStore.setState({ status: 'error', measures: [], error: { kind: 'server' } });
    renderPage();
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load Mia’s card just now.');
    await act(async () => { screen.getByRole('button', { name: 'Try again' }).click(); });
    expect(retry).toHaveBeenCalled();
  });
});

describe('phone (below 600 px)', () => {
  beforeEach(() => setPhone(true));

  it('the strip shows "No. 1 so far" + sport + small patches + sharpness; no band, ruler or patch block on the page', () => {
    renderPage();
    const strip = screen.getByTestId('sticky-strip');
    expect(strip).toHaveTextContent('No. 1 so far');
    expect(strip).toHaveTextContent('Volleyball');
    expect(within(strip).getByRole('img', { name: /^Sharpness 61 out of 100/ })).toHaveTextContent('Sharpness61/100');
    expect(within(strip).getByRole('group', { name: 'Letter patches' })).toBeInTheDocument();
    expect(screen.getAllByRole('group', { name: 'Letter patches' })).toHaveLength(1);
    expect(screen.queryByText('Ranking sharpness')).toBeNull();
    expect(screen.queryByRole('list', { name: /^Sports ranked/ })).toBeNull();
    expect(screen.getByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeInTheDocument();
    expect(screen.getByText('One line per box.')).toBeInTheDocument();
  });

  it('13 lines, one per box, with the same labels; growth line and save bar at the end', () => {
    renderPage();
    expect(document.querySelectorAll('.sc-line')).toHaveLength(13);
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toHaveTextContent('Height+10148cm');
    expect(screen.getByRole('group', { name: 'Age, 11, from Mia’s profile' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Face type, marked not sure' })).toHaveTextContent('NS');
    expect(screen.getByRole('link', { name: /Projected height at 18/ })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Stamps save to Mia’s card by themselves.');
  });

  it('not ranked yet: the strip reads "—"', () => {
    renderPage(miaSource({ results: miaResults({ ...rankedFor({ volleyball: 0, rowing: 0 }) }) }));
    expect(screen.getByTestId('sticky-strip')).toHaveTextContent('No. 1 so far—');
  });
});
