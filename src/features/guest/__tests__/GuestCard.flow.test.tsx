// The guest card end to end inside the real routes: the welcome sheet, Event S from the card, Add another child,
// Clear card with Undo, Growth with its samples. Backend answers are mocked; nothing here is production data.
import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import MainRoutes from '../../../components/MainRoutes';
import { resetClock, setClock } from '../../../domain/clock';
import { useGuestCardStore } from '../../../stores/GuestCardStore';
import { mockCommands } from '../../../test/apiMock';
import { evaluateComputationsHandler, resetGuest } from '../../../test/guestFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount } from '../../../test/sessions';
import { AppShell } from '../../shell/AppShell';
import { closeSessionExpired, useSessionExpiryStore } from '../../states/sessionExpiry';
import { closeAccountPrompt } from '../accountPrompt';
import { closeWelcomeSheet } from '../welcomeStore';

vi.mock('../../../components/account/SignInForm', () => ({ SignInForm: () => <div>SignIn</div> }));
vi.mock('../../../components/account/SignUpForm', () => ({ SignUpForm: () => <div>SignUp</div> }));
vi.mock('../../../pages/SignPage', () => ({ SignPage: ({ children }: { children: unknown }) => <>{children}</> }));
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

function renderAt(path: string) {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <AppShell notifications={{ items: [], unread: 0, status: 'idle', open: false, setOpen: () => undefined, markAllRead: () => undefined, onItem: () => undefined } as never}>
          <MainRoutes />
        </AppShell>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const sheet = () => screen.getByRole('dialog', { name: 'Who are you measuring?' });

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  setAccount('guest');
  resetGuest();
  closeWelcomeSheet();
  closeAccountPrompt();
  mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
});
afterEach(() => { cleanup(); resetClock(); });

async function answer(user: ReturnType<typeof userEvent.setup>, name = 'Mia', month = 'March', year = '2015', gender = 'Girl') {
  const s = within(sheet());
  await user.type(s.getByRole('textbox', { name: 'First name or nickname' }), name);
  await user.selectOptions(s.getByRole('combobox', { name: 'Birth month' }), month);
  await user.selectOptions(s.getByRole('combobox', { name: 'Birth year' }), year);
  await user.click(s.getByRole('button', { name: gender }));
}

describe('the welcome sheet', () => {
  it('opens by itself on the first visit to the scorecard; "Start the card" stays off until all three are answered', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    expect(await screen.findByRole('dialog', { name: 'Who are you measuring?' })).toBeInTheDocument();
    const start = within(sheet()).getByRole('button', { name: 'Start the card' });
    expect(start).toBeDisabled();
    await answer(user);
    expect(within(sheet()).getByText('Age 11 today. It fills the Age box.')).toBeInTheDocument();
    expect(start).toBeEnabled();
  });

  it('Start the card saves the three answers on this device and Event S reads "From Mia’s card"', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await screen.findByRole('dialog', { name: 'Who are you measuring?' });
    await answer(user);
    await user.click(within(sheet()).getByRole('button', { name: 'Start the card' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Who are you measuring?' })).toBeNull());
    expect(useGuestCardStore.getState()).toMatchObject({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female', welcomeSeen: true });
    expect(await screen.findByRole('heading', { level: 1, name: 'Mia’s tryout scorecard' })).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'Sign-in · From Mia’s card' })).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('Mia, 11')).toBeInTheDocument();
  });

  it('a birth month outside the age range is refused with the range, and nothing is saved', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await screen.findByRole('dialog', { name: 'Who are you measuring?' });
    await answer(user, 'Zed', 'January', '2024', 'Boy');
    expect(within(sheet()).getByRole('alert')).toHaveTextContent('Be Sport Smart covers ages 5 to 18.');
    expect(within(sheet()).getByRole('button', { name: 'Start the card' })).toBeDisabled();
  });

  it('Skip leaves the card empty, never opens again by itself, and Event S says it waits; "Who are you measuring?" opens it again', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await screen.findByRole('dialog', { name: 'Who are you measuring?' });
    await user.click(within(sheet()).getByRole('button', { name: 'Skip' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Who are you measuring?' })).toBeNull());
    expect(useGuestCardStore.getState()).toMatchObject({ name: null, welcomeSeen: true });
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
    const again = await screen.findByRole('button', { name: 'Who are you measuring?' });
    await user.click(again);
    expect(await screen.findByRole('dialog', { name: 'Who are you measuring?' })).toBeInTheDocument();
    expect(within(sheet()).getByRole('button', { name: 'Save' })).toBeDisabled();
  });

  it('Escape closes the first-visit sheet like Skip; focus starts in the name field', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await screen.findByRole('dialog', { name: 'Who are you measuring?' });
    expect(within(sheet()).getByRole('textbox', { name: 'First name or nickname' })).toHaveFocus();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Who are you measuring?' })).toBeNull());
    expect(useGuestCardStore.getState().welcomeSeen).toBe(true);
  });

  it('a parent whose session just ran out (the signed-out strip is up) is not asked who the card is for', async () => {
    useSessionExpiryStore.setState({ open: true, next: '/scorecard' });
    try {
      renderAt('/scorecard');
      await screen.findByRole('heading', { level: 1, name: 'Your tryout scorecard' });
      expect(screen.queryByRole('dialog', { name: 'Who are you measuring?' })).toBeNull();
    } finally {
      closeSessionExpired();
    }
  });

  it('on a phone it is a bottom sheet with the same answers', async () => {
    setPhone(true);
    const user = userEvent.setup();
    renderAt('/scorecard');
    await screen.findByRole('dialog', { name: 'Who are you measuring?' });
    await answer(user);
    await user.click(within(sheet()).getByRole('button', { name: 'Start the card' }));
    await waitFor(() => expect(useGuestCardStore.getState().name).toBe('Mia'));
  });
});

describe('the card after it started', () => {
  beforeEach(() => resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true));

  it('"Edit" on Event S opens the sheet with the card\'s answers, and Save changes them', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const s = within(await screen.findByRole('dialog', { name: 'Who are you measuring?' }));
    expect(s.getByRole('textbox', { name: 'First name or nickname' })).toHaveValue('Mia');
    expect(s.getByRole('combobox', { name: 'Birth year' })).toHaveValue('2015');
    await user.clear(s.getByRole('textbox', { name: 'First name or nickname' }));
    await user.type(s.getByRole('textbox', { name: 'First name or nickname' }), 'Mimi');
    await user.click(s.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(useGuestCardStore.getState().name).toBe('Mimi'));
    expect(await screen.findByRole('heading', { level: 1, name: 'Mimi’s tryout scorecard' })).toBeInTheDocument();
  });

  it('"Add another child" asks for an account: it goes to Create free account with the intent, no name in the address', async () => {
    const user = userEvent.setup();
    renderAt('/scorecard');
    await user.click((await screen.findAllByRole('button', { name: 'Add another child' }))[0]);
    // G6-C4: the account prompt explains why, then Create free account goes on.
    const prompt = await screen.findByRole('dialog', { name: 'Create a free account to add another child.' });
    await user.click(within(prompt).getByRole('button', { name: 'Create free account' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', '/sign-up'));
    expect(screen.getByTestId('location')).toHaveAttribute('data-search', '?next=%2Ffamily&intent=add-athlete');
    expect(screen.getByTestId('location').getAttribute('data-search')).not.toContain('Mia');
  });

  it('"Clear card" empties it and offers Undo, which puts every value back', async () => {
    const user = userEvent.setup();
    useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
    renderAt('/scorecard');
    expect(await screen.findByText('Kept on this device')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear card' }));
    expect(useGuestCardStore.getState().hasCard()).toBe(false);
    expect(await screen.findByText('Card cleared')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(useGuestCardStore.getState()).toMatchObject({ name: 'Mia', values: { height: { value: '148' } } });
    await waitFor(() => expect(screen.queryByText('Card cleared')).toBeNull());
  });

  it('Undo disappears by itself after 8 seconds', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      renderAt('/scorecard');
      const clear = await screen.findByRole('button', { name: 'Clear card' });
      await act(async () => { clear.click(); });
      expect(screen.getByText('Card cleared')).toBeInTheDocument();
      await act(async () => { vi.advanceTimersByTime(8100); });
      expect(screen.queryByText('Card cleared')).toBeNull();
    } finally {
      vi.useRealTimers();
    }
  });

  it('the guest\'s Sign in link comes back to the page the guest is on', async () => {
    renderAt('/standings');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2Fstandings');
  });
});

describe('Growth for a guest', () => {
  it('without a birth month it asks who the card is for, and "Tell us who" opens the sheet', async () => {
    resetGuest(undefined, true);
    const user = userEvent.setup();
    renderAt('/growth');
    expect(await screen.findByRole('heading', { name: 'Who is this growth for?' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Tell us who' }));
    expect(await screen.findByRole('dialog', { name: 'Who are you measuring?' })).toBeInTheDocument();
  });

  it('the projected height is real; BMI, projected BMI and velocity are samples; there is a "Keep this number" card', async () => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    useGuestCardStore.getState().setValue('height', '148', '2026-12-01');
    const user = userEvent.setup();
    renderAt('/growth');
    const hero = await screen.findByTestId('growth-height-at-18');
    expect(hero).toHaveTextContent('about165cm');
    expect(within(hero).getByText('Estimate')).toBeInTheDocument();
    for (const id of ['growth-bmi-today', 'growth-bmi-at-18', 'growth-velocity']) {
      expect(within(screen.getByTestId(id)).getByText('Sample')).toBeInTheDocument();
    }
    expect(screen.queryByRole('button', { name: 'Add weight' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Create free account' }));
    const prompt = await screen.findByRole('dialog', { name: 'Create a free account to see every growth number.' });
    await user.click(within(prompt).getByRole('button', { name: 'Create free account' }));
    await waitFor(() => expect(screen.getByTestId('location')).toHaveAttribute('data-path', '/sign-up'));
    expect(screen.getByTestId('location')).toHaveAttribute('data-search', '?next=%2Fgrowth&intent=growth');
  });

  it('with no height yet the projected height is a sample too, never an empty headline', async () => {
    resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }, true);
    renderAt('/growth');
    const hero = await screen.findByTestId('growth-height-at-18');
    expect(within(hero).getByText('Sample')).toBeInTheDocument();
  });
});
