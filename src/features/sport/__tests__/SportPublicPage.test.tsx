import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { athletesApi } from '../../../api/athletes';
import { toSportCatalogue } from '../../../api/core';
import type { SportUseDto } from '../../../api/types';
import { DynamicNamespace } from '../../../constants/LocalizationConstants';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useMeasuresStore } from '../../../stores/MeasuresStore';
import { useSportCatalogStore } from '../../../stores/SportCatalogStore';
import { useUserStore } from '../../../stores/UserStore';
import { sportCatalogDto } from '../../../test/catalogueFixture';
import i18nForTests from '../../../test/i18nForTests';
import { DESIGN_MEASURES } from '../../scorecard/__fixtures__/designStates';
import { MEASURE } from '../../scorecard/events';
import { SportPublicPage } from '../SportPublicPage';

// G2-C6: the public sport page, against the real 33-row catalogue with made-up levels and the design's 13 measures.
// It reads no athlete: the current-athlete source throws if it is ever asked, and the athlete store and commands are watched.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const mocks = vi.hoisted(() => ({ currentAthlete: vi.fn(() => { throw new Error('the public sport page read the current athlete'); }) }));
vi.mock('../../../stores/athleteSource', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../stores/athleteSource')>()), useCurrentAthlete: mocks.currentAthlete,
}));

const M = MEASURE;
const USES: Record<string, SportUseDto[]> = {
  volleyball: [
    { measure: M.height, level: 3 }, { measure: M.wingSpan, level: 3 }, { measure: M.longJump, level: 2 },
    { measure: M.shuttleRun, level: 2 }, { measure: M.age, level: 1 }, { measure: M.gender, level: 1 },
  ],
  football: [{ measure: M.height, level: 3 }, { measure: M.weight, level: 2 }, { measure: M.throw, level: 2 }],
  team_handball: [{ measure: M.wingSpan, level: 3 }, { measure: M.throw, level: 2 }],
};

function setCatalogue(over: { profilesReady?: boolean } = {}) {
  const dto = sportCatalogDto({ profilesReady: over.profilesReady ?? true, uses: USES });
  useSportCatalogStore.setState({ status: 'ready', catalogue: toSportCatalogue(dto), error: null });
}

const DESCRIPTIONS = {
  sports: {
    volleyball: { description: 'Volleyball is a team sport where players hit a ball over a net.' },
    volleyball_setter: { description: 'A setter is the playmaker who positions the ball for attackers.' },
    libero: { description: 'A libero is a defensive specialist in the back row.' },
    team_handball: { description: 'Team Handball is a sport where players pass and bounce a ball.' },
  },
  measures: { height: { description: 'Height matters.', youtubeEmbdedId: 'abc123' }, wing_span: { description: 'Arm span matters.' } },
};

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} />;
}

const renderAt = (path: string) => render(
  <I18nextProvider i18n={i18nForTests}>
    <SnackbarProvider>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/sports/:sport" element={<SportPublicPage />} />
          <Route path="*" element={<p>other page</p>} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </SnackbarProvider>
  </I18nextProvider>,
);

const signIn = (signedIn: boolean) => useUserStore.setState({ isInitialized: true, isSignedIn: signedIn, userRoles: signedIn ? ['User'] : undefined });

let storeReads: ReturnType<typeof vi.spyOn>;
let apiCalls: ReturnType<typeof vi.spyOn>[];

beforeEach(() => {
  window.scrollTo = vi.fn();
  mocks.currentAthlete.mockClear();
  i18nForTests.addResourceBundle('en', DynamicNamespace, DESCRIPTIONS, true, true);
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  setCatalogue();
  signIn(false);
  storeReads = vi.spyOn(useAthleteStore, 'getState');
  apiCalls = Object.keys(athletesApi).map((k) => vi.spyOn(athletesApi as unknown as Record<string, () => unknown>, k).mockRejectedValue(new Error('athlete command')));
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  i18nForTests.removeResourceBundle('en', DynamicNamespace);
  useMeasuresStore.getState().reset();
  useSportCatalogStore.getState().reset();
  useUserStore.setState({ isInitialized: false, isSignedIn: false, userRoles: undefined });
  document.head.querySelector('meta[name="description"]')?.remove();
});

const usesKeys = () => [...document.querySelectorAll<HTMLElement>('.sd-uses [data-measure]')].map((r) => r.dataset.measure);
const noAthleteRead = () => {
  expect(mocks.currentAthlete).not.toHaveBeenCalled();
  expect(storeReads).not.toHaveBeenCalled();
  for (const spy of apiCalls) expect(spy).not.toHaveBeenCalled();
};

describe('the sport, with no child', () => {
  it('names the sport and its description, then what it asks for with pips and no values', () => {
    renderAt('/sports/volleyball');
    expect(screen.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeInTheDocument();
    expect(screen.getByText('Volleyball is a team sport where players hit a ball over a net.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'What Volleyball asks for' })).toBeInTheDocument();
    // By level (a lot first), then the measure order.
    expect(usesKeys()).toEqual([M.height, M.wingSpan, M.shuttleRun, M.longJump, M.age, M.gender]);
    const row = document.querySelector<HTMLElement>(`.sd-uses [data-measure="${M.height}"]`)!;
    expect(row.querySelectorAll('.vh-pips i, .vh-pip').length + row.querySelectorAll('[class*="pip"]').length).toBeGreaterThan(0);
    // No athlete value, state or "fill to sharpen" anywhere.
    expect(document.body).not.toHaveTextContent(/fill to sharpen|Not sure|Empty|Plays|score \d|No\. \d/);
    noAthleteRead();
  });

  it('marks the timed events as measured by a coach at Combine Day, and opens how to measure for the others', async () => {
    renderAt('/sports/volleyball');
    const shuttle = document.querySelector<HTMLElement>(`.sd-uses [data-measure="${M.shuttleRun}"]`)!;
    expect(shuttle).toHaveTextContent('Measured by a coach at Combine Day');
    expect(within(shuttle).queryByRole('button')).toBeNull();
    // Age and gender come from the profile: nothing to measure.
    expect(within(document.querySelector<HTMLElement>(`.sd-uses [data-measure="${M.age}"]`)!).queryByRole('button')).toBeNull();

    await userEvent.click(screen.getByRole('button', { name: 'How to measure Height' }));
    const dialog = await screen.findByRole('dialog', { name: 'How to measure: Height' });
    // Picture first, then the steps; the video waits for a tap.
    const picture = within(dialog).getByRole('img');
    expect(picture.compareDocumentPosition(within(dialog).getAllByRole('listitem')[0]) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Watch the how-to video/ })).toBeInTheDocument();
    expect(dialog.querySelector('iframe')).toBeNull();
  });

  it('lists the positions with their descriptions and no ranks', () => {
    renderAt('/sports/volleyball');
    const positions = screen.getByRole('heading', { level: 2, name: 'Positions' }).closest('section')!;
    expect(within(positions).getByText('Setter')).toBeInTheDocument();
    expect(within(positions).getByText('A setter is the playmaker who positions the ball for attackers.')).toBeInTheDocument();
    expect(within(positions).getByText('Libero')).toBeInTheDocument();
    expect(positions).not.toHaveTextContent(/\d(st|nd|rd|th)|No\. |score/);
  });

  it('a sport without positions has no Positions section', () => {
    renderAt('/sports/team-handball');
    expect(screen.getByRole('heading', { level: 1, name: 'Team Handball' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Positions' })).toBeNull();
  });

  it('a group without a description reads the generated intro; a written one wins', () => {
    const { unmount } = renderAt('/sports/football');
    expect(screen.getByRole('heading', { level: 1, name: 'Football' })).toBeInTheDocument();
    expect(screen.getByText(/^On Be Sport Smart, Football is ranked by position: Quarterback, Running Back, .* and Offensive Lineman\.$/)).toBeInTheDocument();
    unmount();
    i18nForTests.addResourceBundle('en', DynamicNamespace, { sports: { football: { description: 'Football is a contact team sport.' } } }, true, true);
    renderAt('/sports/football');
    expect(screen.getByText('Football is a contact team sport.')).toBeInTheDocument();
    expect(screen.queryByText(/ranked by position/)).toBeNull();
  });

  it('profiles not ready: what it asks for loads, the header, positions and call to action draw', () => {
    setCatalogue({ profilesReady: false });
    renderAt('/sports/volleyball');
    const uses = screen.getByRole('heading', { level: 2, name: 'What Volleyball asks for' }).closest('section')!;
    expect(uses).toHaveAttribute('aria-busy', 'true');
    expect(within(uses).getByRole('status')).toHaveTextContent('Working out what this sport uses');
    expect(screen.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Positions' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Start a free scorecard' })).toBeInTheDocument();
  });
});

describe('the address', () => {
  it('an unknown slug is the 404 page', () => {
    renderAt('/sports/curling');
    expect(screen.getByRole('heading', { name: 'This page didn\'t make the cut' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { level: 1, name: /curling/i })).toBeNull();
  });

  it('a position address goes to its sport, replacing the entry', async () => {
    renderAt('/sports/volleyball-setter');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', '/sports/volleyball'));
    expect(screen.getByRole('heading', { level: 1, name: 'Volleyball' })).toBeInTheDocument();
  });

  it('libero goes to volleyball too', async () => {
    renderAt('/sports/libero');
    await waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', '/sports/volleyball'));
  });

  it('sets the document title and the meta description from the sport', () => {
    renderAt('/sports/volleyball');
    expect(document.title).toBe('Volleyball · Be Sport Smart');
    expect(document.head.querySelector('meta[name="description"]')).toHaveAttribute('content', 'Volleyball is a team sport where players hit a ball over a net.');
  });

  it('waits for the catalogue before judging the slug', () => {
    useSportCatalogStore.setState({ status: 'loading', catalogue: null, error: null });
    renderAt('/sports/volleyball');
    expect(document.querySelector('[aria-busy="true"]')).not.toBeNull();
    expect(screen.queryByText('This page didn\'t make the cut')).toBeNull();
  });
});

describe('the call to action', () => {
  it('a guest starts a free scorecard', () => {
    signIn(false);
    renderAt('/sports/volleyball');
    expect(screen.getByRole('link', { name: 'Start a free scorecard' })).toHaveAttribute('href', '/scorecard');
    expect(screen.queryByRole('link', { name: 'Open in standings' })).toBeNull();
    noAthleteRead();
  });

  it('a signed-in parent opens the sport in the standings, and the page names no athlete', () => {
    signIn(true);
    renderAt('/sports/volleyball');
    expect(screen.getByRole('link', { name: 'Open in standings' })).toHaveAttribute('href', '/standings/volleyball');
    expect(screen.queryByRole('link', { name: 'Start a free scorecard' })).toBeNull();
    noAthleteRead();
  });
});
