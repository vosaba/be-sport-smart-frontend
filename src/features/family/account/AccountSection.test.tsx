import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteView } from '../../../domain/athlete';
import { resetClock, setClock } from '../../../domain/clock';
import { useAccountStore } from '../../../stores/AccountStore';
import type { FamilyResults } from '../../../stores/athleteSource';
import { useUserStore } from '../../../stores/UserStore';
import { bodiesFor, httpError, mockCommands, networkError, type CommandHandler } from '../../../test/apiMock';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount } from '../../../test/sessions';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { useNotificationPreferencesStore } from '../../notifications/notificationPreferencesStore';
import { AVA, LEO, MIA } from '../../scorecard/__fixtures__/designStates';
import { bindPendingStamps, pendingStorageKey, resetPendingStamps, usePendingStampsStore } from '../../scorecard/pendingStampsStore';
import { dismissEditorToast, useAthleteEditorStore } from '../athletes/athleteEditorStore';

import { AccountSection, type AccountLayout } from './AccountSection';

// G4-C7: the account section on Family, against a mocked API (the real AccountService and AccountStore run).
// Clock: 5 Dec 2026.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const fam = vi.hoisted(() => ({ value: null as FamilyResults | null }));
vi.mock('../../../stores/athleteSource', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../stores/athleteSource')>()),
  useFamilyResults: () => fam.value,
}));

const DANA = { email: 'dana@parker.test', displayName: 'Dana Parker', hasPassword: true, isAdmin: false };

function familyOf(athletes: AthleteView[], combineDayOn: string | null = null): FamilyResults {
  return {
    athletes,
    resultsById: {},
    latestById: {},
    summaryById: Object.fromEntries(athletes.map((a, i) => [a.id, {
      valuesCount: 3, notationsCount: 0, sharpness: 20, lastHeightOn: null, openCombineDayRequestOn: i === 1 ? combineDayOn : null,
    }])),
    statusById: {},
    listStatus: 'ready',
    remeasureAfterDays: 90,
    status: 'ready',
  };
}

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} />;
}
const path = () => screen.getByTestId('location').getAttribute('data-path');

let api: ReturnType<typeof mockCommands>;
function mockApi(handlers: Record<string, CommandHandler> = {}) {
  api = mockCommands({
    'identity/getAccount': () => DANA,
    'identity/signOut': () => ({}),
    'notifications/getNotificationPreferences': () => ({ combineDay: { inApp: true, email: true }, measureAgain: { inApp: true, email: false } }),
    ...handlers,
  });
  return api;
}

function renderAccount(layout: AccountLayout = 'family', athletes: AthleteView[] = [LEO, MIA, AVA], combineDayOn: string | null = null) {
  fam.value = familyOf(athletes, combineDayOn);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/family']}>
        <VhThemeProvider>
          <Routes>
            <Route path="/family" element={<AccountSection layout={layout} />} />
            <Route path="*" element={<div data-testid="elsewhere" />} />
          </Routes>
        </VhThemeProvider>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

/** jsdom's Blob has no text(). */
const readBlob = (blob: Blob) => new Promise<string>((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result));
  reader.readAsText(blob);
});

const card = (name: string) => screen.getByRole('region', { name });

beforeEach(() => {
  setClock(() => new Date(2026, 11, 5, 10, 0));
  setPhone(false);
  localStorage.clear();
  resetPendingStamps();
  useAccountStore.getState().reset();
  useNotificationPreferencesStore.getState().reset();
  setAccount('parent');
  dismissEditorToast();
});

afterEach(() => {
  vi.restoreAllMocks();
  resetClock();
  resetPendingStamps();
});

describe('the cards', () => {
  it('renders Profile, Notifications, Privacy & data and Sign out from the account', async () => {
    mockApi();
    renderAccount();
    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toBeVisible();
    const profile = card('Profile');
    expect(await within(profile).findByText('Dana Parker')).toBeInTheDocument();
    expect(within(profile).getByText('dana@parker.test')).toBeInTheDocument();
    expect(within(profile).getByRole('button', { name: 'Edit profile' })).toBeInTheDocument();
    expect(within(profile).getByRole('button', { name: 'Change password' })).toBeInTheDocument();

    const privacy = card('Privacy & data');
    expect(within(privacy).getByText('Everything the cards hold, as one file.')).toBeInTheDocument();
    expect(within(privacy).getByRole('button', { name: 'Download my data' })).toBeInTheDocument();
    expect(within(privacy).getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/privacy');
    expect(within(privacy).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(within(privacy).getByText('placeholder text')).toBeInTheDocument();
    expect(within(privacy).getByRole('button', { name: 'Delete account and all cards' })).toBeEnabled();

    expect(within(card('Sign out')).getByText('Signed in as dana@parker.test on this device.')).toBeInTheDocument();
    expect(within(card('Sign out')).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();

    // Four cards in the grid since G5-C4 wired the Notifications card (README decision 9); it is the second.
    expect(await within(card('Notifications')).findAllByRole('switch')).toHaveLength(4);
    expect([...document.querySelectorAll('.acc-grid > .acc-card')].map((c) => c.querySelector('h3')?.textContent))
      .toEqual(['Profile', 'Notifications', 'Privacy & data', 'Sign out']);
    expect(document.querySelector('.acc-grid')).toHaveClass('acc-grid--four');
  });

  it('no name: the email is the big line, shown once', async () => {
    mockApi({ 'identity/getAccount': () => ({ ...DANA, displayName: null }) });
    renderAccount();
    const big = await within(card('Profile')).findByText('dana@parker.test');
    expect(big).toHaveClass('acc-big');
    expect(within(card('Profile')).getAllByText('dana@parker.test')).toHaveLength(1);
  });

  it('no password (Google or GitHub): the provider line instead of "Change password"', async () => {
    mockApi({ 'identity/getAccount': () => ({ ...DANA, hasPassword: false }) });
    renderAccount();
    expect(await within(card('Profile')).findByText('You sign in with Google or GitHub, so there’s no password to change.')).toBeInTheDocument();
    expect(within(card('Profile')).queryByRole('button', { name: 'Change password' })).toBeNull();
  });

  it('GetAccount failed: a message and Try again, which loads it', async () => {
    let fail = true;
    mockApi({ 'identity/getAccount': () => { if (fail) throw httpError(500); return DANA; } });
    renderAccount();
    expect(await within(card('Profile')).findByText('Couldn’t load your account.')).toBeInTheDocument();
    expect(within(card('Privacy & data')).getByRole('button', { name: 'Delete account and all cards' })).toBeDisabled();
    fail = false;
    await userEvent.click(within(card('Profile')).getByRole('button', { name: 'Try again' }));
    expect(await within(card('Profile')).findByText('Dana Parker')).toBeInTheDocument();
  });

  it('Profile layout: the heading is for screen readers only, and the cards sit two by two', async () => {
    mockApi();
    renderAccount('profile', [MIA]);
    await within(card('Profile')).findByText('Dana Parker');
    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toHaveClass('fam-sr');
    expect(document.querySelector('.acc-grid')).toHaveClass('acc-grid--two');
  });

  it('an admin account gets no admin link here (admin links live in the bar)', async () => {
    mockApi({ 'identity/getAccount': () => ({ ...DANA, isAdmin: true }) });
    useUserStore.setState({ userRoles: ['User', 'Admin'] });
    renderAccount();
    await within(card('Profile')).findByText('Dana Parker');
    expect(screen.queryByRole('link', { name: /sport score data|admin/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /admin/i })).toBeNull();
  });
});

describe('Edit profile', () => {
  it('saves the trimmed name; the card shows what the server answers; focus returns to the button', async () => {
    mockApi({ 'identity/updateProfile': (body) => ({ ...DANA, displayName: String(body.displayName).trim() || null }) });
    renderAccount();
    const user = userEvent.setup();
    const edit = await within(card('Profile')).findByRole('button', { name: 'Edit profile' });
    await user.click(edit);
    const dialog = screen.getByRole('dialog', { name: 'Edit profile' });
    const field = within(dialog).getByLabelText('Your name');
    expect(field).toHaveValue('Dana Parker');
    expect(field).toHaveAttribute('autocomplete', 'name');
    await user.clear(field);
    await user.type(field, '  Dana P.  ');
    await user.click(within(dialog).getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodiesFor(api, 'identity/updateProfile')).toEqual([{ displayName: 'Dana P.' }]);
    expect(within(card('Profile')).getByText('Dana P.')).toBeInTheDocument();
    await waitFor(() => expect(edit).toHaveFocus());
  });

  it('an empty name clears it: the email becomes the big line', async () => {
    mockApi({ 'identity/updateProfile': () => ({ ...DANA, displayName: null }) });
    renderAccount();
    const user = userEvent.setup();
    await user.click(await within(card('Profile')).findByRole('button', { name: 'Edit profile' }));
    await user.clear(screen.getByLabelText('Your name'));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodiesFor(api, 'identity/updateProfile')).toEqual([{ displayName: '' }]);
    expect(within(card('Profile')).getByText('dana@parker.test')).toHaveClass('acc-big');
  });

  it('more than 60 characters: the field says so and Save is off; DisplayNameInvalid from the server shows inline', async () => {
    mockApi({ 'identity/updateProfile': () => { throw httpError(400, { errorCode: 'DisplayNameInvalid', errorData: { maxLength: '60' } }); } });
    renderAccount();
    const user = userEvent.setup();
    await user.click(await within(card('Profile')).findByRole('button', { name: 'Edit profile' }));
    const field = screen.getByLabelText('Your name');
    await user.clear(field);
    await user.type(field, 'x'.repeat(61));
    expect(screen.getByText('A name can be 60 characters at most.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save' })).toBeDisabled();
    await user.clear(field);
    await user.type(field, 'Dana');
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('A name can be 60 characters at most.');
  });

  it('Cancel and Escape close without saving', async () => {
    mockApi();
    renderAccount();
    const user = userEvent.setup();
    await user.click(await within(card('Profile')).findByRole('button', { name: 'Edit profile' }));
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(within(card('Profile')).getByRole('button', { name: 'Edit profile' }));
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodiesFor(api, 'identity/updateProfile')).toEqual([]);
  });
});

describe('Change password', () => {
  async function openPassword() {
    const user = userEvent.setup();
    await user.click(await within(card('Profile')).findByRole('button', { name: 'Change password' }));
    const dialog = screen.getByRole('dialog', { name: 'Change password' });
    return { user, dialog };
  }

  it('fields with the right autocomplete; off until both are filled', async () => {
    mockApi();
    renderAccount();
    const { user, dialog } = await openPassword();
    expect(within(dialog).getByLabelText('Current password')).toHaveAttribute('autocomplete', 'current-password');
    expect(within(dialog).getByLabelText('New password')).toHaveAttribute('autocomplete', 'new-password');
    expect(within(dialog).getByLabelText('Current password')).toHaveAttribute('type', 'password');
    expect(dialog.querySelector('input[autocomplete="username"]')).toHaveValue('dana@parker.test');
    const submit = within(dialog).getByRole('button', { name: 'Change password' });
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText('Current password'), 'old');
    expect(submit).toBeDisabled();
    await user.type(within(dialog).getByLabelText('New password'), 'new');
    expect(submit).toBeEnabled();
  });

  it('wrong current password, too many tries, and the new password rules show inline', async () => {
    const answers = [
      httpError(400, { errorCode: 'PasswordIncorrect' }),
      httpError(400, { errorCode: 'TooManyTries', errorData: { retryAfterSeconds: '290' } }),
      httpError(400, { errorCode: 'InvalidRequest', errorDetails: ['Passwords must have at least one digit (\'0\'-\'9\').'], errorData: { identityErrors: 'PasswordRequiresDigit' } }),
    ];
    mockApi({ 'identity/changePassword': () => { throw answers.shift(); } });
    renderAccount();
    const { user, dialog } = await openPassword();
    await user.type(within(dialog).getByLabelText('Current password'), 'wrong');
    await user.type(within(dialog).getByLabelText('New password'), 'Better#Pass1');
    const submit = within(dialog).getByRole('button', { name: 'Change password' });

    await user.click(submit);
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('That password isn’t right.');
    await user.click(submit);
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Too many tries. Try again in 5 minutes.'));
    await user.click(submit);
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('The new password doesn’t meet the rules:'));
    expect(within(dialog).getByRole('listitem')).toHaveTextContent('Passwords must have at least one digit');
    expect(screen.getByRole('dialog')).toBeInTheDocument();
  });

  it('success: the dialog closes and the toast says "Password changed."', async () => {
    mockApi({ 'identity/changePassword': () => '' });
    renderAccount();
    const { user, dialog } = await openPassword();
    await user.type(within(dialog).getByLabelText('Current password'), 'Old#Pass1');
    await user.type(within(dialog).getByLabelText('New password'), 'New#Pass2');
    await user.keyboard('{Enter}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(bodiesFor(api, 'identity/changePassword')).toEqual([{ currentPassword: 'Old#Pass1', newPassword: 'New#Pass2' }]);
    expect(useAthleteEditorStore.getState().toast?.title).toBe('Password changed.');
  });
});

describe('Download my data', () => {
  it('saves be-sport-smart-data-2026-12-05.json with the response body; busy text while it runs', async () => {
    const body = { exportedAt: '2026-12-05T10:00:00Z', account: { email: 'dana@parker.test' }, sections: { athletes: [{ name: 'Leo' }] } };
    let release: () => void = () => undefined;
    mockApi({ 'identity/exportMyData': () => new Promise((resolve) => { release = () => resolve(body); }) });
    const blobs: Blob[] = [];
    URL.createObjectURL = vi.fn((blob: Blob) => { blobs.push(blob); return 'blob:x'; }) as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const names: string[] = [];
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) { names.push(this.download); });

    renderAccount();
    const user = userEvent.setup();
    await user.click(within(card('Privacy & data')).getByRole('button', { name: 'Download my data' }));
    expect(within(card('Privacy & data')).getByRole('button', { name: 'Preparing your file…' })).toBeDisabled();
    await act(async () => release());
    await waitFor(() => expect(names).toEqual(['be-sport-smart-data-2026-12-05.json']));
    expect(JSON.parse(await readBlob(blobs[0]))).toEqual(body);
    expect(within(card('Privacy & data')).getByRole('button', { name: 'Download my data' })).toBeEnabled();
  });

  it('a failure says so in the card', async () => {
    mockApi({ 'identity/exportMyData': () => { throw httpError(500); } });
    renderAccount();
    await userEvent.click(within(card('Privacy & data')).getByRole('button', { name: 'Download my data' }));
    expect(await within(card('Privacy & data')).findByRole('alert')).toHaveTextContent('Couldn’t prepare your file. Try again.');
  });
});

describe('Delete account', () => {
  async function openDelete() {
    const user = userEvent.setup();
    await waitFor(() => expect(useAccountStore.getState().status).toBe('ready'));
    await user.click(within(card('Privacy & data')).getByRole('button', { name: 'Delete account and all cards' }));
    return { user, dialog: screen.getByRole('dialog', { name: 'Delete your account?' }) };
  }

  it('names every athlete, warns about open Combine Day requests, and stays off until the password is typed', async () => {
    mockApi();
    renderAccount('family', [LEO, MIA, AVA], '2026-12-05');
    const { user, dialog } = await openDelete();
    expect(dialog).toHaveTextContent('This deletes your account and every card on it: Leo, Mia and Ava’s scorecards, standings and growth history. It can’t be undone.');
    expect(dialog).toHaveTextContent('Open Combine Day requests are cancelled.');
    const field = within(dialog).getByLabelText('Your password');
    expect(field).toHaveAttribute('type', 'password');
    expect(field).toHaveAttribute('autocomplete', 'current-password');
    const submit = within(dialog).getByRole('button', { name: 'Delete account' });
    expect(submit).toBeDisabled();
    await user.type(field, 'x');
    expect(submit).toBeEnabled();
  });

  it('no Combine Day request: no such line', async () => {
    mockApi();
    renderAccount();
    const { dialog } = await openDelete();
    expect(dialog).not.toHaveTextContent('Combine Day');
  });

  it('wrong password and too many tries show inline; nothing is cleared', async () => {
    const answers = [httpError(400, { errorCode: 'PasswordIncorrect' }), httpError(400, { errorCode: 'TooManyTries' })];
    mockApi({ 'identity/deleteAccount': () => { throw answers.shift(); } });
    localStorage.setItem('bss.selectedAthlete.parent-a', 'leo-id');
    renderAccount();
    const { user, dialog } = await openDelete();
    await user.type(within(dialog).getByLabelText('Your password'), 'wrong');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('That password isn’t right.');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    await waitFor(() => expect(within(dialog).getByRole('alert')).toHaveTextContent('Too many tries. Try again in a few minutes.'));
    expect(bodiesFor(api, 'identity/deleteAccount')).toEqual([{ password: 'wrong' }, { password: 'wrong' }]);
    expect(localStorage.getItem('bss.selectedAthlete.parent-a')).toBe('leo-id');
    expect(useUserStore.getState().isSignedIn).toBe(true);
  });

  it.each([
    ['DeleteAccountIncomplete', httpError(500, { errorCode: 'DeleteAccountIncomplete', errorData: { step: 'data' } })],
    ['any 5xx', httpError(503)],
  ])('%s: "Sign in again to finish deleting your account." and Sign in opens sign-in', async (_label, failure) => {
    mockApi({ 'identity/deleteAccount': () => { throw failure; } });
    renderAccount();
    const { user, dialog } = await openDelete();
    await user.type(within(dialog).getByLabelText('Your password'), 'Right#Pass1');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    const alert = await within(dialog).findByRole('alert');
    expect(alert).toHaveTextContent('Sign in again to finish deleting your account.');
    expect(within(dialog).getByRole('button', { name: 'Delete account' })).toBeDisabled();
    await user.click(within(alert).getByRole('button', { name: 'Sign in' }));
    expect(path()).toBe('/sign-in');
    expect(useUserStore.getState().isSignedIn).toBe(false);
  });

  it('success: clears the stores and every bss.* key of this parent, goes to /, and toasts', async () => {
    mockApi({ 'identity/deleteAccount': () => '' });
    bindPendingStamps('parent-a');
    usePendingStampsStore.setState({ items: [{ athleteId: 'leo-id', measure: 'height', value: '160', measuredOn: '2026-12-05', queuedAt: 1 }], kind: 'offline' });
    localStorage.setItem('bss.selectedAthlete.parent-a', 'leo-id');
    localStorage.setItem('bss.notifications.read.parent-a', '["x"]');
    localStorage.setItem('bss.selectedAthlete.parent-b', 'other');
    localStorage.setItem('bss.dev.combineDayStatus', '{}');
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).not.toBeNull();

    renderAccount();
    const { user, dialog } = await openDelete();
    await user.type(within(dialog).getByLabelText('Your password'), 'Right#Pass1');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));

    await waitFor(() => expect(path()).toBe('/'));
    expect(bodiesFor(api, 'identity/deleteAccount')).toEqual([{ password: 'Right#Pass1' }]);
    expect(useAthleteEditorStore.getState().toast?.title).toBe('Your account was deleted.');
    expect(useUserStore.getState().isSignedIn).toBe(false);
    expect(useUserStore.getState().userId).toBeUndefined();
    expect(useAccountStore.getState().account).toBeNull();
    expect(usePendingStampsStore.getState().items).toEqual([]);
    expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
    expect(localStorage.getItem('bss.selectedAthlete.parent-a')).toBeNull();
    expect(localStorage.getItem('bss.notifications.read.parent-a')).toBeNull();
    // Another parent's key and device-wide keys stay.
    expect(localStorage.getItem('bss.selectedAthlete.parent-b')).toBe('other');
    expect(localStorage.getItem('bss.dev.combineDayStatus')).toBe('{}');
  });

  it('an account without a password types its email: wrong → "That email doesn’t match.", right → sent as confirmEmail', async () => {
    const answers: unknown[] = [httpError(400, { errorCode: 'EmailMismatch' }), ''];
    mockApi({
      'identity/getAccount': () => ({ ...DANA, hasPassword: false }),
      'identity/deleteAccount': () => { const next = answers.shift(); if (next instanceof Error) throw next; return next; },
    });
    renderAccount();
    const { user, dialog } = await openDelete();
    expect(within(dialog).queryByLabelText('Your password')).toBeNull();
    const field = within(dialog).getByLabelText('Type your email to confirm');
    await user.type(field, 'dana@parker.example');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('That email doesn’t match.');
    await user.clear(field);
    await user.type(field, ' Dana@Parker.test ');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    await waitFor(() => expect(path()).toBe('/'));
    expect(bodiesFor(api, 'identity/deleteAccount')).toEqual([{ confirmEmail: 'dana@parker.example' }, { confirmEmail: 'Dana@Parker.test' }]);
  });

  it('an admin account: "Admin accounts are removed by another admin."', async () => {
    mockApi({ 'identity/deleteAccount': () => { throw httpError(400, { errorCode: 'AdminAccount' }); } });
    renderAccount();
    const { user, dialog } = await openDelete();
    await user.type(within(dialog).getByLabelText('Your password'), 'x');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Admin accounts are removed by another admin.');
  });

  it('offline: says so, and nothing is cleared', async () => {
    mockApi({ 'identity/deleteAccount': () => { throw networkError(); } });
    renderAccount();
    const { user, dialog } = await openDelete();
    await user.type(within(dialog).getByLabelText('Your password'), 'x');
    await user.click(within(dialog).getByRole('button', { name: 'Delete account' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('Couldn’t reach Be Sport Smart.');
    expect(useUserStore.getState().isSignedIn).toBe(true);
  });
});

describe('no athlete yet (the first-athlete page)', () => {
  it('shows Profile, Privacy & data and Sign out; Delete has no athlete names; Download works', async () => {
    mockApi({ 'identity/exportMyData': () => ({ account: { email: 'new@parker.test' }, sections: {} }) });
    URL.createObjectURL = vi.fn(() => 'blob:x') as typeof URL.createObjectURL;
    URL.revokeObjectURL = vi.fn();
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
    renderAccount('none', []);
    expect(card('Profile')).toBeInTheDocument();
    expect(card('Privacy & data')).toBeInTheDocument();
    expect(card('Sign out')).toBeInTheDocument();
    const user = userEvent.setup();
    await user.click(within(card('Privacy & data')).getByRole('button', { name: 'Download my data' }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    await within(card('Profile')).findByText('Dana Parker');
    await user.click(within(card('Privacy & data')).getByRole('button', { name: 'Delete account and all cards' }));
    const dialog = screen.getByRole('dialog', { name: 'Delete your account?' });
    expect(dialog).toHaveTextContent('This deletes your account. It can’t be undone.');
    expect(dialog).not.toHaveTextContent('every card');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('on a phone: the rows', async () => {
    setPhone(true);
    mockApi();
    renderAccount('none', []);
    expect(await screen.findByRole('button', { name: /^Profile/ })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /^Privacy & data/ })).toBeInTheDocument();
  });
});

describe('Sign out', () => {
  function withSignOutSpy() {
    const original = useUserStore.getState().signOut;
    const signOut = vi.fn(async () => { useUserStore.setState({ isSignedIn: false, userId: undefined }); });
    useUserStore.setState({ signOut });
    return { signOut, restore: () => useUserStore.setState({ signOut: original }) };
  }

  it('without stamps waiting: signs out at once and opens sign-in', async () => {
    mockApi();
    const spy = withSignOutSpy();
    try {
      renderAccount();
      await userEvent.click(within(card('Sign out')).getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(path()).toBe('/sign-in'));
      expect(spy.signOut).toHaveBeenCalledTimes(1);
      expect(screen.queryByRole('alertdialog')).toBeNull();
    } finally {
      spy.restore();
    }
  });

  it('two stamps waiting: asks first; Stay keeps them; Sign out clears them and signs out', async () => {
    mockApi();
    const spy = withSignOutSpy();
    bindPendingStamps('parent-a');
    usePendingStampsStore.setState({
      items: [
        { athleteId: 'leo-id', measure: 'height', value: '160', measuredOn: '2026-12-05', queuedAt: 1 },
        { athleteId: 'mia-id', measure: 'weight', value: '40', measuredOn: '2026-12-05', queuedAt: 2 },
      ],
      kind: 'offline',
    });
    try {
      renderAccount();
      const user = userEvent.setup();
      const button = within(card('Sign out')).getByRole('button', { name: 'Sign out' });
      await user.click(button);
      const ask = screen.getByRole('alertdialog', { name: 'Sign out' });
      expect(ask).toHaveTextContent('2 stamps aren’t saved yet. Sign out anyway?');
      await user.click(within(ask).getByRole('button', { name: 'Stay' }));
      await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
      expect(spy.signOut).not.toHaveBeenCalled();
      expect(usePendingStampsStore.getState().items).toHaveLength(2);
      await waitFor(() => expect(button).toHaveFocus());

      await user.click(button);
      await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(path()).toBe('/sign-in'));
      expect(spy.signOut).toHaveBeenCalledTimes(1);
      expect(usePendingStampsStore.getState().items).toEqual([]);
      expect(localStorage.getItem(pendingStorageKey('parent-a'))).toBeNull();
    } finally {
      spy.restore();
    }
  });

  it('one stamp: "1 stamp isn’t saved yet."', async () => {
    mockApi();
    bindPendingStamps('parent-a');
    usePendingStampsStore.setState({ items: [{ athleteId: 'leo-id', measure: 'height', value: '160', measuredOn: '2026-12-05', queuedAt: 1 }], kind: 'offline' });
    renderAccount();
    await userEvent.click(within(card('Sign out')).getByRole('button', { name: 'Sign out' }));
    expect(screen.getByRole('alertdialog')).toHaveTextContent('1 stamp isn’t saved yet. Sign out anyway?');
  });
});

describe('phone rows', () => {
  beforeEach(() => setPhone(true));

  it('Profile, Notifications, Privacy & data and Sign out rows', async () => {
    mockApi();
    renderAccount('phone');
    expect(screen.getByRole('heading', { level: 2, name: 'Account' })).toBeVisible();
    expect(await screen.findByRole('button', { name: 'Profile Dana Parker · dana@parker.test' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Privacy & data Download · delete · notices' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Notifications In app: all · Email: Combine Day' })).toBeInTheDocument();
    expect([...document.querySelectorAll('.acc-rowbtn b')].map((b) => b.textContent)).toEqual(['Profile', 'Notifications', 'Privacy & data', 'Sign out']);
  });

  it('no name: the Profile row shows the email only', async () => {
    mockApi({ 'identity/getAccount': () => ({ ...DANA, displayName: null }) });
    renderAccount('phone');
    expect(await screen.findByRole('button', { name: 'Profile dana@parker.test' })).toBeInTheDocument();
  });

  it('Profile opens a full-screen sheet with the card; Edit profile opens over it; Close returns to the row', async () => {
    mockApi();
    renderAccount('phone');
    const user = userEvent.setup();
    const row = await screen.findByRole('button', { name: /^Profile Dana/ });
    await user.click(row);
    const sheet = screen.getByRole('dialog', { name: 'Profile' });
    expect(within(sheet).getByText('Dana Parker')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: 'Change password' })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Edit profile' }));
    expect(screen.getByRole('dialog', { name: 'Edit profile' })).toBeInTheDocument();
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Edit profile' })).toBeNull());
    await user.click(within(screen.getByRole('dialog', { name: 'Profile' })).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(row).toHaveFocus());
  });

  it('Privacy & data opens its sheet: download, notices, delete', async () => {
    mockApi();
    renderAccount('phone');
    const user = userEvent.setup();
    await screen.findByRole('button', { name: /^Profile Dana/ });
    await user.click(screen.getByRole('button', { name: /^Privacy & data/ }));
    const sheet = screen.getByRole('dialog', { name: 'Privacy & data' });
    expect(within(sheet).getByRole('button', { name: 'Download my data' })).toBeInTheDocument();
    expect(within(sheet).getByRole('link', { name: 'Privacy notice' })).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: 'Delete account and all cards' }));
    expect(screen.getByRole('dialog', { name: 'Delete your account?' })).toBeInTheDocument();
  });

  it('the Sign out row runs the sign-out flow', async () => {
    mockApi();
    const original = useUserStore.getState().signOut;
    const signOut = vi.fn(async () => undefined);
    useUserStore.setState({ signOut });
    try {
      renderAccount('phone');
      await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
      await waitFor(() => expect(path()).toBe('/sign-in'));
      expect(signOut).toHaveBeenCalled();
    } finally {
      useUserStore.setState({ signOut: original });
    }
  });
});
