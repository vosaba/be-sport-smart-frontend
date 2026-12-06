import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainRoutes from '../../components/MainRoutes';
import { resetClock, setClock } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { mockCommands } from '../../test/apiMock';
import { athletesResponse, evaluationResponse, valuesResponse } from '../../test/athleteFixtures';
import i18nForTests from '../../test/i18nForTests';
import { setAccount } from '../../test/sessions';
import { DESIGN_MEASURES } from '../scorecard/__fixtures__/designStates';
import { openEntrySlip, resetEntrySlip, useEntrySlipStore } from '../scorecard/entrySlipStore';
import { resetPendingStamps } from '../scorecard/pendingStampsStore';

import { AppShell } from './AppShell';

// G1-C6 in the real shell: switching athlete closes an open slip, whoever switched, and the toast says so on a
// second line, a tab click too; "Right child?" → "No, switch athlete" puts focus on the tab row.

vi.mock('../../i18', () => import('../../test/i18nForTests'));
vi.mock('../../pages/EvaluationDashboard', () => ({ default: () => <div>EvaluationDashboard</div> }));
vi.mock('../../pages/SportManager', () => ({ default: () => <div>SportScoreData</div> }));
vi.mock('../../components/account/CuteAvatar', () => ({ CuteAvatar: () => <span>avatar</span> }));
vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderShell(path = '/scorecard') {
  mockCommands({
    'athletes/getAthletes': () => athletesResponse(),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
    'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  });
  setAccount('parent');
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell><MainRoutes /></AppShell>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const user = () => userEvent.setup();
const toast = () => (screen.queryByText(/^Now showing/)?.closest('[role="status"]') ?? null) as HTMLElement | null;
const title = (name: string) => screen.findByRole('heading', { level: 1, name: `${name}’s tryout scorecard` });

async function openMiaHeight() {
  await title('Mia');
  fireEvent.click(await screen.findByRole('button', { name: 'Height, 148 cm, stamped' }));
  return screen.findByRole('group', { name: 'Entry slip: Mia, Height' });
}

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  useMeasuresStore.setState({ status: 'ready', measures: DESIGN_MEASURES, error: null });
  // Mia is the one remembered for this parent (family order is Leo, Mia, Ava).
  localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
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

describe('switching closes the slip', () => {
  it('a tab click with Mia’s slip open: the slip closes, nothing saved, and the toast reads both lines', async () => {
    renderShell();
    const u = user();
    await openMiaHeight();
    let promise: Promise<{ saved: boolean }> = Promise.resolve({ saved: true });
    act(() => { promise = openEntrySlip({ athleteId: 'mia-id', measure: 'height' }); });
    await u.type(screen.getByRole('textbox', { name: 'Value in cm' }), '150');
    await u.click(screen.getByRole('link', { name: 'Leo, 14' }));
    await expect(promise).resolves.toEqual({ saved: false });
    expect(useEntrySlipStore.getState().open).toBeNull();
    expect(screen.queryByRole('group', { name: /^Entry slip:/ })).toBeNull();
    await title('Leo');
    const t = toast();
    expect(t).not.toBeNull();
    expect(t).toHaveTextContent('Now showing Leo');
    expect(t).toHaveTextContent('Mia’s open slip was closed. Nothing was stamped.');
  });

  it('a tab click without a slip: no toast', async () => {
    renderShell();
    await title('Mia');
    fireEvent.click(screen.getByRole('link', { name: 'Leo, 14' }));
    await title('Leo');
    expect(toast()).toBeNull();
  });

  it('a link switch without a slip: only "Now showing Leo"', async () => {
    renderShell();
    await title('Mia');
    act(() => { useAthleteStore.getState().selectAthlete('leo-id', 'link'); });
    await waitFor(() => expect(toast()).toHaveTextContent(/^Now showing Leo$/));
  });

  it('openEntrySlip for Leo while Mia’s slip is open: Mia’s closes, Leo’s opens, the toast says both', async () => {
    renderShell();
    await openMiaHeight();
    act(() => { void openEntrySlip({ athleteId: 'leo-id', measure: 'weight' }); });
    expect(await screen.findByRole('group', { name: 'Entry slip: Leo, Weight' })).toBeInTheDocument();
    expect(toast()).toHaveTextContent('Now showing Leo');
    expect(toast()).toHaveTextContent('Mia’s open slip was closed. Nothing was stamped.');
  });

  it('phone: an avatar tap with the sheet open closes it; both lines', async () => {
    setPhone(true);
    renderShell();
    await title('Mia');
    fireEvent.click(await screen.findByRole('button', { name: /^Height, / }));
    expect(await screen.findByRole('dialog', { name: 'Entry slip: Mia, Height' })).toBeInTheDocument();
    act(() => { useAthleteStore.getState().selectAthlete('leo-id', 'avatar'); });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Entry slip: Mia, Height' })).toBeNull());
    await waitFor(() => expect(toast()).toHaveTextContent('Mia’s open slip was closed. Nothing was stamped.'));
  });
});

describe('"Right child?" in the shell', () => {
  it('"No, switch athlete" closes the slip and puts focus on the first other athlete’s tab', async () => {
    renderShell();
    const u = user();
    const s = await openMiaHeight();
    await u.type(within(s).getByRole('textbox', { name: 'Value in cm' }), '136');
    await u.click(within(s).getByRole('button', { name: 'Stamp it' }));
    await u.click(await within(s).findByRole('button', { name: 'No, switch athlete' }));
    await waitFor(() => expect(screen.getByRole('link', { name: 'Leo, 14' })).toHaveFocus());
    expect(screen.queryByRole('group', { name: /^Entry slip:/ })).toBeNull();
    // Nothing switched yet: the parent picks the athlete.
    expect(useAthleteStore.getState().selectedAthleteId).toBe('mia-id');
  });

  it('phone: focus goes to the first avatar', async () => {
    setPhone(true);
    renderShell();
    const u = user();
    await title('Mia');
    await u.click(await screen.findByRole('button', { name: /^Height, / }));
    const sheet = await screen.findByRole('dialog', { name: 'Entry slip: Mia, Height' });
    await u.type(within(sheet).getByRole('textbox', { name: 'Value in cm' }), '136');
    await u.click(within(sheet).getByRole('button', { name: 'Stamp it' }));
    await u.click(await within(sheet).findByRole('button', { name: 'No, switch athlete' }));
    await waitFor(() => expect(screen.getByRole('button', { name: 'Switch to Leo' })).toHaveFocus());
  });
});
