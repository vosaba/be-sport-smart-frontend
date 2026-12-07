import { render, screen, within } from '@testing-library/react';
import { SnackbarProvider } from 'notistack';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainLayout from '../../components/MainLayout';
import { resetClock, setClock } from '../../domain/clock';
import { isKnownPath } from '../../routing/knownPath';
import { useAthleteStore } from '../../stores/AthleteStore';
import { resetConnection, useConnectionStore } from '../../stores/ConnectionStore';
import { mockCommands } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, type TestAccount } from '../../test/sessions';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import { NotFoundView } from './NotFoundPage';

// G6-C7: unknown addresses get "This page didn't make the cut" (README decision 5; never "team"), with "Back to Leo's
// scorecard" and "Standings" for a parent (inside the shell), "Home" and "Standings" for a guest (full screen).

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div>EvaluationDashboard</div> }));
vi.mock('../../pages/SportManager', () => ({ default: () => <div>SportScoreData</div> }));

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderAt(path: string, account: TestAccount) {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <SnackbarProvider>
        <MemoryRouter initialEntries={[path]}>
          <MainLayout />
        </MemoryRouter>
      </SnackbarProvider>
    </I18nextProvider>,
  );
}

const heading = () => screen.findByRole('heading', { level: 1, name: 'This page didn\'t make the cut' });
const ways = () => within(screen.getByRole('navigation', { name: 'Where to next' })).getAllByRole('link');
const productNav = () => screen.queryByRole('navigation', { name: 'Product' });

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  resetConnection();
});
afterEach(() => {
  resetClock();
  resetConnection();
  useAthleteStore.getState().reset();
  vi.restoreAllMocks();
});

describe('the 404 page', () => {
  it('a parent: inside the shell; "Back to Leo’s scorecard" (the current athlete) and "Standings"', async () => {
    mockCommands({
      'athletes/getAthletes': () => athletesResponse(),
      'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
      'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    });
    renderAt('/no-such-page', 'parent');
    await heading();
    expect(await screen.findByRole('link', { name: 'Back to Leo’s scorecard' })).toHaveAttribute('href', '/scorecard');
    expect(ways().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['Back to Leo’s scorecard', '/scorecard'], ['Standings', '/standings'],
    ]);
    expect(productNav()).not.toBeNull();
    // Edge to edge: an unknown address skips the page container, so the scoreboard runs the width of the shell.
    expect(document.querySelector('.shell-main .MuiContainer-root')).toBeNull();
  });

  it('the current athlete is the selected one', async () => {
    mockCommands({ 'athletes/getAthletes': () => athletesResponse() });
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard/extra/bits', 'parent');
    expect(await screen.findByRole('link', { name: 'Back to Mia’s scorecard' })).toBeInTheDocument();
  });

  it('a parent with no athlete yet: "Back to Family" only', async () => {
    mockCommands({ 'athletes/getAthletes': () => athletesResponse([]) });
    renderAt('/nope', 'parent');
    await heading();
    expect(await screen.findByRole('link', { name: 'Back to Family' })).toHaveAttribute('href', '/family');
    expect(ways()).toHaveLength(1);
  });

  it('a guest: full screen without the shell; the logo, "Home" and "Standings"', async () => {
    renderAt('/no-such-page', 'guest');
    await heading();
    expect(ways().map((a) => [a.textContent, a.getAttribute('href')])).toEqual([['Home', '/'], ['Standings', '/standings']]);
    expect(productNav()).toBeNull();
    expect(screen.getByRole('link', { name: 'Be Sport Smart' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('main')).toContainElement(await heading());
    // The guest bar (p14 B): Sign in and Create free account beside the logo.
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(screen.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up');
  });

  it('the navy scoreboard: 4 0 4 is decoration, the heading and the line carry the words', async () => {
    renderAt('/no-such-page', 'guest');
    const h1 = await heading();
    const board = h1.closest('.vh-nf') as HTMLElement;
    expect(board.querySelector('.vh-nf__digits')).toHaveAttribute('aria-hidden', 'true');
    expect(board.querySelector('.vh-nf__digits')).toHaveTextContent('404');
    expect(board).toHaveTextContent('The address is wrong, or the page has moved. Nothing on the card has changed.');
  });

  it('on a phone the line is shorter', async () => {
    setPhone(true);
    renderAt('/no-such-page', 'guest');
    const h1 = await heading();
    expect(h1.closest('.vh-nf')).toHaveTextContent('The address is wrong, or the page has moved.');
    expect(h1.closest('.vh-nf')).not.toHaveTextContent('Nothing on the card has changed.');
  });

  it('a guest offline sees the offline banner on the full-screen 404 too', async () => {
    useConnectionStore.setState({ offline: true, reason: 'browser' });
    renderAt('/no-such-page', 'guest');
    await heading();
    expect(screen.getByText('What you stamp stays on this device.')).toBeInTheDocument();
  });

  it('staff: "Home" (their landing)', async () => {
    renderAt('/no-such-page', 'staff');
    await heading();
    expect(ways().map((a) => a.textContent)).toEqual(['Home']);
  });

  it('never says "team"', async () => {
    renderAt('/no-such-page', 'guest');
    await heading();
    expect(document.body.textContent).not.toMatch(/\bteam\b/i);
  });
});

describe('NotFoundView inside another page (G2: an unknown sport)', () => {
  it('takes its own line and heading level', () => {
    setAccount('guest');
    render(
      <I18nextProvider i18n={i18nForTests}>
        <MemoryRouter><VhThemeProvider><NotFoundView titleAs="h2" text="We don’t know that sport." /></VhThemeProvider></MemoryRouter>
      </I18nextProvider>,
    );
    expect(screen.getByRole('heading', { level: 2, name: 'This page didn\'t make the cut' })).toBeInTheDocument();
    expect(screen.getByText('We don’t know that sport.')).toBeInTheDocument();
  });
});

describe('isKnownPath', () => {
  it.each(['/', '/scorecard', '/standings/volleyball', '/sports/rowing', '/shared/AbC', '/sign-in', '/family', '/admin/combine-day'])('%s is a route', (p) => {
    expect(isKnownPath(p)).toBe(true);
  });
  it.each(['/no-such-page', '/scorecard/extra', '/standings/a/b', '/shared'])('%s is not', (p) => {
    expect(isKnownPath(p)).toBe(false);
  });
});
