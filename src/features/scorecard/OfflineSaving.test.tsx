import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SnackbarProvider } from 'notistack';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { saveError } from '../../api/errors';
import type { AthleteSource, SaveError } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { AthleteSourceProvider } from '../../stores/athleteSource';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { useUserStore } from '../../stores/UserStore';
import { bodiesFor, httpError, mockCommands, networkError } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';
import { makeAthleteSource } from '../../test/makeAthleteSource';
import { setAccount, startParentSession } from '../../test/sessions';

import { DESIGN_MEASURES, MIA, MIA_LATEST, results, TODAY } from './__fixtures__/designStates';
import { EntrySlipHost } from './EntrySlipHost';
import { openEntrySlip, resetEntrySlip } from './entrySlipStore';
import { MEASURE } from './events';
import { bindPendingStamps, pendingStorageKey, resetPendingStamps, usePendingStampCount, usePendingStampsStore } from './pendingStampsStore';
import { PendingStampsSync } from './PendingStampsSync';
import { ScorecardPage } from './ScorecardPage';

// G1-C6: stamps kept on this device when a save fails, the red save bar per kind, the pending look, Retry, the
// `online` event, app start and sign-in. A mocked source for the per-kind behaviour of the slip; the real signed-in
// source with a mocked API for the seam with B3b's HTTP → SaveError mapping. Fixed clock (5 Dec 2026).

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div>EvaluationDashboard</div> }));
vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Frame({ src, children }: { src?: AthleteSource; children: ReactNode }) {
  const inner = <><PendingStampsSync />{children}<EntrySlipHost /></>;
  return (
    <I18nextProvider i18n={i18nForTests}>
      <SnackbarProvider>
        <MemoryRouter initialEntries={['/scorecard']}>
          <Routes>
            <Route path="/scorecard" element={src ? <AthleteSourceProvider source={src}>{inner}</AthleteSourceProvider> : inner} />
            <Route path="/sign-in" element={<p>Sign-in page</p>} />
          </Routes>
        </MemoryRouter>
      </SnackbarProvider>
    </I18nextProvider>
  );
}

const rejecting = (error: SaveError, over: Partial<AthleteSource> = {}) => makeAthleteSource({
  athleteId: MIA.id, athlete: MIA, latest: MIA_LATEST, results: results(),
  save: vi.fn(() => Promise.reject(error)),
  ...over,
});

const user = () => userEvent.setup();
const bar = () => document.querySelector('.sc-savebar') as HTMLElement;

async function stampHeight(u: ReturnType<typeof user>, value: string) {
  await u.click(screen.getByRole('button', { name: /^Height, / }));
  const s = screen.getByRole('group', { name: 'Entry slip: Mia, Height' });
  const input = within(s).getByRole('textbox', { name: 'Value in cm' });
  await u.clear(input);
  await u.type(input, value);
  await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
}

async function stampWeight(u: ReturnType<typeof user>, value: string) {
  await u.click(screen.getByRole('button', { name: /^Weight, / }));
  const s = screen.getByRole('group', { name: 'Entry slip: Mia, Weight' });
  const input = within(s).getByRole('textbox', { name: 'Value in kg' });
  await u.clear(input);
  await u.type(input, value);
  await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
}

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  resetPendingStamps();
});
afterEach(() => {
  cleanup();
  resetEntrySlip();
  resetPendingStamps();
  resetClock();
  useMeasuresStore.getState().reset();
  useAthleteStore.getState().reset();
  vi.restoreAllMocks();
});

describe('a mocked signed-in source, per SaveError kind', () => {
  beforeEach(() => setAccount('parent'));

  it('offline: the slip closes, the stamp is kept with its value and the pending look, the bar shows the offline copy', async () => {
    const u = user();
    const src = rejecting(saveError('offline'));
    render(<Frame src={src}><ScorecardPage /></Frame>);
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { promise = openEntrySlip({ athleteId: MIA.id, measure: MEASURE.height }); });
    const s = screen.getByRole('group', { name: 'Entry slip: Mia, Height' });
    await u.type(within(s).getByRole('textbox', { name: 'Value in cm' }), '150');
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    await expect(promise).resolves.toEqual({ saved: false, queued: true });

    const box = await screen.findByRole('button', { name: 'Height, 150 cm, stamped, not saved yet' });
    expect(box).toHaveClass('sc-box--pending');
    expect(within(box).getByText('Not saved yet')).toBeInTheDocument();
    expect(bar()).toHaveAttribute('role', 'alert');
    expect(bar()).toHaveTextContent('Couldn’t save. You look offline. The last stamp is kept on this device and nothing is lost.');
    expect(within(bar()).getByRole('button', { name: 'Retry' })).toBeInTheDocument();

    await stampWeight(u, '39');
    await waitFor(() => expect(bar()).toHaveTextContent('Couldn’t save. You look offline. The last 2 stamps are kept on this device and nothing is lost.'));
    expect(screen.getByRole('button', { name: 'Weight, 39 kg, stamped, not saved yet' })).toBeInTheDocument();
  });

  it('two stamps of the same box on one day keep one (the newest)', async () => {
    const u = user();
    render(<Frame src={rejecting(saveError('offline'))}><ScorecardPage /></Frame>);
    await stampHeight(u, '150');
    await stampHeight(u, '151');
    await waitFor(() => expect(bar()).toHaveTextContent('The last stamp is kept'));
    expect(usePendingStampsStore.getState().items.map((i) => i.value)).toEqual(['151']);
    expect(screen.getByRole('button', { name: 'Height, 151 cm, stamped, not saved yet' })).toBeInTheDocument();
  });

  it.each([
    ['server', saveError('server'), 'Couldn’t save. The server didn’t answer. The last stamp is kept on this device.', 'Retry'],
    ['rateLimited', saveError('rateLimited', { retryAfterMs: 60_000 }), 'Saving is paused for a moment. The last stamp is kept on this device and saves by itself.', null],
    ['unauthorized', saveError('unauthorized'), 'Couldn’t save. Please sign in again. The last stamp is kept on this device.', 'Sign in'],
  ] as const)('%s: kept, with its bar', async (_k, error, text, button) => {
    const u = user();
    render(<Frame src={rejecting(error)}><ScorecardPage /></Frame>);
    await stampHeight(u, '150');
    await waitFor(() => expect(bar()).toHaveTextContent(text));
    expect(bar()).toHaveAttribute('role', 'alert');
    expect(within(bar()).queryAllByRole('button').map((b) => b.textContent)).toEqual(button ? [button] : []);
    expect(usePendingStampsStore.getState().items).toHaveLength(1);
    expect(screen.queryByRole('group', { name: 'Entry slip: Mia, Height' })).toBeNull();
  });

  it('unauthorized: "Sign in" opens the sign-in page; the count stays', async () => {
    const u = user();
    render(<Frame src={rejecting(saveError('unauthorized'))}><ScorecardPage /><Count /></Frame>);
    await stampHeight(u, '150');
    await u.click(await within(bar()).findByRole('button', { name: 'Sign in' }));
    expect(await screen.findByText('Sign-in page')).toBeInTheDocument();
    expect(usePendingStampsStore.getState().items).toHaveLength(1);
  });

  it.each([
    ['invalid', saveError('invalid', { code: 'ValueInvalid' }), 'That value can’t be saved. Check it and try again.'],
    ['notFound', saveError('notFound'), 'Couldn’t save. Try again.'],
    ['readOnly', saveError('readOnly'), 'Couldn’t save. Try again.'],
  ] as const)('%s: never queued; the slip stays open with its text', async (_k, error, text) => {
    const u = user();
    render(<Frame src={rejecting(error)}><ScorecardPage /></Frame>);
    await stampHeight(u, '150');
    const s = screen.getByRole('group', { name: 'Entry slip: Mia, Height' });
    expect(await within(s).findByRole('alert')).toHaveTextContent(text);
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
    expect(bar()).toHaveTextContent('Stamps save to Mia’s card by themselves.');
  });

  it('a guest source never queues: the slip stays with "Couldn’t save. Try again."', async () => {
    const u = user();
    render(<Frame src={rejecting(saveError('offline'), { kind: 'guest' })}><ScorecardPage /></Frame>);
    await stampHeight(u, '150');
    const s = screen.getByRole('group', { name: 'Entry slip: Mia, Height' });
    expect(await within(s).findByRole('alert')).toHaveTextContent('Couldn’t save. Try again.');
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
  });

  it('phone: the bar wraps under the card with Retry; the line shows the value and the "not saved" mark', async () => {
    setPhone(true);
    const u = user();
    render(<Frame src={rejecting(saveError('offline'))}><ScorecardPage /></Frame>);
    await u.click(screen.getByRole('button', { name: /^Height, / }));
    const sheet = await screen.findByRole('dialog', { name: 'Entry slip: Mia, Height' });
    const input = within(sheet).getByRole('textbox', { name: 'Value in cm' });
    await u.type(input, '150');
    await u.click(within(sheet).getByRole('button', { name: 'Stamp it' }));
    const line = await screen.findByRole('button', { name: 'Height, 150 cm, stamped, not saved yet' });
    expect(line).toHaveClass('sc-line--pending');
    expect(bar()).toHaveTextContent('You look offline.');
    expect(within(bar()).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
  });
});

function Count() {
  const all = usePendingStampCount();
  const mia = usePendingStampCount(MIA.id);
  return <output aria-label="pending">{`${all}/${mia}`}</output>;
}

describe('the real signed-in source with a mocked API (the seam with B3b’s mapping)', () => {
  const net = { mode: 'up' as 'up' | 'down' | '401' | '400' | '500' };
  let saved: string | null = null;

  async function signedIn() {
    saved = null;
    const spy = mockCommands({
      'athletes/getAthletes': () => athletesResponse(),
      'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string, saved && b.athleteId === MIA.id
        ? [{ measure: 'height', value: saved, notation: null, measuredOn: TODAY, source: 'Home' }] : []),
      'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
      'athletes/saveAthleteValues': (b) => {
        if (net.mode === 'down') throw networkError();
        if (net.mode === '401') throw httpError(401);
        if (net.mode === '500') throw httpError(500);
        if (net.mode === '400') throw httpError(400, { errorCode: 'ValueInvalid' });
        const v = (b.values as { measure: string; value: string }[]).find((x) => x.measure === 'height');
        if (v) saved = v.value;
        return valuesResponse(b.athleteId as string, saved ? [{ measure: 'height', value: saved, notation: null, measuredOn: TODAY, source: 'Home' }] : []);
      },
    });
    setAccount('parent');
    await startParentSession();
    useAthleteStore.getState().selectAthlete(MIA.id, 'tab');
    return spy;
  }

  beforeEach(() => { net.mode = 'up'; });

  it('no response → kept and the offline bar; a reload keeps it; Retry against a 401 asks to sign in; after sign-in it is saved', async () => {
    const u = user();
    const spy = await signedIn();
    net.mode = 'down';
    const view = render(<Frame><ScorecardPage /><Count /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await waitFor(() => expect(bar()).toHaveTextContent('Couldn’t save. You look offline. The last stamp is kept on this device and nothing is lost.'));
    expect(screen.getByRole('status', { name: 'pending' })).toHaveTextContent('1/1');
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toContain('"value":"150"');

    // "Reload": everything in memory goes; the stamp comes back from this device.
    view.unmount();
    resetPendingStamps();
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
    net.mode = '401';
    render(<Frame><ScorecardPage /><Count /></Frame>);
    // App start flushes once GetAthletes has answered: the session ran out (401).
    await waitFor(() => expect(bar()).toHaveTextContent('Couldn’t save. Please sign in again. The last stamp is kept on this device.'));
    expect(screen.getByRole('button', { name: 'Height, 150 cm, stamped, not saved yet' })).toBeInTheDocument();
    expect(screen.getByRole('status', { name: 'pending' })).toHaveTextContent('1/1');

    // Signed in again (as UserStore.signIn does): the kept stamp is sent.
    net.mode = 'up';
    act(() => { useUserStore.setState({ loading: true }); });
    act(() => { useUserStore.setState({ loading: false, isSignedIn: true }); });
    await waitFor(() => expect(screen.getByRole('button', { name: 'Height, 150 cm, stamped' })).toBeInTheDocument());
    await waitFor(() => expect(bar()).toHaveTextContent('Saved to Mia’s card · a moment ago'));
    expect(bar()).toHaveAttribute('role', 'status');
    expect(screen.getByRole('status', { name: 'pending' })).toHaveTextContent('0/0');
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
    expect(bodiesFor(spy, 'athletes/saveAthleteValues').slice(-1)[0]).toEqual(
      { athleteId: MIA.id, values: [{ measure: 'height', value: '150', notation: null, measuredOn: TODAY }] },
    );
  });

  it('Retry with a working API saves it and clears the bar', async () => {
    const u = user();
    await signedIn();
    net.mode = '500';
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await waitFor(() => expect(bar()).toHaveTextContent('The server didn’t answer.'));
    net.mode = 'up';
    await u.click(within(bar()).getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(bar()).toHaveTextContent('Saved to Mia’s card'));
    expect(screen.getByRole('button', { name: 'Height, 150 cm, stamped' })).toBeInTheDocument();
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
  });

  it('the browser’s `online` event sends what was kept', async () => {
    const u = user();
    const spy = await signedIn();
    net.mode = 'down';
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await waitFor(() => expect(bar()).toHaveTextContent('You look offline.'));
    net.mode = 'up';
    act(() => { window.dispatchEvent(new Event('online')); });
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
    expect(bodiesFor(spy, 'athletes/saveAthleteValues')).toHaveLength(2);
  });

  it('a kept stamp the server refuses later (400) is dropped with the snackbar "Couldn’t save Height." and the code’s text', async () => {
    const u = user();
    await signedIn();
    net.mode = 'down';
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await waitFor(() => expect(bar()).toHaveTextContent('You look offline.'));
    net.mode = '400';
    await u.click(within(bar()).getByRole('button', { name: 'Retry' }));
    expect(await screen.findByText('Couldn’t save Height. That value can’t be saved. Check it and try again.')).toBeInTheDocument();
    expect(usePendingStampsStore.getState().items).toHaveLength(0);
    expect(screen.getByRole('button', { name: 'Height, 148 cm, stamped' })).toBeInTheDocument();
    expect(bar()).toHaveTextContent('Stamps save to Mia’s card by themselves.');
  });

  it('a direct save that works drops an older kept stamp of the same box and day, and sends the rest', async () => {
    const u = user();
    const spy = await signedIn();
    net.mode = 'down';
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await stampWeight(u, '39');
    await waitFor(() => expect(bar()).toHaveTextContent('The last 2 stamps'));
    net.mode = 'up';
    await stampHeight(u, '151');
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
    const sent = bodiesFor(spy, 'athletes/saveAthleteValues').map((b) => (b.values as { measure: string; value: string }[]).map((v) => `${v.measure}=${v.value}`).join(','));
    expect(sent.slice(-2)).toEqual(['height=151', 'weight=39']);
  });

  it('another parent signing in on this browser never sees or sends these stamps', async () => {
    const u = user();
    await signedIn();
    net.mode = 'down';
    render(<Frame><ScorecardPage /></Frame>);
    await screen.findByRole('button', { name: 'Height, 148 cm, stamped' });
    await stampHeight(u, '150');
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(1));
    act(() => { setAccount('parent', 'parent-b'); });
    await waitFor(() => expect(usePendingStampsStore.getState().items).toHaveLength(0));
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toContain('"value":"150"');
    act(() => bindPendingStamps('parent-a'));
    expect(usePendingStampsStore.getState().items).toHaveLength(1);
  });
});
