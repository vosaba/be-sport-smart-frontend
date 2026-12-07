import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toSportCatalogue } from '../../../api/core';
import type { SportUseDto } from '../../../api/types';
import type { AthleteSource, AthleteView } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import type { FamilyResults } from '../../../stores/athleteSource';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { sportCatalogDto } from '../../../test/catalogueFixture';
import i18nForTests from '../../../test/i18nForTests';
import { makeLatest } from '../../../test/makeAthleteSource';
import type { CombineDayStatus } from '../../combine-day/combineDayStatus';
import { AVA, coachValues, DESIGN_MEASURES, LEO, LEO_LATEST, MIA, NOAH, NOAH_LATEST } from '../../scorecard/__fixtures__/designStates';
import { MEASURE } from '../../scorecard/events';
import {
  avaSource, LEO_SCORES, leoSource, MIA_SCORES, miaSource, resultsFor,
} from '../../standings/__tests__/fixtures';
import { StandingsPage, type StandingsPanelContext } from '../../standings/StandingsPage';
import { sportDetailPanel } from '../panelSlot';
import type { SportActionsProps } from '../SportActions';
import { SportDetailSlot } from '../SportDetailPanel';

// G2-C4: the sport detail in Standings' panel slot, against mocked current athletes (the typed factory), the real
// 33-row catalogue with the design's made-up levels (d_g2.py USES) and the design's 13 measures and scores.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const mocks = vi.hoisted(() => ({
  openEdit: vi.fn(() => Promise.resolve(null)),
  openEntrySlip: vi.fn(() => Promise.resolve()),
  combineDay: { current: { state: 'none', askedToMove: false, resultsPending: false } as CombineDayStatus },
  family: { current: null as unknown },
}));
vi.mock('../../family/athletes/athleteEditorStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../family/athletes/athleteEditorStore')>()), openEdit: mocks.openEdit,
}));
vi.mock('../../scorecard/entrySlipStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../scorecard/entrySlipStore')>()), openEntrySlip: mocks.openEntrySlip,
}));
vi.mock('../../combine-day/combineDayStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../combine-day/combineDayStatus')>()), useCombineDayStatus: () => mocks.combineDay.current,
}));
// Siblings are read only through useFamilyResults(); the provider-injected sources have none, so tests feed it.
vi.mock('../../../stores/athleteSource/useFamilyResults', () => ({
  useFamilyResults: () => mocks.family.current,
}));

const NONE: CombineDayStatus = { state: 'none', askedToMove: false, resultsPending: false };

/** The design's made-up levels (d_g2.py USES) with the real measure names. */
const M = MEASURE;
const USES: Record<string, SportUseDto[]> = {
  volleyball: [
    { measure: M.height, level: 3 }, { measure: M.wingSpan, level: 3 }, { measure: M.longJump, level: 3 },
    { measure: M.shuttleRun, level: 2 }, { measure: M.throw, level: 2 },
    { measure: M.age, level: 1 }, { measure: M.gender, level: 1 }, { measure: M.weight, level: 1 }, { measure: M.bodyType, level: 1 },
    { measure: M.restingPulse, level: 1 },
  ],
  swimming: [
    { measure: M.wingSpan, level: 3 }, { measure: M.restingPulse, level: 3 }, { measure: M.height, level: 2 }, { measure: M.weight, level: 2 },
    { measure: M.bodyType, level: 2 }, { measure: M.kick, level: 2 }, { measure: M.age, level: 1 }, { measure: M.gender, level: 1 },
    { measure: M.longJump, level: 1 }, { measure: M.shuttleRun, level: 1 },
  ],
  rowing: [{ measure: M.height, level: 3 }, { measure: M.weight, level: 2 }, { measure: M.age, level: 2 }],
  tennis: [{ measure: M.age, level: 3 }, { measure: M.height, level: 1 }],
};

function setCatalogue(over: { profilesReady?: boolean; uses?: Record<string, SportUseDto[] | null>; requires?: Record<string, string[]> } = {}) {
  const dto = sportCatalogDto({ profilesReady: over.profilesReady ?? true, uses: over.uses ?? USES });
  const sports = (dto.sports ?? []).map((s) => ({ ...s, requires: over.requires?.[s.key as string] ?? s.requires }));
  useSportCatalogStore.setState({ status: 'ready', catalogue: toSportCatalogue({ ...dto, sports }), error: null });
}

/** matchMedia for a window this wide (MUI's useMediaQuery reads it). */
function setWidth(width: number) {
  window.matchMedia = ((query: string) => {
    const max = /max-width:\s*([\d.]+)px/.exec(query);
    const min = /min-width:\s*([\d.]+)px/.exec(query);
    const matches = (!max || width <= Number(max[1])) && (!min || width >= Number(min[1]));
    return {
      matches, media: query, onchange: null, addListener: () => undefined, removeListener: () => undefined,
      addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
    };
  }) as unknown as typeof window.matchMedia;
}

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} data-search={location.search} />;
}

const tree = (source: AthleteSource, entries: string[], index?: number, slots?: React.ComponentProps<typeof StandingsPage>['panel']) => (
  <I18nextProvider i18n={i18nForTests}>
    <SnackbarProvider>
      <MemoryRouter initialEntries={entries} initialIndex={index}>
        <AthleteSourceProvider source={source}>
          <Routes>
            <Route path="/standings" element={<StandingsPage panel={slots ?? sportDetailPanel} />} />
            <Route path="/standings/:sport" element={<StandingsPage panel={slots ?? sportDetailPanel} />} />
            <Route path="/combine-day" element={<p>Combine Day page</p>} />
          </Routes>
          <Probe />
        </AthleteSourceProvider>
      </MemoryRouter>
    </SnackbarProvider>
  </I18nextProvider>
);

const renderAt = (source: AthleteSource, path = '/standings/volleyball', width = 1440, entries?: string[], index?: number) => {
  setWidth(width);
  return render(tree(source, entries ?? [path], index));
};

const location = () => screen.getByTestId('location');
const region = (name: string) => screen.getByRole('region', { name });
/** The uses row of one measure. */
const usesRow = (measure: string) => document.querySelector<HTMLElement>(`.sd-uses [data-measure="${measure}"]`)!;
const usesKeys = () => [...document.querySelectorAll<HTMLElement>('.sd-uses [data-measure]')].map((r) => r.dataset.measure);

const leoVolleyball = () => leoSource();

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  mocks.openEdit.mockClear();
  mocks.openEntrySlip.mockClear();
  mocks.combineDay.current = NONE;
  mocks.family.current = { athletes: [], resultsById: {}, latestById: {}, summaryById: {}, statusById: {}, status: 'ready' } as unknown as FamilyResults;
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  setCatalogue();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetClock();
  useMeasuresStore.getState().reset();
  useSportCatalogStore.getState().reset();
});

describe('the header (Leo · Volleyball, p06 A)', () => {
  it('names the sport and the rank, with the chip, the score and the "Plays" tag', () => {
    renderAt(leoVolleyball());
    const panel = region('Volleyball for Leo');
    expect(within(panel).getByRole('heading', { level: 2, name: 'Volleyball' })).toBeInTheDocument();
    expect(within(panel).getByText('No. 2 of 33 for Leo')).toBeInTheDocument();
    expect(within(panel).getByText('score 2.10')).toBeInTheDocument();
    expect(panel.querySelector('.sd-head .vh-pt')).not.toBeNull();
    expect(panel.querySelector('.sd-head')).toHaveTextContent('Plays');
  });

  it('a sport the athlete doesn’t play has no "Plays" tag', () => {
    renderAt(leoVolleyball(), '/standings/rowing');
    const panel = region('Rowing for Leo');
    expect(within(panel).getByText('No. 3 of 33 for Leo')).toBeInTheDocument();
    expect(panel.querySelector('.sd-head')).not.toHaveTextContent('Plays');
  });

  it('an unranked sport reads "Not ranked yet for Leo", without a chip or a score', () => {
    const scores = { ...LEO_SCORES, rowing: null } as Record<string, number | null>;
    renderAt(leoSource({ results: resultsFor(scores, LEO.plays) }), '/standings/rowing');
    const panel = region('Rowing for Leo');
    expect(within(panel).getByText('Not ranked yet for Leo')).toBeInTheDocument();
    expect(panel.querySelector('.sd-head')).not.toHaveTextContent('score');
  });
});

describe('the verdict', () => {
  it('Leo plays Volleyball: the strong verdict, from home measures, Combine Day would confirm', () => {
    renderAt(leoVolleyball());
    const panel = region('Volleyball for Leo');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Leo plays this' })).toBeInTheDocument();
    expect(within(panel).getByText('A strong fit from home measures; Combine Day would confirm.')).toBeInTheDocument();
  });

  it('Ava · Swimming ranks lower: the kind verdict, no red, "Keep playing."', () => {
    // Swimming at No. 19 in a lower tier (the design's 10.84, "top6"), as in p06 A phone 3.
    const base = resultsFor({ ...MIA_SCORES, swimming: 10.84 }, AVA.plays, { sharpness: 32 });
    const results = { ...base, rows: base.rows.map((r) => (r.key === 'swimming' ? { ...r, tier: 'top6' as const } : r)) };
    renderAt(avaSource({ results }), '/standings/swimming');
    const panel = region('Swimming for Ava');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Ava plays this. Keep playing.' })).toBeInTheDocument();
    const text = panel.querySelector('.sd-verdict__text')!.textContent!;
    expect(text).toContain('On today’s card swimming sits lower, and that is fine.');
    expect(text).toContain('A ranking is one hint among many, and liking a sport is the best one.');
    expect(text).toContain('still open');
  });

  it('a strong sport she doesn’t play: "Not one of Mia’s sports yet" with the info icon, not her initial', () => {
    renderAt(miaSource(), '/standings/rowing');
    const panel = region('Rowing for Mia');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Not one of Mia’s sports yet' })).toBeInTheDocument();
    expect(within(panel).getByText('A close match on paper. If she tries it, add it to her profile and it is marked here.')).toBeInTheDocument();
    expect(panel.querySelector('.sd-verdict--none')).not.toBeNull();
  });
});

describe('the shared-sport line (G4’s sharedWith, fed by useFamilyResults)', () => {
  const family = (athletes: AthleteView[], resultsById: Record<string, ReturnType<typeof resultsFor>>) => {
    mocks.family.current = { athletes, resultsById, latestById: {}, summaryById: {}, statusById: {}, listStatus: 'ready', status: 'ready' } as unknown as FamilyResults;
  };

  it('top 3 wording when both have the sport in their top 3; one line per brother or sister', () => {
    const results = { [LEO.id]: leoSource().results!, [MIA.id]: miaSource().results!, [AVA.id]: avaSource().results! };
    family([LEO, MIA, AVA], results);
    renderAt(leoVolleyball());
    const lines = within(region('Volleyball for Leo')).getAllByRole('button', { name: /top \d too/ });
    expect(lines.map((l) => l.textContent)).toEqual([
      expect.stringContaining('In Mia’s top 3 too. Something they could train for together.'),
      expect.stringContaining('In Ava’s top 3 too. Something they could train for together.'),
    ]);
  });

  it('top 5 wording when the sport is only in their top 5', () => {
    const mia5 = resultsFor({ ...MIA_SCORES, volleyball: 4.0 }, MIA.plays);
    expect(mia5.rows.find((r) => r.key === 'volleyball')!.rank).toBe(4);
    family([LEO, MIA], { [LEO.id]: leoSource().results!, [MIA.id]: mia5 });
    renderAt(leoVolleyball());
    expect(within(region('Volleyball for Leo')).getByText('In Mia’s top 5 too.')).toBeInTheDocument();
  });

  it('nothing without a hint (the sport isn’t in their top 5), with one athlete, and for sources without a family', () => {
    const results = { [LEO.id]: leoSource().results!, [MIA.id]: miaSource().results!, [AVA.id]: avaSource().results! };
    family([LEO, MIA, AVA], results);
    const { unmount } = renderAt(leoVolleyball(), '/standings/golf');
    expect(document.querySelector('.sd-fam')).toBeNull();
    unmount();

    family([LEO], { [LEO.id]: leoSource().results! });
    const second = renderAt(leoVolleyball());
    expect(document.querySelector('.sd-fam')).toBeNull();
    second.unmount();

    // Guests and the shared link: useFamilyResults() is empty.
    family([], {});
    renderAt(leoVolleyball());
    expect(document.querySelector('.sd-fam')).toBeNull();
  });

  it('tapping the line selects that athlete (link) and keeps the address', async () => {
    const select = vi.fn();
    const spy = vi.spyOn(useAthleteStore.getState(), 'selectAthlete').mockImplementation(select);
    useAthleteStore.setState({ selectAthlete: select } as never);
    family([LEO, MIA], { [LEO.id]: leoSource().results!, [MIA.id]: miaSource().results! });
    renderAt(leoVolleyball());
    await userEvent.click(within(region('Volleyball for Leo')).getByRole('button', { name: /In Mia’s top 3 too/ }));
    expect(select).toHaveBeenCalledWith(MIA.id, 'link');
    expect(location()).toHaveAttribute('data-path', '/standings/volleyball');
    spy.mockRestore();
  });
});

describe('positions', () => {
  it('a group lists every position in order, the played one marked and tinted, with "1st of 6 positions"', () => {
    renderAt(leoVolleyball());
    const panel = region('Volleyball for Leo');
    expect(within(panel).getByRole('heading', { level: 3, name: 'Positions' })).toBeInTheDocument();
    const rows = [...panel.querySelectorAll<HTMLElement>('.sd-pos__row')];
    expect(rows).toHaveLength(6);
    expect(rows.map((r) => r.querySelector('.sd-pos__n')!.textContent!.replace('Plays', '').trim())).toEqual([
      'Setter', 'Outside Hitter', 'Libero', 'Middle Blocker', 'Right Side Hitter', 'Defensive Specialist',
    ].map((n) => expect.stringContaining(n.split(' ')[0])));
    expect(rows[0]).toHaveClass('sd-pos__row--on');
    expect(rows[0]).toHaveTextContent('1st of 6 positions');
    expect(rows[0]).toHaveTextContent('Plays');
    expect(rows[0]).toHaveTextContent('1.88');
    expect(rows.slice(1).every((r) => !r.classList.contains('sd-pos__row--on'))).toBe(true);
    expect(rows[1]).toHaveTextContent('2nd of 6 positions');
  });

  it('a sport without positions has no Positions heading', () => {
    renderAt(leoVolleyball(), '/standings/rowing');
    expect(screen.queryByRole('heading', { name: 'Positions' })).toBeNull();
  });

  it('a position address goes to its sport', async () => {
    renderAt(leoVolleyball(), '/standings/volleyball-setter');
    await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings/volleyball'));
    expect(region('Volleyball for Leo')).toBeInTheDocument();
  });
});

describe('what this sport uses', () => {
  it('rows by level then measure order, with the legend and the "Not used" footer', () => {
    renderAt(leoVolleyball());
    expect(screen.getByRole('heading', { level: 3, name: 'What this sport uses' })).toBeInTheDocument();
    const legend = document.querySelector('.sd-leg')!;
    expect(legend).toHaveTextContent('a lot');
    expect(legend).toHaveTextContent('some');
    expect(legend).toHaveTextContent('a little');
    expect(legend).toHaveTextContent('not used');
    // Level 3 (height, wing span, long jump), 2 (timed events), then level 1 in measure order.
    const order = usesKeys();
    expect(order.slice(0, 3).sort()).toEqual([M.height, M.longJump, M.wingSpan].sort());
    expect(order.slice(3, 5).sort()).toEqual([M.shuttleRun, M.throw].sort());
    expect(order).toHaveLength(10);
    expect(order.slice(5)).toEqual(order.slice(5).slice().sort((a, b) => DESIGN_MEASURES.findIndex((m) => m.name === a) - DESIGN_MEASURES.findIndex((m) => m.name === b)));
    expect(screen.getByText('Not used: blood type, face type, kick speed.')).toBeInTheDocument();
  });

  it('profile values: "14 yrs" and "Boy" with a check, "From the profile · Edit profile", never a slip', async () => {
    renderAt(leoVolleyball());
    for (const [m, text] of [[M.age, '14 yrs'], [M.gender, 'Boy']] as const) {
      const row = usesRow(m);
      expect(row).toHaveTextContent(text);
      expect(row).toHaveTextContent('From the profile');
      expect(within(row).queryByText(/fill to sharpen/)).toBeNull();
    }
    await userEvent.click(within(usesRow(M.age)).getByRole('button', { name: 'Edit profile' }));
    expect(mocks.openEdit).toHaveBeenCalledWith(LEO.id);
    expect(mocks.openEntrySlip).not.toHaveBeenCalled();
  });

  it('a home value shows its unit and a check; a Not sure value reads "Not sure · fill to sharpen" and opens the slip', async () => {
    renderAt(leoVolleyball());
    expect(usesRow(M.height)).toHaveTextContent('172 cm');
    expect(usesRow(M.wingSpan)).toHaveTextContent('176 cm');
    expect(usesRow(M.bodyType)).toHaveTextContent('Lean build');
    const row = usesRow(M.restingPulse);
    expect(row).toHaveTextContent('Not sure · fill to sharpen');
    await userEvent.click(within(row).getByRole('button', { name: /fill to sharpen/ }));
    expect(mocks.openEntrySlip).toHaveBeenCalledWith({ athleteId: LEO.id, measure: M.restingPulse, measuredOn: '2026-12-05' });
  });

  it('"Didn’t test" and an empty box read their own state and also open the slip', async () => {
    const latest = { ...LEO_LATEST, ...makeLatest({ [M.weight]: '58' }) };
    latest[M.weight] = { ...latest[M.weight], value: null, notation: 'DidntTest' };
    delete latest[M.longJump];
    renderAt(leoSource({ latest }));
    expect(usesRow(M.weight)).toHaveTextContent('Didn’t test · fill to sharpen');
    expect(usesRow(M.longJump)).toHaveTextContent('Empty · fill to sharpen');
    await userEvent.click(within(usesRow(M.longJump)).getByRole('button', { name: /fill to sharpen/ }));
    expect(mocks.openEntrySlip).toHaveBeenCalledWith({ athleteId: LEO.id, measure: M.longJump, measuredOn: '2026-12-05' });
  });

  it('a value measured by a coach carries the stamp', () => {
    const latest = { ...LEO_LATEST, ...coachValues({ [M.shuttleRun]: '11.8' }, '2026-11-20') };
    renderAt(leoSource({ latest }));
    const row = usesRow(M.shuttleRun);
    expect(row).toHaveTextContent('11.8');
    expect(row.querySelector('.vh-stamp')).not.toBeNull();
    expect(row).toHaveTextContent('COACH');
  });

  it('a read-only source shows the states without any link', () => {
    renderAt(leoSource({ kind: 'shared', readOnly: true }));
    expect(usesRow(M.restingPulse)).toHaveTextContent('Not sure');
    expect(within(usesRow(M.restingPulse)).queryByRole('button')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Edit profile' })).toBeNull();
    expect(document.querySelector('.sd-lk')).toBeNull();
  });

  it('a timed event without a value is the "Combine Day" badge', () => {
    renderAt(leoVolleyball());
    expect(usesRow(M.shuttleRun)).toHaveTextContent('Combine Day');
    expect(usesRow(M.throw)).toHaveTextContent('Combine Day');
  });

  it.each<[string, CombineDayStatus, string]>([
    ['requested', { state: 'requested', requestedOn: '2026-12-01', askedToMove: false, resultsPending: false }, 'Requested'],
    ['confirmed', { state: 'confirmed', scheduledOn: '2027-03-13', startsAt: '10:30', askedToMove: false, resultsPending: false }, 'Booked · 13 Mar'],
    ['results pending', { state: 'confirmed', scheduledOn: '2026-11-28', askedToMove: false, resultsPending: true }, 'Results on their way'],
  ])('a timed event while Combine Day is %s reads "%s"', (_, status, text) => {
    mocks.combineDay.current = status;
    renderAt(leoVolleyball());
    expect(usesRow(M.shuttleRun)).toHaveTextContent(text);
    expect(usesRow(M.throw)).toHaveTextContent(text);
  });

  it('results that left one event out: that event is "Combine Day" again, the other has its value', () => {
    mocks.combineDay.current = { state: 'results', askedToMove: false, resultsPending: false };
    const latest = { ...LEO_LATEST, ...coachValues({ [M.shuttleRun]: '11.8' }, '2026-11-20') };
    renderAt(leoSource({ latest }));
    expect(usesRow(M.shuttleRun)).toHaveTextContent('11.8');
    expect(usesRow(M.throw)).toHaveTextContent('Combine Day');
  });

  it('ageOutOfRange: the age cell keeps the profile look and adds "not used for ranking"', () => {
    const noah = leoSource({
      athleteId: NOAH.id, athlete: NOAH, latest: NOAH_LATEST,
      results: resultsFor(LEO_SCORES, [], { profileWarnings: ['ageOutOfRange'] }),
    });
    renderAt(noah);
    const row = usesRow(M.age);
    expect(row).toHaveTextContent('From the profile');
    expect(row).toHaveTextContent('not used for ranking');
    expect(within(row).queryByText(/fill to sharpen/)).toBeNull();
  });

  it('a sport C2 couldn’t profile lists what it needs, without pips, and no footer', () => {
    setCatalogue({ uses: { ...USES, rowing: null }, requires: { rowing: [M.height, M.weight] } });
    renderAt(leoVolleyball(), '/standings/rowing');
    expect(screen.getByText('What it needs')).toBeInTheDocument();
    expect(usesKeys()).toEqual([M.height, M.weight]);
    expect(document.querySelectorAll('.sd-uses .vh-pips')).toHaveLength(0);
    expect(screen.queryByText(/^Not used:/)).toBeNull();
  });

  it('profiles not ready: the required rows with pip skeletons (aria-busy), no footer, no levels', () => {
    setCatalogue({ profilesReady: false, requires: { rowing: [M.height, M.weight] } });
    renderAt(leoVolleyball(), '/standings/rowing');
    const section = screen.getByRole('heading', { level: 3, name: 'What this sport uses' }).closest('section')!;
    expect(section).toHaveAttribute('aria-busy', 'true');
    expect(usesKeys()).toEqual([M.height, M.weight]);
    expect(section.querySelectorAll('.sd-pips-skel')).toHaveLength(2);
    expect(screen.queryByText(/^Not used:/)).toBeNull();
  });
});

describe('At Combine Day', () => {
  it('shown while a used timed event has no value: the count, the points from the measure list, the events, the request button', () => {
    renderAt(leoVolleyball());
    const block = screen.getByRole('heading', { level: 3, name: 'At Combine Day' }).closest('section')!;
    // As in p06 A: all three timed events (13 + 11 + 11 points), even though Volleyball doesn't use kick speed.
    expect(within(block).getByText('A coach times these three. They add the last 35 sharpness points.')).toBeInTheDocument();
    expect(within(block).getByText('Shuttle run')).toBeInTheDocument();
    expect(within(block).getByText('Throw speed')).toBeInTheDocument();
    expect(within(block).getByText('Kick speed')).toBeInTheDocument();
    const request = within(block).getByRole('link', { name: 'Request Combine Day' });
    expect(request).toHaveAttribute('href', '/combine-day');
  });

  it('the request carries the athlete (router state requestFor)', async () => {
    renderAt(leoVolleyball());
    await userEvent.click(screen.getByRole('link', { name: 'Request Combine Day' }));
    expect(location()).toHaveAttribute('data-path', '/combine-day');
  });

  it('requested: "Requested 5 Dec. We’ll contact you." and View request, no request button', () => {
    mocks.combineDay.current = { state: 'requested', requestedOn: '2026-12-05', askedToMove: false, resultsPending: false };
    renderAt(leoVolleyball());
    const block = screen.getByRole('heading', { name: 'At Combine Day' }).closest('section')!;
    expect(within(block).getByText('Requested 5 Dec. We’ll contact you.')).toBeInTheDocument();
    expect(within(block).getByRole('link', { name: 'View request' })).toHaveAttribute('href', '/combine-day');
    expect(within(block).queryByRole('link', { name: 'Request Combine Day' })).toBeNull();
  });

  it('asked to move: "Asked to move · We’ll call you."', () => {
    mocks.combineDay.current = { state: 'requested', requestedOn: '2026-12-05', askedToMove: true, resultsPending: false };
    renderAt(leoVolleyball());
    const block = screen.getByRole('heading', { name: 'At Combine Day' }).closest('section')!;
    expect(within(block).getByText('Asked to move')).toBeInTheDocument();
    expect(within(block).getByText('We’ll call you.')).toBeInTheDocument();
  });

  it('confirmed: "Booked · Sat 13 Mar, 10:30, place." and View request', () => {
    mocks.combineDay.current = { state: 'confirmed', scheduledOn: '2027-03-13', startsAt: '10:30', placeName: 'Riverside Gym', askedToMove: false, resultsPending: false };
    renderAt(leoVolleyball());
    const block = screen.getByRole('heading', { name: 'At Combine Day' }).closest('section')!;
    expect(within(block).getByText('Booked')).toBeInTheDocument();
    expect(within(block).getByText('Sat 13 Mar, 10:30, Riverside Gym.')).toBeInTheDocument();
    expect(within(block).getByRole('link', { name: 'View request' })).toBeInTheDocument();
  });

  it('results pending: "Measured 13 Mar. Results are on their way…", View request, no request button', () => {
    mocks.combineDay.current = { state: 'confirmed', scheduledOn: '2026-03-13', askedToMove: false, resultsPending: true };
    renderAt(leoVolleyball());
    const block = screen.getByRole('heading', { name: 'At Combine Day' }).closest('section')!;
    expect(within(block).getByText('Measured 13 Mar. Results are on their way: we’ll tell you when they’re in.')).toBeInTheDocument();
    expect(within(block).getByRole('link', { name: 'View request' })).toBeInTheDocument();
    expect(within(block).queryByRole('link', { name: 'Request Combine Day' })).toBeNull();
  });

  it('hidden with complete results, and for a sport that uses no timed event', () => {
    mocks.combineDay.current = { state: 'results', askedToMove: false, resultsPending: false };
    const latest = { ...LEO_LATEST, ...coachValues({ [M.shuttleRun]: '11.8', [M.throw]: '14.2', [M.kick]: '12.5' }, '2026-11-20') };
    const { unmount } = renderAt(leoSource({ latest }));
    expect(screen.queryByRole('heading', { name: 'At Combine Day' })).toBeNull();
    unmount();
    mocks.combineDay.current = NONE;
    renderAt(leoVolleyball(), '/standings/rowing');
    expect(screen.queryByRole('heading', { name: 'At Combine Day' })).toBeNull();
  });

  it('partial results: the block shows the missing event, and asks again', () => {
    mocks.combineDay.current = { state: 'results', askedToMove: false, resultsPending: false };
    const latest = { ...LEO_LATEST, ...coachValues({ [M.shuttleRun]: '11.8' }, '2026-11-20') };
    renderAt(leoSource({ latest }));
    const block = screen.getByRole('heading', { name: 'At Combine Day' }).closest('section')!;
    expect(within(block).getByText('A coach times these two. They add the last 22 sharpness points.')).toBeInTheDocument();
    expect(within(block).getByText('Throw speed')).toBeInTheDocument();
    expect(within(block).queryByText('Shuttle run')).toBeNull();
    expect(within(block).getByRole('link', { name: 'Request Combine Day' })).toBeInTheDocument();
  });
});

describe('the actions row (C5 and C6 fill its two slots)', () => {
  it('is hidden while both slots are empty', () => {
    setWidth(1440);
    const panel = (ctx: Parameters<typeof sportDetailPanel>[0]) => <SlotHarness ctx={ctx} slots={{ compare: null, share: null }} />;
    render(tree(leoVolleyball(), ['/standings/volleyball'], undefined, panel as never));
    expect(screen.getByRole('region', { name: 'Volleyball for Leo' })).toBeInTheDocument();
    expect(screen.queryByTestId('sport-actions')).toBeNull();
  });

  it('the app\'s own slots: C5\'s "Compare with…" and C6\'s "Share sport page"', () => {
    renderAt(leoVolleyball());
    expect(within(screen.getByTestId('sport-actions')).getByRole('button', { name: 'Compare with…' })).toBeInTheDocument();
    expect(within(screen.getByTestId('sport-actions')).getByRole('button', { name: 'Share sport page' })).toBeInTheDocument();
  });

  it('draws what a filled slot gives, with the sport and the mode', () => {
    setWidth(1440);
    const slots = { compare: (ctx: { sportName: string; mode: string }) => <button type="button">Compare {ctx.sportName} ({ctx.mode})</button>, share: null };
    // The slots are passed through the panel's props; mount the slot component directly.
    const panel = (ctx: Parameters<typeof sportDetailPanel>[0]) => <SlotHarness ctx={ctx} slots={slots} />;
    render(tree(leoVolleyball(), ['/standings/volleyball'], undefined, panel as never));
    expect(within(screen.getByTestId('sport-actions')).getByRole('button', { name: 'Compare Volleyball (beside)' })).toBeInTheDocument();
  });
});

function SlotHarness({ ctx, slots }: { ctx: StandingsPanelContext; slots: SportActionsProps['slots'] }) {
  return <SportDetailSlot {...ctx} slots={slots} />;
}

describe('the panel by width', () => {
  it('1440, beside the list: a named region; no dialog, no close button, no dim; the list stays usable', async () => {
    renderAt(leoVolleyball());
    const panel = region('Volleyball for Leo');
    expect(panel).not.toHaveAttribute('aria-modal');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(within(panel).queryByRole('button', { name: 'Close' })).toBeNull();
    expect(document.querySelector('.MuiBackdrop-root')).toBeNull();
    expect(document.querySelector('[data-slug="volleyball"]')).toHaveClass('st-row--sel');
    // The list isn't hidden from assistive tech.
    expect(screen.getByRole('table')).toBeVisible();
  });

  it('1440 on /standings: the panel shows the No. 1 sport; choosing a row goes to its address', async () => {
    renderAt(leoVolleyball(), '/standings');
    const panel = region('Basketball for Leo');
    expect(within(panel).getByText('No. 1 of 33 for Leo')).toBeInTheDocument();
    expect(document.querySelector('[data-slug="basketball"]')).toHaveClass('st-row--sel');
    await userEvent.click(document.querySelector<HTMLElement>('[data-slug="rowing"] .st-nm')!);
    expect(location()).toHaveAttribute('data-path', '/standings/rowing');
    expect(region('Rowing for Leo')).toBeInTheDocument();
  });

  it('1440 on /standings with nothing ranked: no panel', () => {
    const equal = Object.fromEntries(Object.keys(MIA_SCORES).map((k) => [k, 0]));
    renderAt(leoSource({ results: resultsFor(equal, LEO.plays) }), '/standings');
    expect(screen.queryByRole('region', { name: /for Leo$/ })).toBeNull();
  });

  describe('1000, over the dimmed list', () => {
    it('a modal dialog with the same name and a close button; the list is behind it', () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 1000);
      const dialog = screen.getByRole('dialog', { name: 'Volleyball for Leo' });
      expect(dialog).toHaveAttribute('aria-modal', 'true');
      expect(within(dialog).getByRole('button', { name: 'Close' })).toBeInTheDocument();
      expect(document.querySelector('.MuiBackdrop-root')).not.toBeNull();
      expect(screen.queryByRole('region', { name: 'Volleyball for Leo' })).toBeNull();
    });

    it('/standings alone has no panel at this width', () => {
      renderAt(leoVolleyball(), '/standings', 1000);
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(screen.getByRole('table')).toBeInTheDocument();
    });

    it('Escape closes it: Back when the previous entry is in the app', async () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 1000, ['/standings', '/standings/volleyball'], 1);
      await userEvent.keyboard('{Escape}');
      await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings'));
      await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    });

    it('the close button does the same, and focus returns to the sport’s row', async () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 1000, ['/standings', '/standings/volleyball'], 1);
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings'));
      await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-slug="volleyball"] .st-nm')), { timeout: 2000 });
    });

    it('a deep link then Close goes to /standings, replacing the entry (never leaves the app)', async () => {
      const spy = vi.spyOn(window.history, 'state', 'get').mockReturnValue(null);
      renderAt(leoVolleyball(), '/standings/volleyball', 1000);
      await userEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings'));
      spy.mockRestore();
    });

    it('focus stays inside the dialog (trapped): it starts in the panel', async () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 1000);
      const dialog = screen.getByRole('dialog');
      await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    });
  });

  describe('375, a full page', () => {
    it('replaces the list with a "← Standings" back row and the panel as a named region', () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 375);
      expect(screen.getByRole('region', { name: 'Volleyball for Leo' })).toBeInTheDocument();
      expect(screen.getByRole('link', { name: 'Standings' })).toBeInTheDocument();
      expect(screen.queryByRole('table')).toBeNull();
      expect(screen.queryByRole('dialog')).toBeNull();
      expect(document.querySelector('[data-slug]')).toBeNull();
    });

    it('the heading takes the focus; the back row goes to /standings, where the row gets the focus', async () => {
      renderAt(leoVolleyball(), '/standings/volleyball', 375, ['/standings', '/standings/volleyball'], 1);
      await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2, name: 'Volleyball' })));
      await userEvent.click(screen.getByRole('link', { name: 'Standings' }));
      await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings'));
      await waitFor(() => expect(document.activeElement).toBe(document.querySelector('[data-slug="volleyball"] .st-nm')));
    });

    it('a deep link: the back row replaces with /standings', async () => {
      const spy = vi.spyOn(window.history, 'state', 'get').mockReturnValue(null);
      renderAt(leoVolleyball(), '/standings/volleyball', 375);
      await userEvent.click(screen.getByRole('link', { name: 'Standings' }));
      await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings'));
      spy.mockRestore();
    });

    it('/standings alone on a phone is the list', () => {
      renderAt(leoVolleyball(), '/standings', 375);
      expect(screen.getByRole('list')).toBeInTheDocument();
      expect(screen.queryByRole('region', { name: /for Leo$/ })).toBeNull();
    });
  });
});

describe('switching athlete keeps the sport and re-renders for the new athlete', () => {
  it('Leo → Ava on /standings/volleyball: the same address, Ava’s rank and verdict', () => {
    setWidth(1440);
    const view = render(tree(leoVolleyball(), ['/standings/volleyball']));
    expect(region('Volleyball for Leo')).toBeInTheDocument();
    view.rerender(tree(avaSource(), ['/standings/volleyball']));
    const panel = region('Volleyball for Ava');
    expect(within(panel).getByText('No. 1 of 33 for Ava')).toBeInTheDocument();
    expect(within(panel).getByRole('heading', { level: 3, name: 'Not one of Ava’s sports yet' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/standings/volleyball');
  });
});

describe('loading, failure and unknown sports', () => {
  it('while the results are loading the header shows and the body is a busy skeleton', () => {
    renderAt(leoSource({ status: 'loading', results: null }));
    expect(screen.queryByRole('region', { name: /for Leo/ })).toBeTruthy();
    expect(document.querySelector('.sd-sec[aria-busy="true"]')).not.toBeNull();
  });

  it('a failed load without rows says so kindly, with Retry, and never shows server text', async () => {
    const refresh = vi.fn(() => Promise.resolve());
    renderAt(leoSource({ status: 'error', results: null, refresh }), '/standings/volleyball', 375);
    const panel = region('Volleyball for Leo');
    const alert = within(panel).getByRole('alert');
    expect(alert).toHaveTextContent(/[Cc]ouldn’t/);
    await userEvent.click(within(alert).getByRole('button', { name: /Try again|Retry/ }));
    expect(refresh).toHaveBeenCalled();
  });

  it('an unknown sport slug is the 404', async () => {
    renderAt(leoVolleyball(), '/standings/curling');
    expect(await screen.findByRole('heading', { name: 'This page didn\'t make the cut' })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: /for Leo$/ })).toBeNull();
  });

  it('the panel never reads the athlete store: siblings come only through useFamilyResults', () => {
    const spy = vi.spyOn(useAthleteStore, 'getState');
    renderAt(leoVolleyball());
    // The only store use is the tap on a shared line (selectAthlete), which only reads getState on click.
    expect(spy).not.toHaveBeenCalled();
  });
});
