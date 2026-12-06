import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteResults, AthleteView } from '../../domain/athlete';
import { useAthleteStore } from '../../stores/AthleteStore';
import { rankedFor } from '../../test/catalogueFixture';
import i18nForTests from '../../test/i18nForTests';
import { AVA, LEO, MIA, results } from '../scorecard/__fixtures__/designStates';

import type { FamilyLayout } from './familySlots';
import { SharedSportHints } from './SharedSportHint';

// G4-C6: the hints under the Family cards. Top fives from the design (_src/dk.py LEO and MIA, _src/d_g2.py TOP5 for
// Ava), ranked by B4's real ranking from made-up scores (lower is closer).

vi.mock('../../i18', () => import('../../test/i18nForTests'));

const resultsOf = (order: string[], extra: Record<string, number> = {}): AthleteResults =>
  results(rankedFor({ golf: 9, archery: 9.5, ...Object.fromEntries(order.map((key, i) => [key, 1 + i / 2])), ...extra }));

const LEO_TOP5 = ['basketball', 'volleyball', 'rowing', 'swimming', 'team_handball'];
const MIA_TOP5 = ['volleyball', 'rowing', 'tennis', 'basketball', 'swimming'];
const MIA_WIDE = ['tennis', 'badminton', 'fencing', 'diving', 'swimming'];
const AVA_TOP5 = ['gymnastics', 'diving', 'stunt_cheer_flyer', 'synchronized_swimming', 'acrobatics_and_tumbling'];

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} />;
}

function renderHints(athletes: AthleteView[], resultsById: Record<string, AthleteResults>, layout: FamilyLayout = 'family') {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/family']}>
        <Routes>
          <Route path="/family" element={<div data-testid="page"><SharedSportHints athletes={athletes} resultsById={resultsById} layout={layout} /></div>} />
          <Route path="*" element={<div data-testid="elsewhere" />} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const hints = () => screen.queryAllByRole('complementary', { name: 'A sport they share' });
const selectAthlete = vi.fn(() => true);
const realSelect = useAthleteStore.getState().selectAthlete;

beforeEach(() => {
  selectAthlete.mockClear();
  useAthleteStore.setState({ selectAthlete });
});
afterEach(() => {
  cleanup();
  useAthleteStore.setState({ selectAthlete: realSelect });
});

describe('SharedSportHints', () => {
  it('Leo and Mia: band 3, “volleyball and rowing”, “Train together?”, links to Leo’s and Mia’s volleyball', async () => {
    renderHints([LEO, MIA], { [LEO.id]: resultsOf(LEO_TOP5), [MIA.id]: resultsOf(MIA_TOP5) });
    const [hint] = hints();
    expect(hints()).toHaveLength(1);
    expect(within(hint).getByText('Leo and Mia both have volleyball and rowing in their top 3.')).toBeInTheDocument();
    expect(within(hint).getByText('Train together?')).toBeInTheDocument();
    const leoLink = within(hint).getByRole('link', { name: 'Leo’s volleyball' });
    expect(leoLink).toHaveAttribute('href', '/standings/volleyball');
    expect(within(hint).getByRole('link', { name: 'Mia’s volleyball' })).toHaveAttribute('href', '/standings/volleyball');

    await userEvent.click(within(hint).getByRole('link', { name: 'Mia’s volleyball' }));
    expect(selectAthlete).toHaveBeenCalledWith(MIA.id, 'link');
    expect(screen.getByTestId('location')).toHaveAttribute('data-path', '/standings/volleyball');
  });

  it('Leo and a Mia whose top 5 is Tennis, Badminton, Fencing, Diving, Swimming: band 5, “swimming”, “Training partners?”', () => {
    renderHints([LEO, MIA], { [LEO.id]: resultsOf(LEO_TOP5), [MIA.id]: resultsOf(MIA_WIDE) });
    const [hint] = hints();
    expect(within(hint).getByText('Leo and Mia both have swimming in their top 5.')).toBeInTheDocument();
    expect(within(hint).getByText('Training partners?')).toBeInTheDocument();
    expect(within(hint).getByRole('link', { name: 'Leo’s swimming' })).toHaveAttribute('href', '/standings/swimming');
  });

  it('Ava with either: nothing renders and nothing says so', () => {
    const { rerender } = renderHints([MIA, AVA], { [MIA.id]: resultsOf(MIA_TOP5), [AVA.id]: resultsOf(AVA_TOP5) });
    expect(screen.getByTestId('page')).toBeEmptyDOMElement();
    rerender(
      <I18nextProvider i18n={i18nForTests}>
        <MemoryRouter><SharedSportHints athletes={[LEO, AVA]} resultsById={{ [LEO.id]: resultsOf(LEO_TOP5), [AVA.id]: resultsOf(AVA_TOP5) }} layout="family" /></MemoryRouter>
      </I18nextProvider>,
    );
    expect(hints()).toHaveLength(0);
  });

  it('one athlete: nothing', () => {
    renderHints([MIA], { [MIA.id]: resultsOf(MIA_TOP5) });
    expect(screen.getByTestId('page')).toBeEmptyDOMElement();
  });

  it('with Leo, Mia and Ava: only the Leo and Mia card', () => {
    renderHints([LEO, MIA, AVA], { [LEO.id]: resultsOf(LEO_TOP5), [MIA.id]: resultsOf(MIA_TOP5), [AVA.id]: resultsOf(AVA_TOP5) });
    expect(hints()).toHaveLength(1);
    expect(hints()[0]).toHaveTextContent('Leo and Mia both have volleyball and rowing in their top 3.');
    expect(screen.queryByText(/Ava/)).toBeNull();
  });

  it('links use the row’s slug, never the key: a shared Water Polo goes to /standings/water-polo', () => {
    const wp = ['water_polo', 'golf', 'tennis'];
    renderHints([LEO, MIA], { [LEO.id]: resultsOf(wp), [MIA.id]: resultsOf(wp) });
    const [hint] = hints();
    expect(within(hint).getByText('Leo and Mia both have water polo and golf in their top 3.')).toBeInTheDocument();
    expect(within(hint).getByText('Train together?')).toBeInTheDocument();
    for (const link of within(hint).getAllByRole('link')) expect(link).toHaveAttribute('href', '/standings/water-polo');
  });

  it('the link’s slug is read from each athlete’s ranked row', () => {
    const leo = resultsOf(['water_polo', 'golf']);
    const renamed = { ...leo, rows: leo.rows.map((r) => (r.key === 'water_polo' ? { ...r, slug: 'waterpolo' } : r)) };
    renderHints([LEO, MIA], { [LEO.id]: renamed, [MIA.id]: resultsOf(['water_polo', 'golf']) });
    expect(screen.getByRole('link', { name: 'Leo’s water polo' })).toHaveAttribute('href', '/standings/waterpolo');
    expect(screen.getByRole('link', { name: 'Mia’s water polo' })).toHaveAttribute('href', '/standings/water-polo');
  });

  it('a team sport from the added rule (Stunt Cheer) asks “Train together?”', () => {
    const cheer = ['stunt_cheer_base', 'diving', 'golf'];
    renderHints([MIA, AVA], { [MIA.id]: resultsOf(cheer), [AVA.id]: resultsOf(cheer) });
    expect(hints()[0]).toHaveTextContent('Mia and Ava both have stunt cheer and diving in their top 3.');
    expect(within(hints()[0]).getByText('Train together?')).toBeInTheDocument();
    expect(screen.getAllByRole('link').map((l) => l.getAttribute('href'))).toEqual(['/standings/stunt-cheer', '/standings/stunt-cheer']);
  });

  it('phone: the same text, no links', () => {
    renderHints([LEO, MIA], { [LEO.id]: resultsOf(LEO_TOP5), [MIA.id]: resultsOf(MIA_TOP5) }, 'phone');
    expect(hints()[0]).toHaveTextContent('Leo and Mia both have volleyball and rowing in their top 3.Train together?');
    expect(screen.queryAllByRole('link')).toHaveLength(0);
  });

  it('at most three cards, and no rank or score anywhere', () => {
    const shared = ['swimming', 'rowing', 'tennis'];
    const four: AthleteView[] = [LEO, MIA, AVA, { ...AVA, id: 'zoe-id', name: 'Zoe', colour: 'purple' }];
    renderHints(four, Object.fromEntries(four.map((a) => [a.id, resultsOf(shared)])));
    expect(hints()).toHaveLength(3);
    expect(hints().map((h) => h.querySelector('b')?.textContent)).toEqual([
      'Leo and Mia both have swimming and rowing in their top 3.',
      'Leo and Ava both have swimming and rowing in their top 3.',
      'Leo and Zoe both have swimming and rowing in their top 3.',
    ]);
    const text = screen.getByTestId('page').textContent ?? '';
    expect(text).not.toMatch(/No\.\s*\d|of \d+|score|ahead|better|\d+\/100/i);
  });

  it('avatars and patches are decoration: the names and sports are in the sentence', () => {
    renderHints([LEO, MIA], { [LEO.id]: resultsOf(LEO_TOP5), [MIA.id]: resultsOf(MIA_TOP5) });
    const [hint] = hints();
    expect(within(hint).queryAllByRole('img')).toHaveLength(0);
    expect(hint.querySelectorAll('.vh-av')).toHaveLength(2);
    expect(hint.querySelectorAll('.vh-pt')).toHaveLength(2);
  });
});
