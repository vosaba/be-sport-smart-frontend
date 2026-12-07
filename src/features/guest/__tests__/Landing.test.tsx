// The guest landing, the account prompt and the "Keep your card" card (G6-C4). Backend answers are mocked; only the
// made-up child "Mia" is used.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainRoutes from '../../../components/MainRoutes';
import { resetClock, setClock } from '../../../domain/clock';
import { LandingPage } from '../../../pages/LandingPage';
import { useGuestCardStore } from '../../../stores/GuestCardStore';
import { mockCommands } from '../../../test/apiMock';
import { evaluateComputationsHandler, resetGuest } from '../../../test/guestFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount } from '../../../test/sessions';
import { AppShell } from '../../shell/AppShell';
import { closeAccountPrompt, openAccountPrompt } from '../accountPrompt';
import { dismissClearedCard } from '../clearCard';
import { useKeepCardStore } from '../keepCard';
import { closeWelcomeSheet } from '../welcomeStore';

vi.mock('../../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));

function Probe() {
  const l = useLocation();
  return <output data-testid="location" data-path={l.pathname} data-search={l.search} />;
}

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

const bell = { items: [], unread: 0, status: 'idle', open: false, setOpen: () => undefined, markAllRead: () => undefined, onItem: () => undefined } as never;

function renderApp(path: string) {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="*" element={<AppShell notifications={bell}><MainRoutes /></AppShell>} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const at = () => screen.getByTestId('location');

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  setAccount('guest');
  resetGuest();
  useKeepCardStore.getState().reset();
  closeWelcomeSheet();
  closeAccountPrompt();
  dismissClearedCard();
  mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
});
afterEach(() => { cleanup(); resetClock(); });

describe('the landing', () => {
  it('says the promise, offers one start button, and says "no account needed"', async () => {
    renderApp('/');
    expect(await screen.findByRole('heading', { level: 1, name: 'There’s a sport with your name on it.' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start a free scorecard' })).toBeInTheDocument();
    expect(screen.getByText('No account needed.')).toBeInTheDocument();
    // The count comes from the catalogue, never from the page.
    await waitFor(() => expect(screen.getByText(/ranks 33 sports by how well they fit/)).toBeInTheDocument());
    expect(screen.getByRole('heading', { level: 3, name: 'Fill the card' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Watch the standings' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 3, name: 'Sharpen at Combine Day' })).toBeInTheDocument();
    expect(screen.getByText('For families')).toBeInTheDocument();
  });

  it('has its own bar: How it works, Combine Day, Sign in, Create free account (no athlete tabs, no bell)', async () => {
    renderApp('/');
    const bar = within(await screen.findByRole('banner'));
    expect(bar.getByRole('link', { name: 'How it works' })).toHaveAttribute('href', '#how');
    expect(bar.getByRole('link', { name: 'Combine Day' })).toHaveAttribute('href', '/combine-day');
    expect(bar.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(bar.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up');
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
    expect(screen.getByRole('link', { name: 'Be Sport Smart' })).toHaveAttribute('href', '/');
  });

  it('the data line says what happens to a child\'s data and links to /privacy; the footer has Terms and Privacy', async () => {
    renderApp('/');
    expect(await screen.findByText(/Your child’s card stays on this device until you create a free account\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How we handle children’s data' })).toHaveAttribute('href', '/privacy');
    const foot = within(screen.getByRole('contentinfo'));
    expect(foot.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(foot.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
    expect(screen.getAllByText('placeholder text').length).toBeGreaterThan(0);
  });

  it('"Start a free scorecard" opens the scorecard with the welcome sheet over it', async () => {
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Start a free scorecard' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/scorecard'));
    expect(await screen.findByRole('dialog', { name: 'Who are you measuring?' })).toBeInTheDocument();
  });

  it('after the sheet was skipped once and the card is empty, Start asks again', async () => {
    useGuestCardStore.getState().skipWelcome();
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Start a free scorecard' }));
    expect(await screen.findByRole('dialog', { name: 'Who are you measuring?' })).toBeInTheDocument();
  });

  it('a returning guest sees "Continue Mia\'s card" with the boxes kept on this device, and a quiet Start over', async () => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
    useGuestCardStore.getState().setValue('weight', '38', '2026-12-01');
    const user = userEvent.setup();
    renderApp('/');
    expect(await screen.findByText('Welcome back')).toBeInTheDocument();
    expect(screen.getByText('Mia’s card')).toBeInTheDocument();
    expect(screen.getByText('2 boxes filled · kept on this device')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Start a free scorecard' })).toBeNull();
    // The data line is still there.
    expect(screen.getByRole('link', { name: 'How we handle children’s data' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Continue Mia’s card' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/scorecard'));
    expect(useGuestCardStore.getState().name).toBe('Mia');
  });

  it('Start over asks first; the card is cleared only after the confirm, with Undo, and the start card is the new-visitor one', async () => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
    const user = userEvent.setup();
    renderApp('/');
    await user.click(await screen.findByRole('button', { name: 'Start over' }));
    const confirm = await screen.findByRole('dialog', { name: 'Start over?' });
    await user.click(within(confirm).getByRole('button', { name: 'Keep the card' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useGuestCardStore.getState().name).toBe('Mia');

    await user.click(screen.getByRole('button', { name: 'Start over' }));
    await user.click(within(await screen.findByRole('dialog', { name: 'Start over?' })).getByRole('button', { name: 'Clear card' }));
    expect(await screen.findByRole('button', { name: 'Start a free scorecard' })).toBeInTheDocument();
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(useGuestCardStore.getState().name).toBe('Mia');
    expect(await screen.findByRole('button', { name: 'Continue Mia’s card' })).toBeInTheDocument();
  });

  it('on a phone: logo and Sign in only; the same start card, steps and data line', async () => {
    setPhone(true);
    renderApp('/');
    const bar = within(await screen.findByRole('banner'));
    expect(bar.getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start a free scorecard' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'How we handle children’s data' })).toBeInTheDocument();
  });
});

describe('the account prompt', () => {
  const cases = [
    ['add-athlete', 'Create a free account to add another child.', '/family', 'Mia’s card comes with you.'],
    ['combine-day', 'Create a free account to request Combine Day.', '/combine-day', 'Your card comes with you.'],
    ['growth', 'Create a free account to see every growth number.', '/growth', 'Mia’s card comes with you: BMI, projected BMI and growth velocity fill in from it.'],
  ] as const;

  beforeEach(() => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    for (const [m, v] of [['height', '148'], ['weight', '38'], ['wing_span', '151'], ['long_jump', '162']]) useGuestCardStore.getState().setValue(m, v, '2026-12-01');
  });

  it.each(cases)('%s: says why, keeps the card, Create free account goes to /sign-up with next and intent (no name)', async (intent, title, next, text) => {
    const user = userEvent.setup();
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    act(() => openAccountPrompt(intent));
    const dialog = await screen.findByRole('dialog', { name: title });
    expect(within(dialog).getByText(text)).toBeInTheDocument();
    expect(within(dialog).getByText('Everything on the card so far stays: 4 boxes filled. It becomes your first athlete.')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Create free account' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/sign-up'));
    expect(at()).toHaveAttribute('data-search', `?next=${encodeURIComponent(next)}&intent=${intent}`);
    expect(at().getAttribute('data-search')).not.toContain('Mia');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(useGuestCardStore.getState().name).toBe('Mia');
  });

  it('the Combine Day gate, with a stub caller (G5-C8 comes later): Create free account → /sign-up?next=/combine-day&intent=combine-day', async () => {
    const user = userEvent.setup();
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    // G5-C8's step 1 will call exactly this.
    act(() => openAccountPrompt('combine-day'));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Create free account' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-search', '?next=%2Fcombine-day&intent=combine-day'));
  });

  it('Sign in goes to /sign-in with the same next and intent', async () => {
    const user = userEvent.setup();
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    act(() => openAccountPrompt('growth'));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Sign in' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/sign-in'));
    expect(at()).toHaveAttribute('data-search', '?next=%2Fgrowth&intent=growth');
  });

  it('Not now, ✕ and Escape close it where the guest is; the card stays', async () => {
    const user = userEvent.setup();
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    act(() => openAccountPrompt('add-athlete'));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(at()).toHaveAttribute('data-path', '/standings');

    act(() => openAccountPrompt('add-athlete'));
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());

    act(() => openAccountPrompt('add-athlete'));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(useGuestCardStore.getState().name).toBe('Mia');
  });

  it('without a name it speaks of "your card", and with no card the "stays" line is left out', async () => {
    resetGuest(undefined, true);
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    act(() => openAccountPrompt('add-athlete'));
    const dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText('Your card comes with you.')).toBeInTheDocument();
    expect(within(dialog).queryByText(/Everything on the card so far stays/)).toBeNull();
  });

  it('on a phone it is a bottom sheet with the same buttons', async () => {
    setPhone(true);
    const user = userEvent.setup();
    renderApp('/standings');
    await screen.findByRole('heading', { level: 1 });
    act(() => openAccountPrompt('combine-day'));
    const sheet = await screen.findByRole('dialog', { name: 'Create a free account to request Combine Day.' });
    for (const name of ['Create free account', 'Sign in', 'Not now']) expect(within(sheet).getByRole('button', { name })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Not now' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });
});

describe('"Keep your card"', () => {
  const stamp = (n: number) => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    [['height', '148'], ['weight', '38'], ['wing_span', '151'], ['long_jump', '162']].slice(0, n).forEach(([m, v]) => useGuestCardStore.getState().setValue(m, v, '2026-12-01'));
  };

  it('is not there before the third stamped box', async () => {
    stamp(2);
    renderApp('/scorecard');
    await screen.findByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' });
    expect(screen.queryByTestId('keep-card')).toBeNull();
  });

  it('appears after three boxes, beside the growth line: "Keep Mia\'s card" with Create free account', async () => {
    stamp(3);
    const user = userEvent.setup();
    renderApp('/scorecard');
    const keep = await screen.findByTestId('keep-card');
    expect(within(keep).getByText('Keep Mia’s card')).toBeInTheDocument();
    expect(within(keep).getByText('Create a free account. Nothing typed is lost.')).toBeInTheDocument();
    await user.click(within(keep).getByRole('link', { name: 'Create free account' }));
    await waitFor(() => expect(at()).toHaveAttribute('data-path', '/sign-up'));
    expect(at()).toHaveAttribute('data-search', '?next=%2Fscorecard');
  });

  it('is dismissible, and stays dismissed on this device', async () => {
    stamp(4);
    const user = userEvent.setup();
    const view = renderApp('/scorecard');
    await user.click(within(await screen.findByTestId('keep-card')).getByRole('button', { name: 'Not now' }));
    expect(screen.queryByTestId('keep-card')).toBeNull();
    expect(JSON.parse(localStorage.getItem('bss.guestKeep.v1') as string).state.dismissed).toBe(true);
    view.unmount();
    renderApp('/scorecard');
    await screen.findByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' });
    expect(screen.queryByTestId('keep-card')).toBeNull();
  });
});
