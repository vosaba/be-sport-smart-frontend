import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerAfterSignIn, registerGuestCardSummary } from '../../features/auth/authExtensions';
import * as providers from '../../features/auth/providers';
import { SignPage } from '../../pages/SignPage';
import { IdentityService } from '../../services/identity-service/IdentityService';
import { useUserStore } from '../../stores/UserStore';
import { httpError, mockCommands, networkError } from '../../test/apiMock';
import { renderAuthAt, whereAmI } from '../../test/authRender';
import { setAccount } from '../../test/sessions';

import { SignInForm } from './SignInForm';

vi.mock('../../i18', () => import('../../test/i18nForTests'));

const page = <SignPage kind="signIn"><SignInForm /></SignPage>;
const signedIn = { userId: 'parent-a', email: 'dana@parker.test', userName: 'dana@parker.test', roles: ['User'] };

function fill(email = 'dana@parker.test', password = 'a-password') {
  const user = userEvent.setup();
  return (async () => {
    if (email) await user.type(screen.getByLabelText('Email'), email);
    if (password) await user.type(screen.getByLabelText('Password'), password);
    return user;
  })();
}

const submit = () => screen.getByRole('button', { name: 'Sign in' });

beforeEach(() => {
  setAccount('guest');
  sessionStorage.clear();
});
afterEach(() => registerGuestCardSummary(null));

describe('Sign in', () => {
  it('asks for both fields before it calls anything, and focuses the first empty one', async () => {
    const signIn = vi.spyOn(IdentityService.prototype, 'signIn');
    renderAuthAt(page, '/sign-in');
    await userEvent.setup().click(submit());
    expect(screen.getByText('Type your email.')).toBeInTheDocument();
    expect(screen.getByText('Type your password.')).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toBeInvalid();
    expect(signIn).not.toHaveBeenCalled();
  });

  it('an address that is not one is told so', async () => {
    renderAuthAt(page, '/sign-in');
    const user = await fill('dana', 'pw');
    await user.click(submit());
    expect(screen.getByText('That email doesn’t look right.')).toBeInTheDocument();
  });

  it('401 says the pair does not match, never the server\'s own words', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockRejectedValue(httpError(401, { detail: 'Invalid email or password.' }));
    renderAuthAt(page, '/sign-in');
    const user = await fill();
    await user.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('That email and password don’t match. Try again or reset your password.');
    expect(screen.queryByText(/Invalid email or password/)).toBeNull();
    expect(alert).toHaveFocus();
    expect(whereAmI().path).toBe('/sign-in');
  });

  it('429 says to wait', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockRejectedValue(httpError(429, { code: 'RateLimited' }, { 'retry-after': '60' }));
    renderAuthAt(page, '/sign-in');
    const user = await fill();
    await user.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Try again in 60 seconds.');
  });

  it('offline and a server failure have their own short notes, and Retry sends it again', async () => {
    const signIn = vi.spyOn(IdentityService.prototype, 'signIn').mockRejectedValueOnce(networkError()).mockRejectedValueOnce(httpError(500));
    renderAuthAt(page, '/sign-in');
    const user = await fill();
    await user.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('You’re offline. Nothing was sent.');
    await user.click(screen.getByRole('button', { name: 'Retry' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong on our side.'));
    expect(signIn).toHaveBeenCalledTimes(2);
  });

  it('?error=provider explains a Google or GitHub sign-in that did not finish', () => {
    renderAuthAt(page, '/sign-in?error=provider');
    expect(screen.getByText('Google or GitHub sign-in didn’t finish.')).toBeInTheDocument();
    expect(screen.getByText(/Try again or use email\./)).toBeInTheDocument();
  });

  it('?reason=expired says the parent was signed out; ?reason=signed-out says they are', () => {
    const { unmount } = renderAuthAt(page, '/sign-in?reason=expired&next=%2Fstandings');
    expect(screen.getByText('You were signed out.')).toBeInTheDocument();
    expect(screen.getByText(/Sign in to carry on\./)).toBeInTheDocument();
    unmount();
    renderAuthAt(page, '/sign-in?reason=signed-out');
    expect(screen.getByText('You’re signed out.')).toBeInTheDocument();
  });

  it('shows no note on a plain visit', () => {
    renderAuthAt(page, '/sign-in');
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('works while pending: the buttons are off and say so; a second click sends nothing more', async () => {
    let finish: (value: { userName: string }) => void = () => undefined;
    const signIn = vi.spyOn(IdentityService.prototype, 'signIn').mockReturnValue(new Promise((resolve) => { finish = resolve; }));
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    renderAuthAt(page, '/sign-in');
    const user = await fill();
    await user.click(submit());
    const working = await screen.findByRole('button', { name: 'Signing in…' });
    expect(working).toBeDisabled();
    expect(screen.getByRole('button', { name: /Continue with Google/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Continue with GitHub/ })).toBeDisabled();
    await act(async () => { finish({ userName: 'dana@parker.test' }); });
    await waitFor(() => expect(whereAmI().path).toBe('/'));
    expect(signIn).toHaveBeenCalledTimes(1);
  });

  it('goes to `next` when it is a same-origin path, else to /', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'dana@parker.test' });
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    renderAuthAt(page, '/sign-in?next=%2Fstandings%3Fx%3D1');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI()).toEqual({ path: '/standings', search: '?x=1' }));
  });

  it.each(['//evil.com', 'https://evil.com', '/sign-in', '/forgot-password'])('ignores next=%s', async (next) => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'dana@parker.test' });
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    renderAuthAt(page, `/sign-in?next=${encodeURIComponent(next)}`);
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI().path).toBe('/'));
  });

  it('sends the address typed, trimmed, with no user name', async () => {
    const signIn = vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'x' });
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    renderAuthAt(page, '/sign-in');
    const user = await fill('  dana@parker.test ', 'a-password');
    await user.click(submit());
    await waitFor(() => expect(signIn).toHaveBeenCalledWith(undefined, 'dana@parker.test', 'a-password'));
  });

  it('the password can be shown and hidden', async () => {
    renderAuthAt(page, '/sign-in');
    const user = await fill('', 'secret');
    const input = screen.getByLabelText('Password');
    expect(input).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: 'Show password' }));
    expect(input).toHaveAttribute('type', 'text');
    await user.click(screen.getByRole('button', { name: 'Hide password' }));
    expect(input).toHaveAttribute('type', 'password');
  });

  it('a signed-in parent who opens the page goes on (to next, or /)', async () => {
    setAccount('parent');
    renderAuthAt(page, '/sign-in?next=%2Ffamily');
    await waitFor(() => expect(whereAmI().path).toBe('/family'));
  });

  it('a registered after-sign-in handler takes over the navigation', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'x' });
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    const handler = vi.fn(({ navigate }) => { navigate('/family'); return true; });
    const stop = registerAfterSignIn(handler);
    renderAuthAt(page, '/sign-in?next=%2Fstandings');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI().path).toBe('/family'));
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ next: '/standings' }));
    stop();
  });

  it('keeps the page the parent came for when they go to Google or GitHub', async () => {
    const leave = vi.spyOn(providers, 'signInWithProvider').mockImplementation(() => undefined);
    renderAuthAt(page, '/sign-in?next=%2Fstandings');
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Continue with Google/ }));
    await user.click(screen.getByRole('button', { name: /Continue with GitHub/ }));
    expect(leave).toHaveBeenNthCalledWith(1, 'google', '/standings', null);
    expect(leave).toHaveBeenNthCalledWith(2, 'github', '/standings', null);
  });

  it('links to Forgot password, Create a free account, Terms and Privacy', () => {
    renderAuthAt(page, '/sign-in');
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute('href', '/forgot-password');
    expect(screen.getByRole('link', { name: 'Create a free account' })).toHaveAttribute('href', '/sign-up');
    expect(screen.getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(screen.getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy');
  });

  it('has one h1, and the brand panel says "Your card is saved for Ava" when a guest card has a name', async () => {
    registerGuestCardSummary({
      subscribe: () => () => undefined,
      getSnapshot: (() => { const card = { name: 'Ava', gender: 'Female', filledBoxes: ['Height'] }; return () => card; })(),
    });
    renderAuthAt(page, '/sign-in');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByTestId('saved-card')).toHaveTextContent('Your card is saved for Ava. Sign in or create an account and it becomes her card.');
  });

  it('a path kept for a provider sign-in that was never finished is dropped', () => {
    sessionStorage.setItem('bss.returnTo', '/standings');
    renderAuthAt(page, '/sign-in');
    expect(sessionStorage.getItem('bss.returnTo')).toBeNull();
  });
});

describe('the store the form signs in through', () => {
  it('is the same UserStore the rest of the app reads', async () => {
    vi.spyOn(IdentityService.prototype, 'signIn').mockResolvedValue({ userName: 'x' });
    mockCommands({ 'identity/getUserInfo': () => signedIn });
    renderAuthAt(page, '/sign-in');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(useUserStore.getState().isSignedIn).toBe(true));
  });
});
