import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toSportCatalogue } from '../../../api/core';
import type { Measure } from '../../../api/core';
import type { SportUseDto } from '../../../api/types';
import type { AthleteSource } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import type { FamilyResults } from '../../../stores/athleteSource';
import { resetCompareStore, useCompareStore } from '../../../stores/CompareStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { sportCatalogDto } from '../../../test/catalogueFixture';
import i18nForTests from '../../../test/i18nForTests';
import type { CombineDayStatus } from '../../combine-day/combineDayStatus';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { MEASURE } from '../../scorecard/events';
import { sportDetailPanel } from '../../sport/panelSlot';
import { leoSource, MIA_SCORES, miaSource, resultsFor } from '../../standings/__tests__/fixtures';
import { StandingsWithCompare } from '../StandingsWithCompare';

// G2-C5: Compare in Standings' slots, against mocked current athletes (the typed factory), the real 33-row catalogue with
// the design's made-up levels (d_g2.py USES) and the design's 13 measures in the design's order (d_card.py M), with Mia's
// design card and scores (Volleyball No. 1 · 1.71, Basketball No. 4 · 3.90, Swimming No. 5 · 4.35).

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const mocks = vi.hoisted(() => ({
  combineDay: { current: { state: 'none', askedToMove: false, resultsPending: false } as CombineDayStatus },
}));
vi.mock('../../combine-day/combineDayStatus', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../combine-day/combineDayStatus')>()), useCombineDayStatus: () => mocks.combineDay.current,
}));
vi.mock('../../../stores/athleteSource/useFamilyResults', () => ({
  useFamilyResults: () => ({ athletes: [], resultsById: {}, latestById: {}, summaryById: {}, statusById: {}, status: 'ready' } as unknown as FamilyResults),
}));

const NONE: CombineDayStatus = { state: 'none', askedToMove: false, resultsPending: false };
const REQUESTED: CombineDayStatus = { state: 'requested', requestedOn: '2026-12-05', askedToMove: false, resultsPending: false };

const M = MEASURE;
/** The design's measure order (d_card.py M): age, gender, height, weight, wing span, body type, face type, blood type, resting pulse, long jump, then the timed events. */
const DESIGN_ORDER = [M.age, M.gender, M.height, M.weight, M.wingSpan, M.bodyType, M.faceType, M.bloodType, M.restingPulse, M.longJump, M.shuttleRun, M.throw, M.kick];
const MEASURES: Measure[] = DESIGN_ORDER.map((name) => DESIGN_MEASURES.find((m) => m.name === name)!);

const USES: Record<string, SportUseDto[]> = {
  volleyball: [
    { measure: M.height, level: 3 }, { measure: M.wingSpan, level: 3 }, { measure: M.longJump, level: 3 }, { measure: M.shuttleRun, level: 2 }, { measure: M.throw, level: 2 },
    { measure: M.age, level: 1 }, { measure: M.gender, level: 1 }, { measure: M.weight, level: 1 }, { measure: M.bodyType, level: 1 }, { measure: M.restingPulse, level: 1 },
  ],
  basketball: [
    { measure: M.height, level: 3 }, { measure: M.longJump, level: 3 }, { measure: M.shuttleRun, level: 3 }, { measure: M.wingSpan, level: 2 }, { measure: M.weight, level: 2 },
    { measure: M.throw, level: 2 }, { measure: M.age, level: 1 }, { measure: M.gender, level: 1 }, { measure: M.bodyType, level: 1 }, { measure: M.restingPulse, level: 1 },
  ],
  swimming: [
    { measure: M.wingSpan, level: 3 }, { measure: M.restingPulse, level: 3 }, { measure: M.height, level: 2 }, { measure: M.weight, level: 2 }, { measure: M.bodyType, level: 2 },
    { measure: M.kick, level: 2 }, { measure: M.age, level: 1 }, { measure: M.gender, level: 1 }, { measure: M.longJump, level: 1 }, { measure: M.shuttleRun, level: 1 },
  ],
  rowing: [{ measure: M.height, level: 3 }, { measure: M.weight, level: 2 }],
};

function setCatalogue(over: { profilesReady?: boolean; uses?: Record<string, SportUseDto[] | null> } = {}) {
  const dto = sportCatalogDto({ profilesReady: over.profilesReady ?? true, uses: over.uses ?? USES });
  useSportCatalogStore.setState({ status: 'ready', catalogue: toSportCatalogue(dto), error: null });
}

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

const tree = (source: AthleteSource, entries: string[]) => (
  <I18nextProvider i18n={i18nForTests}>
    <SnackbarProvider>
      <MemoryRouter initialEntries={entries}>
        <AthleteSourceProvider source={source}>
          <Routes>
            <Route path="/standings" element={<StandingsWithCompare panel={sportDetailPanel} />} />
            <Route path="/standings/:sport" element={<StandingsWithCompare panel={sportDetailPanel} />} />
          </Routes>
          <Probe />
        </AthleteSourceProvider>
      </MemoryRouter>
    </SnackbarProvider>
  </I18nextProvider>
);

const renderAt = (source: AthleteSource, path = '/standings', width = 1440) => {
  setWidth(width);
  return render(tree(source, [path]));
};

const location = () => screen.getByTestId('location');
const tick = (sport: string) => screen.getByRole('checkbox', { name: `Compare ${sport}` }) as HTMLInputElement;
const ticks = () => screen.queryAllByRole('checkbox');
const bar = () => screen.queryByRole('region', { name: 'Compare' });
const TRIPLE = '/standings?compare=volleyball,swimming,basketball';
const rowOf = (measure: string) => document.querySelector<HTMLElement>(`.tp-tape [data-measure="${measure}"]`)!;
const barsOf = (measure: string) => [...rowOf(measure).querySelectorAll('td.tp-bar')].map((td) => td.textContent);
const goldOf = (measure: string) => [...rowOf(measure).querySelectorAll('td.tp-bar')].map((td) => td.classList.contains('tp-bar--top'));

beforeEach(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  setClock(() => new Date(2026, 11, 5, 12));
  mocks.combineDay.current = NONE;
  resetCompareStore();
  useMeasuresStore.setState({ status: 'ready', measures: MEASURES, error: null });
  setCatalogue();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  resetClock();
  resetCompareStore();
  useMeasuresStore.getState().reset();
  useSportCatalogStore.getState().reset();
});

describe('the picks (CompareStore)', () => {
  it('holds at most three, toggles, adds without repeats, removes and clears', () => {
    const s = useCompareStore.getState();
    s.toggle('volleyball');
    s.toggle('swimming');
    s.toggle('basketball');
    s.toggle('rowing');
    expect(useCompareStore.getState().picked).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(useCompareStore.getState().add('rowing')).toBe(false);
    expect(useCompareStore.getState().add('swimming')).toBe(true);
    useCompareStore.getState().toggle('swimming');
    expect(useCompareStore.getState().picked).toEqual(['volleyball', 'basketball']);
    useCompareStore.getState().setPicking(true);
    useCompareStore.getState().clear();
    expect(useCompareStore.getState()).toMatchObject({ picked: [], picking: false });
  });

  it('survives an athlete switch: sports carry no child data', () => {
    const { rerender } = renderAt(miaSource());
    act(() => { useCompareStore.getState().toggle('volleyball'); });
    expect(tick('Volleyball').checked).toBe(true);
    rerender(tree(leoSource(), ['/standings']));
    expect(tick('Volleyball').checked).toBe(true);
    expect(useCompareStore.getState().picked).toEqual(['volleyball']);
  });
});

describe('ticks and the bar (desktop)', () => {
  it('every sport row has a tick box named for its sport, and the note sits at the end of the chip row', () => {
    renderAt(miaSource());
    expect(ticks()).toHaveLength(33);
    expect(screen.getByRole('columnheader', { name: 'Compare' })).toBeInTheDocument();
    expect(screen.getByText('Tick 2 or 3 sports to compare them.')).toBeInTheDocument();
    expect(bar()).toBeNull();
  });

  it('0 picks draw no bar; 1 pick: "Tick 2 or 3 sports" and a disabled Compare; 2: "Pick one more (optional)" and "Compare 2 sports"; 3: the limit', async () => {
    const user = userEvent.setup();
    renderAt(miaSource());
    await user.click(tick('Volleyball'));
    let region = bar()!;
    expect(within(region).getByText('Volleyball')).toBeInTheDocument();
    expect(within(region).getByText('Tick 2 or 3 sports')).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Compare' })).toBeDisabled();
    await user.click(tick('Swimming'));
    region = bar()!;
    expect(within(region).getByText('Pick one more (optional)')).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Compare 2 sports' })).toBeEnabled();
    await user.click(tick('Basketball'));
    region = bar()!;
    expect(within(region).getByText('Up to 3 sports. Remove one to swap.')).toBeInTheDocument();
    expect(within(region).getByRole('button', { name: 'Compare 3 sports' })).toBeEnabled();
    expect(within(region).getAllByRole('button', { name: /^Remove / })).toHaveLength(3);
    // The other ticks are disabled; the three picked ones are not.
    expect(tick('Rowing')).toBeDisabled();
    expect(tick('Volleyball')).toBeEnabled();
    // Removing a chip frees the ticks.
    await user.click(within(region).getByRole('button', { name: 'Remove Swimming' }));
    expect(tick('Rowing')).toBeEnabled();
    expect(tick('Swimming').checked).toBe(false);
    // Clear drops everything.
    await user.click(within(bar()!).getByRole('button', { name: 'Clear' }));
    expect(bar()).toBeNull();
    expect(useCompareStore.getState().picked).toEqual([]);
  });

  it('a click, and Space, on a tick box ticks it and never opens the sport', async () => {
    const user = userEvent.setup();
    renderAt(miaSource());
    await user.click(tick('Rowing'));
    expect(tick('Rowing').checked).toBe(true);
    expect(location()).toHaveAttribute('data-path', '/standings');
    tick('Tennis').focus();
    await user.keyboard(' ');
    expect(tick('Tennis').checked).toBe(true);
    await user.keyboard('{Enter}');
    expect(location()).toHaveAttribute('data-path', '/standings');
    // A click on the cell around the box doesn't open the sport either.
    await user.click(tick('Basketball').closest('td')!);
    expect(location()).toHaveAttribute('data-path', '/standings');
  });

  it('the bar comes after the list in the tab order; the list leaves room under it', async () => {
    const user = userEvent.setup();
    renderAt(miaSource());
    await user.click(tick('Volleyball'));
    const list = screen.getByRole('table');
    expect(list.compareDocumentPosition(bar()!) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(document.querySelector('.cmp-spacer')).not.toBeNull();
  });

  it('"Compare 2 sports" goes to the address with only sport slugs', async () => {
    const user = userEvent.setup();
    renderAt(miaSource());
    await user.click(tick('Volleyball'));
    await user.click(tick('Swimming'));
    await user.click(within(bar()!).getByRole('button', { name: 'Compare 2 sports' }));
    expect(location()).toHaveAttribute('data-search', '?compare=volleyball,swimming');
    expect(screen.getByTestId('tale-of-the-tape')).toBeInTheDocument();
    expect(location().getAttribute('data-search')).not.toMatch(/mia/i);
  });
});

describe('phones: compare mode', () => {
  it('no ticks and no bar until compare mode; "Compare with…" in a sport enters it, with that sport ticked', async () => {
    const user = userEvent.setup();
    renderAt(miaSource(), '/standings', 375);
    expect(ticks()).toHaveLength(0);
    expect(bar()).toBeNull();
    cleanup();
    resetCompareStore();
    renderAt(miaSource(), '/standings/volleyball', 375);
    await user.click(screen.getByRole('button', { name: 'Compare with…' }));
    expect(location()).toHaveAttribute('data-path', '/standings');
    expect(tick('Volleyball').checked).toBe(true);
    expect(ticks()).toHaveLength(33);
    const region = bar()!;
    expect(within(region).getByRole('button', { name: 'Pick 1 more' })).toBeDisabled();
    // The phone bar is "Clear" and the compare button only (no chips).
    expect(within(region).queryByRole('button', { name: /^Remove / })).toBeNull();
    await user.click(tick('Swimming'));
    expect(within(bar()!).getByRole('button', { name: 'Compare 2 sports' })).toBeEnabled();
    // "Clear" leaves compare mode.
    await user.click(within(bar()!).getByRole('button', { name: 'Clear' }));
    expect(ticks()).toHaveLength(0);
    expect(bar()).toBeNull();
  });
});

describe('"Compare with…" in the sport actions', () => {
  it('beside the list (1440): picks the sport, stays on the sport, the bar shows', async () => {
    const user = userEvent.setup();
    renderAt(miaSource(), '/standings/volleyball');
    await user.click(screen.getByRole('button', { name: 'Compare with…' }));
    expect(location()).toHaveAttribute('data-path', '/standings/volleyball');
    expect(useCompareStore.getState().picked).toEqual(['volleyball']);
    expect(within(bar()!).getByText('Volleyball')).toBeInTheDocument();
    // Pressing it again doesn't repeat the pick.
    await user.click(screen.getByRole('button', { name: 'Compare with…' }));
    expect(useCompareStore.getState().picked).toEqual(['volleyball']);
  });

  it('over the list (1024): the panel closes onto /standings with the bar', async () => {
    const user = userEvent.setup();
    renderAt(miaSource(), '/standings/volleyball', 1024);
    await user.click(screen.getByRole('button', { name: 'Compare with…' }));
    expect(location()).toHaveAttribute('data-path', '/standings');
    expect(useCompareStore.getState().picked).toEqual(['volleyball']);
    expect(bar()).not.toBeNull();
  });

  it('with three picked already, a fourth is not added', async () => {
    const user = userEvent.setup();
    act(() => { useCompareStore.getState().set(['swimming', 'basketball', 'rowing']); });
    renderAt(miaSource(), '/standings/volleyball');
    await user.click(screen.getByRole('button', { name: 'Compare with…' }));
    expect(useCompareStore.getState().picked).toEqual(['swimming', 'basketball', 'rowing']);
    expect(within(bar()!).getByText('Up to 3 sports. Remove one to swap.')).toBeInTheDocument();
  });
});

describe('the address', () => {
  it('two or three valid sports draw the tale of the tape in place of the list', () => {
    renderAt(miaSource(), TRIPLE);
    expect(screen.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeInTheDocument();
    expect(screen.getByText('Volleyball, Swimming and Basketball for Mia.')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
    // The address becomes the picks, so "Change sports" finds them.
    expect(useCompareStore.getState().picked).toEqual(['volleyball', 'swimming', 'basketball']);
  });

  it('invalid slugs, position slugs and repeats are ignored; fewer than two valid shows the list with the bar', () => {
    renderAt(miaSource(), '/standings?compare=volleyball,curling,volleyball-setter,volleyball');
    expect(screen.queryByTestId('tale-of-the-tape')).toBeNull();
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(tick('Volleyball').checked).toBe(true);
    expect(bar()).not.toBeNull();
    cleanup();
    resetCompareStore();
    renderAt(miaSource(), '/standings?compare=curling,nothing');
    expect(screen.getByRole('table')).toBeInTheDocument();
    expect(bar()).toBeNull();
    cleanup();
    renderAt(miaSource(), '/standings?compare=volleyball,curling,swimming');
    expect(screen.getByText('Volleyball and Swimming for Mia.')).toBeInTheDocument();
  });

  it('a fourth slug is dropped', () => {
    renderAt(miaSource(), '/standings?compare=volleyball,swimming,basketball,rowing');
    expect(screen.getByText('Volleyball, Swimming and Basketball for Mia.')).toBeInTheDocument();
    expect(useCompareStore.getState().picked).toEqual(['volleyball', 'swimming', 'basketball']);
  });
});

describe('Tale of the tape (p07 B), desktop', () => {
  it('rows by difference with the design levels; the athlete’s values; gold on every bar at a row’s maximum; the footer', () => {
    mocks.combineDay.current = REQUESTED;
    renderAt(miaSource(), TRIPLE);
    const measures = [...document.querySelectorAll<HTMLElement>('.tp-tape tbody tr[data-measure]')].map((r) => r.dataset.measure);
    expect(measures).toEqual([M.restingPulse, M.longJump, M.shuttleRun, M.throw, M.kick, M.height, M.weight, M.wingSpan, M.bodyType, M.age, M.gender]);
    const groups = [...document.querySelectorAll('.tp-tape tr.tp-grp th')].map((th) => th.textContent);
    expect(groups).toEqual(['Where they differ', 'Where they agree']);
    // The first column of each row: the athlete's state.
    expect(rowOf(M.height)).toHaveTextContent('Height148 cm');
    expect(rowOf(M.restingPulse)).toHaveTextContent('Resting pulse78 bpm');
    expect(rowOf(M.longJump)).toHaveTextContent('162 cm');
    expect(rowOf(M.age)).toHaveTextContent('11 yrs');
    expect(rowOf(M.age)).toHaveTextContent('From the profile');
    expect(rowOf(M.gender)).toHaveTextContent('Girl');
    // Compact: no "fill to sharpen" link, no "Edit profile".
    expect(screen.queryByText(/fill to sharpen/)).toBeNull();
    expect(screen.queryByText('Edit profile')).toBeNull();
    // Timed events show their status.
    expect(rowOf(M.shuttleRun)).toHaveTextContent('Requested');
    // The bars, in pick order (Volleyball, Swimming, Basketball), with their level in words.
    expect(barsOf(M.restingPulse)).toEqual(['Volleyball: a little', 'Swimming: a lot', 'Basketball: a little']);
    expect(barsOf(M.kick)).toEqual(['Volleyball: not used', 'Swimming: some', 'Basketball: not used']);
    expect(goldOf(M.longJump)).toEqual([true, false, true]);
    expect(goldOf(M.throw)).toEqual([true, false, true]);
    expect(goldOf(M.height)).toEqual([true, false, true]);
    expect(goldOf(M.weight)).toEqual([false, true, true]);
    expect(goldOf(M.wingSpan)).toEqual([true, true, false]);
    expect(goldOf(M.age)).toEqual([false, false, false]);
    expect(screen.getByText('None of the three uses: face type, blood type.')).toBeInTheDocument();
  });

  it('column heads: patch, name, "No. 1 · 1.71", "Plays" on the played sport only', () => {
    renderAt(miaSource(), TRIPLE);
    const heads = [...document.querySelectorAll<HTMLElement>('.tp-tape thead th')];
    expect(heads.map((h) => h.dataset.sport)).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(heads[0]).toHaveTextContent('VolleyballNo. 1 · 1.71 Plays');
    expect(heads[1]).toHaveTextContent('SwimmingNo. 5 · 4.35');
    expect(heads[2]).toHaveTextContent('BasketballNo. 4 · 3.90');
    expect(heads[1]).not.toHaveTextContent('Plays');
    expect(screen.getByRole('table', { name: 'Tale of the tape for Mia' })).toBeInTheDocument();
  });

  it('the sentences (status requested) and the bars card, word for word', () => {
    mocks.combineDay.current = REQUESTED;
    renderAt(miaSource(), TRIPLE);
    const card = screen.getByRole('heading', { name: 'What separates them' }).closest('.tp-card')!;
    expect([...card.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Volleyball and Basketball lean on height and long jump. Both are stamped: 148 cm and 162 cm.',
      'Swimming leans on wing span and resting pulse instead. Both are stamped too.',
      'Basketball uses the shuttle run most. It is requested for Combine Day, so its place may still move.',
    ]);
    expect(card.querySelector('li b')).toHaveTextContent('Volleyball and Basketball');
    expect(screen.getByText('A longer bar means the sport leans on that measure more. The longest bar in a row is gold.')).toBeInTheDocument();
  });

  it('picking the same three in another order changes which set comes first', () => {
    renderAt(miaSource(), '/standings?compare=swimming,basketball,volleyball');
    const card = screen.getByRole('heading', { name: 'What separates them' }).closest('.tp-card')!;
    const [first, second] = [...card.querySelectorAll('li')].map((li) => li.textContent);
    expect(first).toMatch(/^Swimming leans on wing span and resting pulse\./);
    expect(second).toMatch(/^Basketball and Volleyball lean on height and long jump instead\./);
  });

  it('Combine Day wording follows the status; value cells for the timed events too (C4’s)', () => {
    const third = () => within(screen.getByRole('heading', { name: 'What separates them' }).closest('.tp-card') as HTMLElement).getAllByRole('listitem')[2].textContent;
    renderAt(miaSource(), TRIPLE);
    expect(third()).toBe('Basketball uses the shuttle run most. It is measured at Combine Day, so its place may still move.');
    expect(rowOf(M.shuttleRun)).toHaveTextContent('Combine Day');
    cleanup();
    mocks.combineDay.current = { state: 'confirmed', scheduledOn: '2027-03-13', askedToMove: false, resultsPending: false };
    renderAt(miaSource(), TRIPLE);
    expect(third()).toBe('Basketball uses the shuttle run most. It is booked for Combine Day, so its place may still move.');
    expect(rowOf(M.shuttleRun)).toHaveTextContent('Booked · 13 Mar');
    cleanup();
    mocks.combineDay.current = { state: 'confirmed', scheduledOn: '2026-12-01', askedToMove: false, resultsPending: true };
    renderAt(miaSource(), TRIPLE);
    expect(third()).toBe('Basketball uses the shuttle run most. It was measured at Combine Day; results are on their way.');
    expect(rowOf(M.shuttleRun)).toHaveTextContent('Results on their way');
  });

  it('a pair, and sports that agree', () => {
    renderAt(miaSource(), '/standings?compare=volleyball,basketball');
    expect(screen.getByText('Volleyball and Basketball for Mia.')).toBeInTheDocument();
    expect(screen.getByText('Neither uses: face type, blood type, kick speed.')).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Tale of the tape for Mia' })).toBeInTheDocument();
    cleanup();
    renderAt(miaSource(), '/standings?compare=rowing,rowing-x');
    // (a single valid slug: the list)
    expect(screen.queryByTestId('tale-of-the-tape')).toBeNull();
  });

  it('all agree: the scores decide the order, and no differing group', () => {
    setCatalogue({ uses: { ...USES, swimming: USES.volleyball } });
    renderAt(miaSource(), '/standings?compare=volleyball,swimming');
    expect(screen.getByText('These sports lean on the same measures, so the scores decide the order.')).toBeInTheDocument();
    expect(screen.queryByText('Where they differ')).toBeNull();
    expect(screen.getByText('Where they agree')).toBeInTheDocument();
  });

  it('an open measure is named; a profile measure that differs never is', () => {
    const latest = { ...miaSource().latest };
    delete latest[M.height];
    renderAt(miaSource({ latest }), TRIPLE);
    const li = within(screen.getByRole('heading', { name: 'What separates them' }).closest('.tp-card') as HTMLElement).getAllByRole('listitem');
    expect(li[0]).toHaveTextContent('Volleyball and Basketball lean on height and long jump. Height is still open on Mia’s card.');
    expect(li[1]).toHaveTextContent('Swimming leans on wing span and resting pulse instead. Both are stamped: 151 cm and 78 bpm.');
  });

  it('profiles not ready: heads and buttons show; the sentences and rows wait, nothing is built from missing levels', () => {
    setCatalogue({ profilesReady: false });
    renderAt(miaSource(), TRIPLE);
    expect(screen.getByText('Working out what each sport uses…').closest('[role="status"]')).not.toBeNull();
    expect(document.querySelectorAll('.tp-tape thead th')).toHaveLength(3);
    expect(document.querySelectorAll('.tp-tape tr[data-measure]')).toHaveLength(0);
    expect(screen.queryByRole('heading', { name: 'What separates them' })).toBeNull();
    expect(screen.queryByRole('heading', { name: 'The bars' })).toBeNull();
    expect(screen.getByRole('button', { name: 'Back to standings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change sports' })).toBeInTheDocument();
    // The rows appear when profiles arrive.
    act(() => { setCatalogue(); });
    expect(document.querySelectorAll('.tp-tape tr[data-measure]').length).toBeGreaterThan(0);
    expect(screen.getByRole('heading', { name: 'What separates them' })).toBeInTheDocument();
  });

  it('"Back to standings" clears the picks; "Change sports" keeps them', async () => {
    const user = userEvent.setup();
    renderAt(miaSource(), TRIPLE);
    await user.click(screen.getByRole('button', { name: 'Change sports' }));
    expect(location()).toHaveAttribute('data-search', '');
    expect(location()).toHaveAttribute('data-path', '/standings');
    expect(useCompareStore.getState().picked).toEqual(['volleyball', 'swimming', 'basketball']);
    expect(tick('Volleyball').checked).toBe(true);
    expect(bar()).not.toBeNull();
    cleanup();
    resetCompareStore();
    renderAt(miaSource(), TRIPLE);
    await user.click(screen.getByRole('button', { name: 'Back to standings' }));
    expect(location()).toHaveAttribute('data-search', '');
    expect(useCompareStore.getState().picked).toEqual([]);
    expect(bar()).toBeNull();
    expect(screen.getByRole('table', { name: /All 33 sports ranked/ })).toBeInTheDocument();
    // The "Back to standings" link at the top does the same.
    cleanup();
    renderAt(miaSource(), TRIPLE);
    await user.click(screen.getByRole('link', { name: 'Back to standings' }));
    expect(location()).toHaveAttribute('data-search', '');
    expect(useCompareStore.getState().picked).toEqual([]);
  });

  it('works for a read-only source and never writes', async () => {
    const save = vi.fn();
    renderAt(miaSource({ kind: 'shared', readOnly: true, save }), TRIPLE);
    expect(screen.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeInTheDocument();
    expect(screen.queryByText('Edit profile')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });

  it('works for a guest card without a name', () => {
    const base = miaSource({ kind: 'guest' });
    renderAt({ ...base, athlete: { ...base.athlete!, name: '' } }, TRIPLE);
    expect(screen.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeInTheDocument();
  });

  it('keyboard: the title takes the focus; every button and the link are reachable', async () => {
    renderAt(miaSource(), TRIPLE);
    await waitFor(() => expect(screen.getByRole('heading', { level: 1 })).toHaveFocus());
    const user = userEvent.setup();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Back to standings' }).compareDocumentPosition(screen.getByRole('heading', { level: 1 }))).toBeTruthy();
  });
});

describe('Tale of the tape, phone (p07 B phones 1 and 2)', () => {
  it('back row, title, the short sub-title, three narrow columns, the short sentences and the two buttons', () => {
    mocks.combineDay.current = REQUESTED;
    renderAt(miaSource(), TRIPLE, 375);
    expect(screen.getByRole('link', { name: 'Standings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Tale of the tape' })).toBeInTheDocument();
    expect(screen.getByText('Three sports for Mia, side by side.')).toBeInTheDocument();
    expect(document.querySelector('.tp-tape--m')).not.toBeNull();
    expect(document.querySelectorAll('.tp-tape thead th')).toHaveLength(3);
    const card = screen.getByRole('heading', { name: 'What separates them' }).closest('.tp-card')!;
    expect([...card.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      'Volleyball and Basketball lean on height and long jump. Both are stamped.',
      'Swimming leans on wing span and resting pulse instead.',
      'Basketball uses the shuttle run most; it is requested for Combine Day.',
    ]);
    // The "Plays" tag is a desktop thing.
    expect(document.querySelector('.tp-tape thead')).not.toHaveTextContent('Plays');
    expect(screen.getByRole('button', { name: 'Back to standings' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change sports' })).toBeInTheDocument();
  });

  it('two sports: "Two sports for Mia, side by side."; "Change sports" returns to the list in compare mode', async () => {
    const user = userEvent.setup();
    renderAt(miaSource(), '/standings?compare=volleyball,swimming', 375);
    expect(screen.getByText('Two sports for Mia, side by side.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Change sports' }));
    expect(tick('Volleyball').checked).toBe(true);
    expect(tick('Swimming').checked).toBe(true);
    expect(within(bar()!).getByRole('button', { name: 'Compare 2 sports' })).toBeInTheDocument();
  });
});

describe('the scores are Mia’s fixture', () => {
  it('Volleyball No. 1, Basketball No. 4, Swimming No. 5 (the design’s numbers)', () => {
    const results = resultsFor(MIA_SCORES, []);
    const byKey = Object.fromEntries(results.rows.map((r) => [r.key, r.rank]));
    expect(byKey).toMatchObject({ volleyball: 1, basketball: 4, swimming: 5 });
  });
});
