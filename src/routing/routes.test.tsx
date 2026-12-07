import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainRoutes from '../components/MainRoutes';
import { resetClock, setClock } from '../domain/clock';
import { useAthleteStore } from '../stores/AthleteStore';
import { bodiesFor, type CommandHandler, httpError, mockCommands } from '../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../test/athleteFixtures';
import { evaluateComputationsHandler, resetGuest } from '../test/guestFixtures';
import i18nForTests from '../test/i18nForTests';
import { setAccount, type TestAccount } from '../test/sessions';

import { usePreselectedAthleteId } from './linkParam';

// Today's pages are heavy and covered elsewhere; here they only need to show which one rendered.
vi.mock('../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));
vi.mock('../pages/SportManager', () => ({ default: () => <div data-testid="page">SportScoreData</div> }));
vi.mock('../components/account/SignInForm', () => ({ SignInForm: () => <div data-testid="page">SignIn</div> }));
vi.mock('../components/account/SignUpForm', () => ({ SignUpForm: () => <div data-testid="page">SignUp</div> }));
vi.mock('../pages/SignPage', () => ({ SignPage: ({ children }: { children: unknown }) => <>{children}</> }));

function Probe() {
  const location = useLocation();
  const preselected = usePreselectedAthleteId();
  return (
    <output data-testid="location" data-path={location.pathname} data-search={location.search} data-preselected={preselected ?? ''} />
  );
}

const api = (overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse(),
  'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  'combineDay/getCombineDayRequests': () => ({ requests: [] }),
  ...overrides,
});

function renderAt(path: string, account: TestAccount, state?: unknown) {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[{ pathname: path.split('?')[0], search: path.includes('?') ? `?${path.split('?')[1]}` : '', state }]}>
        <MainRoutes />
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const location = () => screen.getByTestId('location');
const pathIs = (path: string) => waitFor(() => expect(location()).toHaveAttribute('data-path', path));
const placeholder = (page: string) => waitFor(() => expect(screen.getByTestId('coming-soon')).toHaveAttribute('data-page', page));
const store = () => useAthleteStore.getState();

beforeEach(() => {
  localStorage.clear();
  resetGuest(undefined, true);
  setClock(() => new Date(2026, 11, 5, 12));
});
afterEach(() => resetClock());

describe('who lands where on /', () => {
  it('a parent with athletes goes to the current athlete\'s scorecard', async () => {
    api();
    renderAt('/', 'parent');
    await pathIs('/scorecard');
    expect(await screen.findByRole('heading', { name: 'Leo’s tryout scorecard' })).toBeInTheDocument();
    expect(store().selectedAthleteId).toBe('leo-id');
  });

  it('a parent without athletes goes to Family', async () => {
    api({ 'athletes/getAthletes': () => athletesResponse([]) });
    renderAt('/', 'parent');
    await pathIs('/family');
    // G4-C5's Family page with no athlete (G4-C4's first-athlete page replaces it).
    expect(await screen.findByRole('heading', { level: 1, name: 'Name your first athlete' })).toBeInTheDocument();
  });

  it('an Admin-only account goes to /sport-score-data and loads no athletes', async () => {
    const spy = api();
    renderAt('/', 'staff');
    await pathIs('/sport-score-data');
    expect(spy).not.toHaveBeenCalled();
  });

  it('a parent who is also Admin lands like a parent', async () => {
    api();
    renderAt('/', 'parentAdmin');
    await pathIs('/scorecard');
  });

  it('a guest sees the landing page (G6-C4) and stays on /; no athlete call', async () => {
    const spy = api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/', 'guest');
    expect(await screen.findByRole('heading', { level: 1, name: 'There’s a sport with your name on it.' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/');
    expect(bodiesFor(spy, 'athletes/getAthletes')).toHaveLength(0);
  });

  it('nothing redirects before the user check answers', () => {
    renderAt('/', 'loading');
    expect(location()).toHaveAttribute('data-path', '/');
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
  });

  it('GetAthletes failing shows Retry, never the no-athlete page; Try again recovers', async () => {
    let fail = true;
    api({ 'athletes/getAthletes': () => { if (fail) throw httpError(500); return athletesResponse(); } });
    renderAt('/', 'parent');
    expect(await screen.findByRole('heading', { name: 'Couldn\'t load your athletes' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/');
    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await pathIs('/scorecard');
  });

  it('while athletes load, the page waits without redirecting', async () => {
    api({ 'athletes/getAthletes': () => new Promise(() => undefined) });
    renderAt('/standings', 'parent');
    await waitFor(() => expect(store().status).toBe('loading'));
    expect(screen.getByRole('status', { name: 'Loading' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/standings');
  });
});

describe('routes and redirects', () => {
  it('/evaluation redirects to /scorecard, keeping the query', async () => {
    api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/evaluation?x=1', 'guest');
    await pathIs('/scorecard');
    expect(location()).toHaveAttribute('data-search', '?x=1');
  });

  it.each([
    ['/sports/volleyball', 'guest'],
    ['/sports/volleyball', 'parent'],
  ] as const)('%s is the public sport page for a %s (G2-C6): no placeholder, no redirect, and for a guest no athlete call', async (path, account) => {
    const spy = api({ 'core/getAvailableMeasures': () => [] });
    renderAt(path, account);
    expect(await screen.findByRole('heading', { level: 1, name: 'Volleyball' })).toBeInTheDocument();
    expect(screen.queryByTestId('coming-soon')).toBeNull();
    expect(location()).toHaveAttribute('data-path', path);
    if (account === 'guest') expect(spy.mock.calls.filter(([url]) => String(url).startsWith('athletes/'))).toEqual([]);
  });

  it.each([
    ['/shared/AbC123', 'SharedCard'],
  ])('%s shows its development placeholder (%s)', async (path, page) => {
    api();
    renderAt(path, 'parent');
    await placeholder(page);
    expect(location()).toHaveAttribute('data-path', path);
  });

  it('/admin/combine-day is the staff page (G5-C9): a parent or guest without the Admin role goes home and nothing is fetched', async () => {
    const spy = api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/admin/combine-day', 'parent');
    await pathIs('/scorecard');
    expect(bodiesFor(spy, 'combineDay/staffGetCombineDayRequests')).toEqual([]);
    expect(screen.queryByTestId('coming-soon')).toBeNull();
  });

  it('/admin/combine-day sends a guest home too', async () => {
    const spy = api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/admin/combine-day', 'guest');
    await waitFor(() => expect(location()).not.toHaveAttribute('data-path', '/admin/combine-day'));
    expect(bodiesFor(spy, 'combineDay/staffGetCombineDayRequests')).toEqual([]);
  });

  it('/unsubscribe is the unsubscribe page (G5-C4), for guests too', async () => {
    const spy = api({ 'notifications/unsubscribeEmail': () => { throw httpError(400, { errorCode: 'UnsubscribeLinkInvalid' }); } });
    renderAt('/unsubscribe', 'guest');
    expect(await screen.findByRole('heading', { level: 1, name: 'This link has expired.' })).toBeInTheDocument();
    expect(screen.queryByTestId('coming-soon')).toBeNull();
    // No token in the address: nothing to send.
    expect(bodiesFor(spy, 'notifications/unsubscribeEmail')).toEqual([]);
  });

  it.each(['/standings', '/standings/volleyball'])('%s shows the standings (G2-C3)', async (path) => {
    api();
    renderAt(path, 'parent');
    // hidden: true: on a sport address the modal sport panel (G2-C4) hides the list from the accessibility tree.
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo’s standings · 33 sports', hidden: true })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', path);
  });

  it.each([
    ['/sign-in', 'SignIn'], ['/sign-up', 'SignUp'], ['/sport-score-data', 'SportScoreData'],
  ])('%s keeps today\'s page', async (path, page) => {
    api();
    renderAt(path, path === '/sport-score-data' ? 'staff' : 'guest');
    expect(await screen.findByTestId('page')).toHaveTextContent(page);
  });

  it('an unknown address shows the 404', async () => {
    renderAt('/no-such-page', 'guest');
    expect(await screen.findByRole('heading', { name: 'This page didn\'t make the cut' })).toBeInTheDocument();
  });

  it.each(['/scorecard', '/standings', '/standings/volleyball', '/growth'])(
    'a parent without athletes is sent from %s to /family', async (path) => {
      api({ 'athletes/getAthletes': () => athletesResponse([]) });
      renderAt(path, 'parent');
      await pathIs('/family');
    },
  );

  it('/combine-day keeps a parent without athletes and draws "Add your first athlete first" (G5-C8)', async () => {
    api({ 'athletes/getAthletes': () => athletesResponse([]) });
    renderAt('/combine-day', 'parent');
    expect(await screen.findByRole('heading', { name: 'Add your first athlete first.' })).toBeInTheDocument();
    await waitFor(() => expect(store().status).toBe('ready'));
    expect(location()).toHaveAttribute('data-path', '/combine-day');
  });

  it.each(['/scorecard', '/standings', '/growth', '/family', '/combine-day'])(
    'Admin-only accounts are sent from %s to /sport-score-data', async (path) => {
      renderAt(path, 'staff');
      await pathIs('/sport-score-data');
    },
  );

  it('/family is the Family page for a parent (G4-C5); a guest goes to sign in and comes back (G6-C3)', async () => {
    api();
    renderAt('/family', 'parent');
    expect(await screen.findByRole('heading', { level: 1, name: 'My athletes' })).toBeInTheDocument();
    expect(screen.queryByTestId('coming-soon')).toBeNull();
    cleanup();
    renderAt('/family', 'guest');
    await pathIs('/sign-in');
    expect(location()).toHaveAttribute('data-search', '?next=%2Ffamily');
  });

  it('/family shows Retry when GetAthletes failed', async () => {
    api({ 'athletes/getAthletes': () => { throw httpError(503); } });
    renderAt('/family', 'parent');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByTestId('coming-soon')).toBeNull();
  });
});

describe('?a= on athlete pages', () => {
  it.each(['/scorecard', '/standings', '/standings/volleyball', '/growth'])(
    '%s?a=<id> selects that athlete (source link), then the parameter disappears', async (path) => {
      api();
      renderAt(`${path}?a=mia-id`, 'parent');
      await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
      expect(location()).toHaveAttribute('data-path', path);
      expect(store().selectedAthleteId).toBe('mia-id');
      expect(store().lastSwitch).toMatchObject({ source: 'link', athleteId: 'mia-id', changed: true });
    },
  );

  it('keeps the other query parameters', async () => {
    api();
    renderAt('/standings?a=mia-id&x=1', 'parent');
    await waitFor(() => expect(location()).toHaveAttribute('data-search', '?x=1'));
  });

  it('an unknown id is removed and ignored: current athlete kept, no switch recorded', async () => {
    api();
    renderAt('/standings?a=someone-else', 'parent');
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch).toBeNull();
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo’s standings · 33 sports' })).toBeInTheDocument();
  });

  it('/standings?a=<id> then shows that athlete\'s standings (G2-C3)', async () => {
    api();
    renderAt('/standings?a=ava-id', 'parent');
    expect(await screen.findByRole('heading', { level: 1, name: /^Ava’s standings/ })).toBeInTheDocument();
  });

  it('/growth?a=<id> shows that athlete\'s growth (G3-C3), and every call names only that athlete', async () => {
    const spy = api();
    renderAt('/growth?a=ava-id', 'parent');
    expect(await screen.findByRole('heading', { level: 1, name: 'Ava’s growth' })).toBeInTheDocument();
    const ids = spy.mock.calls.map(([, body]) => (body as { athleteId?: string } | undefined)?.athleteId).filter((id) => id !== undefined);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids)).toEqual(new Set(['ava-id']));
    expect(bodiesFor(spy, 'athletes/getAthleteValues').some((b) => b.includeHistory === true)).toBe(true);
  });

  it('a guest on /growth without a birth month is asked who the card is for (G6-C3)', async () => {
    api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/growth', 'guest');
    expect(await screen.findByTestId('growth-guest-who')).toBeInTheDocument();
  });

  it('a guest\'s ?a= is removed', async () => {
    api({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/scorecard?a=mia-id', 'guest');
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(location()).toHaveAttribute('data-path', '/scorecard');
  });
});

describe('?a= on family-wide pages', () => {
  it.each(['/combine-day', '/family'])('%s?a=<id> only preselects: removed, handed over as requestFor, no switch', async (path) => {
    api();
    renderAt(`${path}?a=mia-id`, 'parent');
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(location()).toHaveAttribute('data-path', path);
    expect(location()).toHaveAttribute('data-preselected', 'mia-id');
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch).toBeNull();
  });

  it('an unknown id is removed and not handed over', async () => {
    api();
    renderAt('/combine-day?a=someone-else', 'parent');
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(location()).toHaveAttribute('data-preselected', '');
  });

  it('router state requestFor from a link reaches the page as is', async () => {
    api();
    renderAt('/combine-day', 'parent', { requestFor: 'ava-id' });
    expect(await screen.findByRole('heading', { level: 1, name: /Combine Day/ })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-preselected', 'ava-id');
  });
});

describe('document.title', () => {
  it.each([
    ['/scorecard?a=mia-id', 'Scorecard · Be Sport Smart'], ['/standings/volleyball', 'Standings · Be Sport Smart'],
    ['/growth', 'Growth · Be Sport Smart'], ['/family', 'Family · Be Sport Smart'], ['/shared/AbC123', 'Shared card · Be Sport Smart'],
    ['/nope', 'Page not found · Be Sport Smart'],
  ])('%s is titled "%s", never with an athlete\'s name', async (path, title) => {
    api();
    renderAt(path, 'parent');
    await waitFor(() => expect(document.title).toBe(title));
    await act(async () => { await Promise.resolve(); });
    expect(document.title).not.toMatch(/Leo|Mia|Ava/);
  });
});
