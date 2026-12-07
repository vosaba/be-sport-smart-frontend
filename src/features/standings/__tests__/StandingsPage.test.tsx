import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { rankTierText } from '../../../components/vh/strings';
import type { AthleteSource } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { AthleteSourceProvider } from '../../../stores/athleteSource';
import { useConnectionStore } from '../../../stores/ConnectionStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { mockCommands } from '../../../test/apiMock';
import i18nForTests from '../../../test/i18nForTests';
import { makeLatest } from '../../../test/makeAthleteSource';
import {
  AVA, coachValues, DESIGN_MEASURES, MIA, MIA_LATEST, NOAH, NOAH_LATEST, TODAY,
} from '../../scorecard/__fixtures__/designStates';
import { MEASURE } from '../../scorecard/events';
import { StandingsPage } from '../StandingsPage';

import {
  allEqualScores, avaSource, catalogueDto, leoSource, MIA_SCORES, miaSource, resultsFor, setCatalogue,
} from './fixtures';

// G2-C3: the Standings page against a mocked current athlete (B3b's AthleteSource, built by the typed factory), the
// real 33-row catalogue with made-up profiles, the design's 13 measures and the design's made-up scores.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const editor = vi.hoisted(() => ({ openEdit: vi.fn(() => Promise.resolve(null)) }));
vi.mock('../../family/athletes/athleteEditorStore', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../family/athletes/athleteEditorStore')>()), openEdit: editor.openEdit,
}));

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

const page = (path = '/standings') => (source: AthleteSource) => (
  <I18nextProvider i18n={i18nForTests}>
    <SnackbarProvider>
      <MemoryRouter initialEntries={[path]}>
        <AthleteSourceProvider source={source}>
          <Routes>
            <Route path="/standings" element={<StandingsPage />} />
            <Route path="/standings/:sport" element={<StandingsPage />} />
            <Route path="/scorecard" element={<p>Scorecard page</p>} />
          </Routes>
          <Probe />
        </AthleteSourceProvider>
      </MemoryRouter>
    </SnackbarProvider>
  </I18nextProvider>
);

const renderPage = (source: AthleteSource = miaSource(), path = '/standings') => render(page(path)(source));

const table = () => screen.getByRole('table');
/** The sport rows (positions excluded), in order. */
const sportRows = () => [...document.querySelectorAll<HTMLElement>('[data-slug]')];
const positionRows = () => [...document.querySelectorAll<HTMLElement>('[data-position]')];
const rowOf = (slug: string) => document.querySelector<HTMLElement>(`[data-slug="${slug}"]`)!;
/** Cell texts, without the patches' monograms (drawn, hidden from screen readers). */
const cells = (row: HTMLElement) => [...row.querySelectorAll('td')].map((c) => {
  const copy = c.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('.vh-pt').forEach((p) => p.remove());
  return copy.textContent;
});
const location = () => screen.getByTestId('location');
const chip = (name: string) => screen.getByRole('button', { name });

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setWidth(1440);
  editor.openEdit.mockClear();
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  setCatalogue();
});
afterEach(() => {
  cleanup(); // before the resets, so no mounted page starts loading the measure list or the catalogue again
  vi.restoreAllMocks();
  resetClock();
  useMeasuresStore.getState().reset();
  useSportCatalogStore.getState().reset();
});

describe('the ranked list (desktop, Mia)', () => {
  it('the design scores cover all 48 entries', () => {
    expect(Object.keys(MIA_SCORES)).toHaveLength(48);
  });

  it('renders the catalogue total of rows: rank, patch, name, chip, score to two decimals, what counts most', () => {
    const source = miaSource();
    renderPage(source);
    expect(sportRows()).toHaveLength(33);
    const rows = source.results!.rows;
    expect(sportRows().map((r) => r.dataset.slug)).toEqual(rows.map((r) => r.slug));
    expect(cells(rowOf('volleyball'))).toEqual(['1', 'VolleyballPlaysVolleyball: 6 positions', 'Height · Wing span', 'The Best Choice', '1.71', '']);
    expect(cells(rowOf('rowing'))).toEqual(['2', 'Rowing', 'Height · Weight', rankTierText[rows[1].tier], '2.48', '']);
    expect(cells(rowOf('swimming'))[2]).toBe('Wing span · Resting pulse');
    // Decision 17: the server names measured boxes only; the page shows what it gets.
    expect(cells(rowOf('team-handball'))[2]).toBe('Wing span · Throw speed');
    expect(cells(rowOf('football'))).toEqual(['33', 'FootballFootball: 5 positions', 'Height · Wing span', rankTierText[rows[32].tier], '18.26', '']);
    // Each row's chip reads its tier's label; the patch is drawn (art or monogram).
    for (const r of rows) expect(within(rowOf(r.slug)).getByText(rankTierText[r.tier])).toBeInTheDocument();
    expect(rowOf('volleyball').querySelector('.vh-pt')).not.toBeNull();
    expect(rowOf('wrestling').querySelector('.vh-pt--mono')).toHaveTextContent('WR');
  });

  it('title, sub and caption use the name and the catalogue total; the ruler names its value', () => {
    useSportCatalogStore.setState({ catalogue: { ...useSportCatalogStore.getState().catalogue!, total: 34 } });
    renderPage(miaSource({ results: resultsFor(MIA_SCORES, MIA.plays, { total: 34 }) }));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Mia’s standings · 34 sports');
    expect(screen.getByText('Ranked from Mia’s card. A lower score is a closer match.')).toBeInTheDocument();
    expect(within(table()).getByText('All 34 sports ranked for Mia. A lower score is a closer match.').tagName).toBe('CAPTION');
    const ruler = screen.getByRole('img', { name: /^Ranking sharpness/ });
    expect(ruler).toHaveAccessibleName('Ranking sharpness 61 out of 100. Home boxes add up to 65, Combine Day adds the rest.');
    expect(ruler).toHaveTextContent('61/100');
    expect(ruler).toHaveTextContent('home boxes: up to 65');
    expect(ruler).toHaveTextContent('sharper after Combine Day');
  });

  it('columns: No. · Sport · What counts most · Recommendation · Score · Open (visually hidden)', () => {
    renderPage();
    expect(within(table()).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['No.', 'Sport', 'What counts most', 'Recommendation', 'Score', 'Open']);
  });

  it('the No. 1 row is drawn as No. 1; tied rows share a rank', () => {
    renderPage(miaSource({ results: resultsFor({ ...MIA_SCORES, rowing: 1.71 }, MIA.plays) }));
    expect(rowOf('volleyball')).toHaveClass('st-row--one');
    expect(rowOf('rowing')).toHaveClass('st-row--one');
    expect(cells(rowOf('rowing'))[0]).toBe('1');
    expect(cells(rowOf('tennis'))[0]).toBe('3');
  });
});

describe('groups and positions', () => {
  it('a group toggle shows its positions with "1st of 6 positions"', async () => {
    const user = userEvent.setup();
    renderPage();
    const toggle = within(rowOf('volleyball')).getByRole('button', { name: 'Volleyball: 6 positions' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    expect(positionRows()).toHaveLength(0);
    await user.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    expect(positionRows().map((r) => cells(r).slice(1, 5))).toEqual([
      ['Outside Hitter', '1st of 6 positions', 'The Best Choice', '1.64'],
      ['Setter', '2nd of 6 positions', expect.any(String), '1.79'],
      ['Right Side Hitter', '3rd of 6 positions', expect.any(String), '2.05'],
      ['Middle Blocker', '4th of 6 positions', expect.any(String), '2.31'],
      ['Libero', '5th of 6 positions', expect.any(String), '3.42'],
      ['Defensive Specialist', '6th of 6 positions', expect.any(String), '3.77'],
    ]);
    // The toggle doesn't open the sport.
    expect(location()).toHaveAttribute('data-path', '/standings');
  });

  it('equal positions read "1st", "1st", "3rd of 6 positions"', async () => {
    const user = userEvent.setup();
    renderPage(miaSource({ results: resultsFor({ ...MIA_SCORES, volleyball_setter: 1.64 }, MIA.plays) }));
    await user.click(screen.getByRole('button', { name: 'Volleyball: 6 positions' }));
    expect(positionRows().slice(0, 3).map((r) => cells(r)[2])).toEqual(['1st of 6 positions', '1st of 6 positions', '3rd of 6 positions']);
  });

  it('"Show positions" opens all four groups (6, 5, 4, 3); closing one turns the chip off', async () => {
    const user = userEvent.setup();
    renderPage();
    const show = chip('Show positions');
    expect(show).toHaveAttribute('aria-pressed', 'false');
    await user.click(show);
    expect(show).toHaveAttribute('aria-pressed', 'true');
    expect(positionRows()).toHaveLength(18);
    const count = (slug: string) => positionRows().filter((r) => r.previousElementSibling && groupOf(r) === slug).length;
    expect(['volleyball', 'football', 'softball', 'stunt-cheer'].map(count)).toEqual([6, 5, 4, 3]);
    expect(sportRows()).toHaveLength(33);
    await user.click(screen.getByRole('button', { name: 'Softball: 4 positions' }));
    expect(show).toHaveAttribute('aria-pressed', 'false');
    expect(positionRows()).toHaveLength(14);
    await user.click(show);
    await user.click(show);
    expect(positionRows()).toHaveLength(0);
  });
});

/** The sport row a position row follows. */
function groupOf(position: HTMLElement): string | undefined {
  let row: Element | null = position;
  while (row && !(row as HTMLElement).dataset.slug) row = row.previousElementSibling;
  return (row as HTMLElement | null)?.dataset.slug;
}

describe('"Highlight Mia’s sports" (README decision 2)', () => {
  it('marks the played rows, keeps every row and says which sports and ranks', async () => {
    const user = userEvent.setup();
    renderPage(miaSource({ athlete: { ...MIA, plays: [{ sport: 'volleyball', position: null }, { sport: 'swimming', position: null }] }, results: resultsFor(MIA_SCORES, [{ sport: 'volleyball', position: null }, { sport: 'swimming', position: null }]) }));
    const highlight = chip('Highlight Mia’s sports');
    expect(highlight).toHaveAttribute('aria-pressed', 'false');
    expect(within(rowOf('volleyball')).getByText('Plays')).toBeInTheDocument();
    expect(rowOf('volleyball')).not.toHaveClass('st-row--hl');
    await user.click(highlight);
    expect(highlight).toHaveAttribute('aria-pressed', 'true');
    expect(sportRows()).toHaveLength(33);
    expect(sportRows().filter((r) => r.classList.contains('st-row--hl')).map((r) => r.dataset.slug)).toEqual(['volleyball', 'swimming']);
    expect(screen.getByText('Mia’s sports are marked: Volleyball, No. 1 of 33; Swimming, No. 5 of 33. More sports are added in her profile.')).toBeInTheDocument();
    await user.click(highlight);
    expect(sportRows().filter((r) => r.classList.contains('st-row--hl'))).toHaveLength(0);
    expect(screen.queryByText(/sports are marked/)).toBeNull();
  });

  it('Leo: Volleyball and his Setter are marked, and the Volleyball group opens', async () => {
    const user = userEvent.setup();
    renderPage(leoSource());
    await user.click(chip('Highlight Leo’s sports'));
    expect(rowOf('volleyball')).toHaveClass('st-row--hl');
    expect(positionRows()).toHaveLength(6);
    const setter = positionRows().find((r) => r.dataset.position === 'volleyball_setter')!;
    expect(setter).toHaveClass('st-pos--hl');
    expect(within(setter).getByText('Plays')).toBeInTheDocument();
    expect(positionRows().filter((r) => r.classList.contains('st-pos--hl'))).toHaveLength(1);
    expect(screen.getByText('Leo’s sports are marked: Volleyball, No. 2 of 33 (Setter, 1st of 6 positions). More sports are added in his profile.')).toBeInTheDocument();
    // He can close the group while highlighting.
    await user.click(screen.getByRole('button', { name: 'Volleyball: 6 positions' }));
    expect(positionRows()).toHaveLength(0);
  });

  it('with no plays: the profile hint, whose link opens the editor (signed in)', async () => {
    const user = userEvent.setup();
    const noPlays = { ...AVA, plays: [] };
    renderPage(avaSource({ athlete: noPlays, results: resultsFor(MIA_SCORES, []) }));
    await user.click(chip('Highlight Ava’s sports'));
    expect(screen.getByText(/^Ava’s profile has no sports yet\./)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Add the ones she plays in her profile.' }));
    expect(editor.openEdit).toHaveBeenCalledWith(AVA.id);
    expect(sportRows()).toHaveLength(33);
  });

  it('other sources show the hint without the link', async () => {
    const user = userEvent.setup();
    renderPage(avaSource({ kind: 'guest', athlete: { ...AVA, plays: [] }, results: resultsFor(MIA_SCORES, []) }));
    await user.click(chip('Highlight Ava’s sports'));
    expect(screen.getByText('Ava’s profile has no sports yet. Add the ones she plays in her profile.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Add the ones/ })).toBeNull();
  });
});

describe('Unknown rows (no score)', () => {
  const unknownScores = () => {
    const scores: Record<string, number | null> = { ...MIA_SCORES };
    scores.golf = null;
    scores.archery = null;
    scores.bowling = null;
    return scores;
  };

  it('sit last with "—", "Unknown" and what is missing, home and Combine Day forms', () => {
    setCatalogue({ requires: { golf: ['height', 'weight', 'wing_span'], archery: ['throw'], bowling: [] } });
    const latest = { ...MIA_LATEST };
    delete latest[MEASURE.height];
    delete latest[MEASURE.weight];
    renderPage(miaSource({ latest, results: resultsFor(unknownScores(), MIA.plays) }));
    expect(sportRows().slice(-3).map((r) => r.dataset.slug)).toEqual(['archery', 'bowling', 'golf']);
    expect(cells(rowOf('golf'))).toEqual(['—', 'Golf', 'Needs height and weight', 'Unknown', '—', '']);
    expect(cells(rowOf('archery'))[2]).toBe('Needs throw speed (Combine Day)');
    expect(cells(rowOf('bowling'))[2]).toBe('—');
  });

  it('with ageOutOfRange, a sport requiring age reads "Age is past the formulas’ range"', () => {
    setCatalogue({ requires: { golf: ['age', 'height'] } });
    renderPage(miaSource({ results: resultsFor(unknownScores(), MIA.plays, { profileWarnings: ['ageOutOfRange'] }) }));
    expect(cells(rowOf('golf'))[2]).toBe('Age is past the formulas’ range');
  });
});

describe('the low-sharpness note', () => {
  it('Ava: "Built from 4 boxes. With five home boxes still open …"', () => {
    renderPage(avaSource());
    expect(screen.getByText('Built from 4 boxes. With five home boxes still open the order below the top few is loose; it settles as the card fills.')).toBeInTheDocument();
  });

  it('not shown when no home box is open (Mia: every box stamped or marked)', () => {
    renderPage();
    expect(screen.queryByText(/^Built from/)).toBeNull();
  });

  it('profile age and gender count as filled, never as open', () => {
    renderPage(miaSource({ athlete: NOAH, latest: NOAH_LATEST }));
    expect(screen.getByText('Built from 2 boxes. With eight home boxes still open the order below the top few is loose; it settles as the card fills.')).toBeInTheDocument();
  });

  it('one open box reads in the singular', () => {
    const latest = { ...MIA_LATEST };
    delete latest[MEASURE.weight];
    renderPage(miaSource({ latest }));
    expect(screen.getByText('Built from 7 boxes. With one home box still open the order below the top few is loose; it settles as the card fills.')).toBeInTheDocument();
  });
});

describe('Combine Day in the ruler', () => {
  it('"sharper after Combine Day" while a timed event has no value; gone when all have coach values', () => {
    const coach = coachValues({ [MEASURE.shuttleRun]: '10.2', [MEASURE.throw]: '14', [MEASURE.kick]: '16' }, TODAY);
    const { unmount } = renderPage(miaSource({ latest: { ...MIA_LATEST, [MEASURE.shuttleRun]: coach[MEASURE.shuttleRun] } }));
    expect(screen.getByRole('img', { name: /^Ranking sharpness/ })).toHaveTextContent('sharper after Combine Day');
    unmount();
    renderPage(miaSource({ latest: { ...MIA_LATEST, ...coach } }));
    const ruler = screen.getByRole('img', { name: /^Ranking sharpness/ });
    expect(ruler).not.toHaveTextContent('sharper after Combine Day');
    expect(ruler).toHaveAccessibleName('Ranking sharpness 61 out of 100. Home boxes add up to 65.');
  });

  it('phones: the slim ruler is named "Sharpness · sharper after Combine Day" while one is open', () => {
    setWidth(375);
    renderPage();
    expect(screen.getByRole('img', { name: /^Ranking sharpness/ })).toHaveTextContent('Sharpness · sharper after Combine Day');
  });
});

describe('profiles not ready (C2)', () => {
  it('"What counts most" reads "—" on ranked rows; ranks, chips, scores and Unknown rows draw as usual', () => {
    mockCommands({ 'core/getSportCatalog': () => catalogueDto({ profilesReady: false, requires: { golf: ['height'] } }) });
    setCatalogue({ profilesReady: false, requires: { golf: ['height'] } });
    const latest = { ...MIA_LATEST };
    delete latest[MEASURE.height];
    renderPage(miaSource({ latest, results: resultsFor({ ...MIA_SCORES, golf: null }, MIA.plays) }));
    expect(cells(rowOf('volleyball'))).toEqual(['1', 'VolleyballPlaysVolleyball: 6 positions', '—', 'The Best Choice', '1.71', '']);
    expect(cells(rowOf('golf'))[2]).toBe('Needs height');
    expect(sportRows()).toHaveLength(33);
  });
});

describe('the "Not Recommended" tooltip', () => {
  const lowest = () => {
    // A score far from the rest is its own (lowest) tier.
    const scores: Record<string, number> = { ...MIA_SCORES };
    const keys = Object.keys(scores);
    keys.forEach((k, i) => { scores[k] = i * 2; });
    return scores;
  };

  it('shows on keyboard focus and on hover, and describes the chip', async () => {
    const user = userEvent.setup();
    renderPage(miaSource({ results: resultsFor(lowest(), MIA.plays) }));
    const buttons = screen.getAllByRole('button', { name: 'Not Recommended' });
    expect(buttons.length).toBeGreaterThan(0);
    const tip = document.getElementById(buttons[0].getAttribute('aria-describedby')!)!;
    expect(tip).toHaveTextContent('Suits Mia less right now. Bodies change; check again next season.');
    expect(tip).toHaveAttribute('role', 'tooltip');
    expect(tip).not.toBeVisible();
    expect(buttons[0]).toHaveAccessibleDescription('Suits Mia less right now. Bodies change; check again next season.');
    act(() => buttons[0].focus());
    expect(tip).toBeVisible();
    await user.keyboard('{Escape}');
    expect(tip).not.toBeVisible();
    act(() => buttons[0].blur());
    await user.hover(buttons[0]);
    expect(tip).toBeVisible();
    await user.unhover(buttons[0]);
    expect(tip).not.toBeVisible();
    // A tap on it never opens the sport.
    await user.click(buttons[0]);
    expect(location()).toHaveAttribute('data-path', '/standings');
  });

  it('other chips are not buttons', () => {
    renderPage();
    expect(screen.queryByRole('button', { name: 'The Best Choice' })).toBeNull();
  });
});

describe('states', () => {
  it('loading: eight skeleton rows', () => {
    renderPage(miaSource({ status: 'loading', results: null }));
    const loading = screen.getByText('Loading the standings…').closest('[role="status"]')!;
    expect(loading).toHaveAttribute('aria-busy', 'true');
    expect(loading).toHaveTextContent('Loading the standings…');
    expect(loading.querySelectorAll('.st-skel--row')).toHaveLength(8);
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('error with earlier results: rows kept, the announcer strip says so with Retry, which calls refresh()', async () => {
    const refresh = vi.fn(() => Promise.resolve());
    const { unmount } = renderPage(miaSource({ status: 'error', refresh }));
    expect(sportRows()).toHaveLength(33);
    await waitFor(() => expect(useConnectionStore.getState().serverError).toMatchObject({
      source: 'standings', lead: 'Couldn’t refresh the standings.', rest: 'These are the last ones we had.',
    }));
    useConnectionStore.getState().serverError?.retry?.();
    expect(refresh).toHaveBeenCalledTimes(1);
    // The line goes when the page does.
    unmount();
    expect(useConnectionStore.getState().serverError).toBeNull();
  });

  it('error without results: the empty state with Try again', async () => {
    const user = userEvent.setup();
    const refresh = vi.fn(() => Promise.resolve());
    renderPage(miaSource({ status: 'error', results: null, refresh }));
    expect(screen.getByRole('alert')).toHaveTextContent('Couldn’t load the standings');
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refresh).toHaveBeenCalledTimes(1);
  });

  it('README decision 15: every result the same → no ranks, no badges, "Fill a few more boxes to see Mia’s standings."', async () => {
    const user = userEvent.setup();
    renderPage(miaSource({ latest: makeLatest({ age: '11', gender: 'Female' }), results: resultsFor(allEqualScores(), MIA.plays) }));
    expect(screen.getByRole('heading', { level: 2, name: 'Fill a few more boxes to see Mia’s standings.' })).toBeInTheDocument();
    expect(screen.queryByRole('table')).toBeNull();
    expect(screen.queryByText('The Best Choice')).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Open Mia’s scorecard' }));
    expect(location()).toHaveAttribute('data-path', '/scorecard');
  });

  it('nothing ranked at all: "Fill a few boxes on Mia’s scorecard to rank her sports."', () => {
    renderPage(miaSource({ results: resultsFor({}, MIA.plays) }));
    expect(screen.getByRole('heading', { level: 2, name: 'Fill a few boxes on Mia’s scorecard to rank her sports.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open Mia’s scorecard' })).toHaveAttribute('href', '/scorecard');
  });
});

describe('opening a sport', () => {
  it('a row click and Enter on the name go to /standings/<slug>; the chevron is no tab stop', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(within(rowOf('rowing')).getByText('2.48'));
    expect(location()).toHaveAttribute('data-path', '/standings/rowing');
    expect(rowOf('rowing')).toHaveClass('st-row--sel');
    const link = within(rowOf('tennis')).getByRole('link', { name: 'Tennis' });
    link.focus();
    await user.keyboard('{Enter}');
    expect(location()).toHaveAttribute('data-path', '/standings/tennis');
    const go = rowOf('tennis').querySelector('.st-c-go')!;
    expect(go).toHaveAttribute('aria-hidden', 'true');
    expect(go.querySelector('a, button, [tabindex]')).toBeNull();
  });

  it('a click on a position row opens its sport', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole('button', { name: 'Volleyball: 6 positions' }));
    await user.click(within(positionRows()[0]).getByText('Outside Hitter'));
    expect(location()).toHaveAttribute('data-path', '/standings/volleyball');
  });

  it('no address the page produces contains the athlete id or name', () => {
    renderPage();
    for (const a of document.querySelectorAll('a')) {
      const href = a.getAttribute('href') ?? '';
      expect(href).not.toContain(MIA.id);
      expect(href.toLowerCase()).not.toContain('mia');
    }
  });

  it('/standings/<position slug> goes to its sport (replace); an unknown slug is the 404', async () => {
    const { unmount } = renderPage(miaSource(), '/standings/volleyball-setter');
    await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings/volleyball'));
    expect(rowOf('volleyball')).toHaveClass('st-row--sel');
    unmount();
    renderPage(miaSource(), '/standings/libero');
    await waitFor(() => expect(location()).toHaveAttribute('data-path', '/standings/volleyball'));
  });

  it('an unknown slug shows the 404 page', () => {
    renderPage(miaSource(), '/standings/curling');
    expect(screen.getByRole('heading', { name: 'This page didn\'t make the cut' })).toBeInTheDocument();
  });
});

describe('widths', () => {
  it('375: an ordered list; the chip and the positions toggle under the name; a tap opens the sport', async () => {
    const user = userEvent.setup();
    setWidth(375);
    renderPage();
    expect(screen.queryByRole('table')).toBeNull();
    const list = screen.getByRole('list', { name: 'All 33 sports ranked for Mia. A lower score is a closer match.' });
    expect(list.tagName).toBe('OL');
    expect(sportRows()).toHaveLength(33);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent(/^Mia’s standings$/);
    expect(screen.getByText('33 sports. Lower score, closer match.')).toBeInTheDocument();
    const volleyball = rowOf('volleyball');
    const l2 = volleyball.querySelector('.st-mrow__l2')!;
    expect(within(l2 as HTMLElement).getByText('The Best Choice')).toBeInTheDocument();
    await user.click(within(l2 as HTMLElement).getByRole('button', { name: 'Volleyball: 6 positions' }));
    expect(positionRows().map((r) => r.textContent)).toContain('Setter2nd of 6 positionsScore 1.79');
    await user.click(within(rowOf('rowing')).getByText('2.48'));
    expect(location()).toHaveAttribute('data-path', '/standings/rowing');
  });

  it('768: the table without "What counts most", the chip under the name', () => {
    setWidth(768);
    renderPage();
    expect(within(table()).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['No.', 'Sport', 'Score', 'Open']);
    expect(cells(rowOf('volleyball'))).toEqual(['1', 'VolleyballPlaysThe Best ChoiceVolleyball: 6 positions', '1.71', '']);
  });

  it('1024: the full table', () => {
    setWidth(1024);
    renderPage();
    expect(within(table()).getAllByRole('columnheader')).toHaveLength(6);
  });
});

describe('the source', () => {
  it.each(['signedIn', 'guest', 'shared'] as const)('works for %s from the mocked source alone (no athlete calls)', (kind) => {
    const spy = mockCommands({});
    renderPage(miaSource({ kind, readOnly: kind === 'shared' }));
    expect(sportRows()).toHaveLength(33);
    expect(spy.mock.calls.filter(([url]) => String(url).startsWith('athletes/'))).toEqual([]);
  });

  it('a switch to another athlete redraws in place; highlight stays on and marks his sports', async () => {
    const user = userEvent.setup();
    const { rerender } = renderPage();
    await user.click(chip('Highlight Mia’s sports'));
    rerender(page()(leoSource()));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Leo’s standings');
    expect(chip('Highlight Leo’s sports')).toHaveAttribute('aria-pressed', 'true');
    expect(positionRows().find((r) => r.dataset.position === 'volleyball_setter')).toHaveClass('st-pos--hl');
  });

  it('the keyboard reaches the chips, each name link and each group toggle', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.tab();
    expect(chip('Highlight Mia’s sports')).toHaveFocus();
    await user.tab();
    expect(chip('Show positions')).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Volleyball' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('button', { name: 'Volleyball: 6 positions' })).toHaveFocus();
    await user.tab();
    expect(screen.getByRole('link', { name: 'Rowing' })).toHaveFocus();
  });
});
