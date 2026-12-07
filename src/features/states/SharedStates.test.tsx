import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AnnouncerStrip } from '../../components/common/AnnouncerStrip';
import { resetClock, setClock } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { PROBE_DELAYS_MS, resetConnection, useConnectionStore } from '../../stores/ConnectionStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { useUserStore } from '../../stores/UserStore';
import { answer, mockAdapter, offlineAnswer } from '../../test/apiAdapter';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import { sportCatalogDto } from '../../test/catalogueFixture';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, startParentSession } from '../../test/sessions';
import { DESIGN_MEASURES, MIA, TODAY } from '../scorecard/__fixtures__/designStates';
import { EntrySlipHost } from '../scorecard/EntrySlipHost';
import { resetEntrySlip } from '../scorecard/entrySlipStore';
import { pendingStorageKey, resetPendingStamps, usePendingStampsStore } from '../scorecard/pendingStampsStore';
import { PendingStampsSync } from '../scorecard/PendingStampsSync';
import { ScorecardPage } from '../scorecard/ScorecardPage';

import { useSessionExpiryStore } from './sessionExpiry';
import { SharedStates } from './SharedStates';

// G6-C7 with the real stores, the real signed-in source and a backend mocked at the HTTP adapter, so every call goes
// through RestService's interceptors: the offline banner (and how it sits with G1's save bar and queue), the stores'
// retry when the connection is back, the session-expired dialog, and a 500 that keeps the last results.

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div>EvaluationDashboard</div> }));

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where" data-path={pathname} data-search={search} />;
}

function Frame({ children, at = '/scorecard' }: { children: ReactNode; at?: string }) {
  const [pathname, search] = at.split('?');
  return (
    <I18nextProvider i18n={i18nForTests}>
      <SnackbarProvider>
        <MemoryRouter initialEntries={[{ pathname, search: search ? `?${search}` : '' }]}>
          <AnnouncerStrip />
          <PendingStampsSync />
          <Routes>
            <Route path="/scorecard" element={children} />
            <Route path="/sign-in" element={<p>Sign-in page</p>} />
          </Routes>
          <EntrySlipHost />
          <SharedStates />
          <Where />
        </MemoryRouter>
      </SnackbarProvider>
    </I18nextProvider>
  );
}

type Mode = 'up' | 'down' | '401' | '500';
const net = { save: 'up' as Mode, evaluate: 'up' as Mode };
let saved: string | null = null;
let saves: Record<string, unknown>[] = [];
let probeUp = false;

const fail = (mode: Mode) => {
  if (mode === 'down') throw offlineAnswer();
  if (mode === '401') throw answer(401, { errorCode: 'Unauthorized', detail: 'Unauthorized' });
  if (mode === '500') throw answer(500, { errorCode: 'InternalError', errorMessage: 'System.InvalidOperationException: boom', detail: 'stack…' });
};

async function signedIn() {
  saved = null;
  saves = [];
  const mock = mockAdapter({
    'core/getSportCatalog': () => sportCatalogDto(),
    // After a 401 the app is a guest, whose card is worked out by the stateless evaluation (G6-C3).
    'core/evaluateComputations': () => [],
    'athletes/getAthletes': () => athletesResponse(),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string, saved && b.athleteId === MIA.id
      ? [{ measure: 'height', value: saved, notation: null, measuredOn: TODAY, source: 'Home' }] : []),
    'athletes/evaluateAthlete': (b) => {
      fail(net.evaluate);
      return evaluationResponse(b.athleteId as string);
    },
    'athletes/saveAthleteValues': (b) => {
      fail(net.save);
      saves.push(b);
      const v = (b.values as { measure: string; value: string }[]).find((x) => x.measure === 'height');
      if (v) saved = v.value;
      return valuesResponse(b.athleteId as string, saved ? [{ measure: 'height', value: saved, notation: null, measuredOn: TODAY, source: 'Home' }] : []);
    },
  });
  setAccount('parent');
  await startParentSession();
  useAthleteStore.getState().selectAthlete(MIA.id, 'tab');
  return mock;
}

const banner = () => screen.queryByText(/What you stamp stays on this device\./);
const bar = () => document.querySelector('.sc-savebar') as HTMLElement;
/** The announcer strip's live region (always in the page; empty when it has nothing to say). */
const strip = () => document.querySelector('.vh-strip-live') as HTMLElement;

async function stampHeight(u: ReturnType<typeof userEvent.setup>, value: string) {
  await u.click(await screen.findByRole('button', { name: /^Height, / }));
  const s = screen.getByRole('group', { name: 'Entry slip: Mia, Height' });
  const input = within(s).getByRole('textbox', { name: 'Value in cm' });
  await u.clear(input);
  await u.type(input, value);
  await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
}

let restore: () => void = () => undefined;

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  Object.defineProperty(window.navigator, 'onLine', { configurable: true, get: () => true });
  net.save = 'up';
  net.evaluate = 'up';
  probeUp = false;
  // The probe SharedStates sends while the server can't be reached (fetch, not axios).
  vi.stubGlobal('fetch', vi.fn(() => (probeUp ? Promise.resolve(new Response('', { status: 401 })) : Promise.reject(new TypeError('Failed to fetch')))));
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  resetPendingStamps();
  resetConnection();
  useSessionExpiryStore.setState({ open: false, next: null });
  vi.spyOn(console, 'error').mockImplementation(() => undefined);
});
afterEach(() => {
  cleanup();
  restore();
  resetEntrySlip();
  resetPendingStamps();
  resetConnection();
  resetClock();
  useMeasuresStore.getState().reset();
  useAthleteStore.getState().reset();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('offline banner', () => {
  it('shows on the browser\'s `offline` event and hides on `online`', async () => {
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: /^Height, / });
    expect(banner()).toBeNull();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByText('You’re offline.')).toBeInTheDocument();
    expect(strip()).toHaveTextContent('You’re offline. What you stamp stays on this device.');
    expect(within(strip()).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(banner()).toBeNull();
  });

  it('on a phone it is shorter, and says how many stamps wait', async () => {
    setPhone(true);
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: /^Height, / });
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(strip()).toHaveTextContent('Offline. Stamps stay on this device.');
    expect(banner()).toBeNull();
  });

  it('Retry asks the server now: an answer ends the offline state without waiting for a probe', async () => {
    const u = userEvent.setup();
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: /^Height, / });
    net.save = 'down';
    await stampHeight(u, '150');
    await waitFor(() => expect(banner()).not.toBeNull());
    expect(strip()).toHaveTextContent('1 stamp waiting.');
    net.save = 'up';
    probeUp = true;
    await u.click(within(strip()).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(banner()).toBeNull());
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
  });

  it('a stamp made while offline is kept (one "offline" line: the banner\'s), and saved after the connection is back', async () => {
    const u = userEvent.setup();
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    net.save = 'down';
    act(() => { window.dispatchEvent(new Event('offline')); });
    await stampHeight(u, '150');

    await waitFor(() => expect(bar()).toHaveTextContent('Couldn’t save. The last stamp is kept on this device and nothing is lost.'));
    expect(bar()).not.toHaveTextContent('offline');
    expect(banner()).not.toBeNull();
    expect(screen.getAllByText(/offline/i)).toHaveLength(1);
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toContain('"value":"150"');
    expect(screen.getByRole('button', { name: 'Height, 150 cm, stamped, not saved yet' })).toBeInTheDocument();

    net.save = 'up';
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(banner()).toBeNull();
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
    expect(saves[saves.length - 1]).toEqual({ athleteId: MIA.id, values: [{ measure: 'height', value: '150', notation: null, measuredOn: TODAY }] });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 150 cm, stamped' })).toBeInTheDocument());
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
  });

  it('the server can\'t be reached (no `online` event will come): banner, the stamp kept; the probe finds it back and the stamp is saved', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const u = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    net.save = 'down';
    await stampHeight(u, '150');

    await waitFor(() => expect(banner()).not.toBeNull());
    expect(useConnectionStore.getState()).toEqual({ offline: true, reason: 'network', serverError: null });
    await waitFor(() => expect(bar()).toHaveTextContent('Couldn’t save. The last stamp is kept on this device and nothing is lost.'));

    // Still down at the first probe; up at the second.
    await act(() => vi.advanceTimersByTimeAsync(PROBE_DELAYS_MS[0]));
    expect(banner()).not.toBeNull();
    net.save = 'up';
    probeUp = true;
    await act(() => vi.advanceTimersByTimeAsync(PROBE_DELAYS_MS[1]));
    await waitFor(() => expect(banner()).toBeNull());
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
    expect(saves[saves.length - 1]).toEqual({ athleteId: MIA.id, values: [{ measure: 'height', value: '150', notation: null, measuredOn: TODAY }] });
  });
});

describe('server error', () => {
  it('a 500 on the evaluation after a save: the short message, never the server\'s text, and the last results stay', async () => {
    const u = userEvent.setup();
    restore = (await signedIn()).restore;
    render(<Frame><ScorecardPage /></Frame>);
    const tiles = await screen.findByRole('list', { name: /^Sports ranked for Mia/ });
    const before = within(tiles).getAllByRole('listitem').map((li) => li.textContent);
    net.evaluate = '500';
    await stampHeight(u, '150');

    expect(await screen.findByText('Couldn’t refresh the results.')).toBeInTheDocument();
    expect(strip()).toHaveTextContent('Couldn’t refresh the results. These are the last ones we had.');
    expect(within(strip()).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('InvalidOperationException');
    expect(document.body).not.toHaveTextContent('stack…');
    const after = within(screen.getByRole('list', { name: /^Sports ranked for Mia/ })).getAllByRole('listitem').map((li) => li.textContent);
    expect(after).toEqual(before);
    // The value itself is saved (only the re-evaluation failed): nothing kept on the device, no offline banner.
    expect(saves).toHaveLength(1);
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
    expect(banner()).toBeNull();
  });
});

describe('session expired', () => {
  it('a 401 while signed in: the strip (no dialog), the stamp kept on this device, the app signed out; Sign in → /sign-in?reason=expired&next=<page>', async () => {
    const u = userEvent.setup();
    restore = (await signedIn()).restore;
    render(<Frame at="/scorecard?x=1"><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    net.save = '401';
    await stampHeight(u, '150');

    await waitFor(() => expect(strip()).toHaveTextContent('You’ve been signed out. Sign in to carry on; what you stamped is kept on this device.'));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    await waitFor(() => expect(useUserStore.getState().isSignedIn).toBe(false));
    // G1's queue kept it in the parent's key; only a confirmed sign out clears that.
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toContain('"value":"150"');

    await u.click(within(strip()).getByRole('button', { name: 'Sign in' }));
    expect(screen.getByText('Sign-in page')).toBeInTheDocument();
    expect(screen.getByTestId('where')).toHaveAttribute('data-search', '?reason=expired&next=%2Fscorecard%3Fx%3D1');
    // The sign-in page says its own words; the strip steps aside there.
    expect(strip()).toBeEmptyDOMElement();
  });

  it('says it once for several 401s and leaves the app signed out on the same page; signing in again takes it back', async () => {
    const { restore: r } = await signedIn();
    restore = r;
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: /^Height, / });
    net.evaluate = '401';
    await act(async () => {
      await Promise.allSettled([useAthleteStore.getState().refreshAthlete(MIA.id), useAthleteStore.getState().refreshAthlete(MIA.id)]);
    });
    await waitFor(() => expect(within(strip()).getAllByRole('button', { name: 'Sign in' })).toHaveLength(1));
    expect(useUserStore.getState().isSignedIn).toBe(false);
    expect(screen.getByTestId('where')).toHaveAttribute('data-path', '/scorecard');
    act(() => { useUserStore.setState({ isSignedIn: true, userId: 'parent-a' }); });
    await waitFor(() => expect(useSessionExpiryStore.getState().open).toBe(false));
    expect(strip()).toBeEmptyDOMElement();
  });

  it('not for a guest: a 401 on a guest call shows nothing', async () => {
    const mock = mockAdapter({ 'identity/getUserInfo': () => { throw answer(401); } });
    restore = mock.restore;
    setAccount('guest');
    render(<Frame><p>page</p></Frame>);
    await act(async () => { await useUserStore.getState().refreshUserInfo(); });
    expect(mock.calls).toEqual(['identity/getUserInfo']);
    expect(strip()).toBeEmptyDOMElement();
  });
});
