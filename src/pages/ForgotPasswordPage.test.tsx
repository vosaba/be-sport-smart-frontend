import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetResetLink } from '../features/auth/resetLink';
import { IdentityService } from '../services/identity-service/IdentityService';
import { httpError, networkError } from '../test/apiMock';
import { renderAuthAt, whereAmI } from '../test/authRender';
import { setAccount } from '../test/sessions';

import { ForgotPasswordPage } from './ForgotPasswordPage';

vi.mock('../i18', () => import('../test/i18nForTests'));

const NEW_PASSWORD = 'Tryout-2026!';
const user = () => userEvent.setup({ delay: null });

function openWithLink(hash = '#uid=U-1&token=tok_en-1') {
  window.history.replaceState(null, '', `/forgot-password${hash}`);
  return renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
}

beforeEach(() => {
  setAccount('guest');
});
afterEach(() => {
  forgetResetLink();
  window.history.replaceState(null, '', '/');
  vi.useRealTimers();
});

describe('Forgot password: the request', () => {
  it('asks for the email, and checks it before sending', async () => {
    const request = vi.spyOn(IdentityService.prototype, 'requestPasswordReset');
    window.history.replaceState(null, '', '/forgot-password');
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    expect(screen.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeInTheDocument();
    const u = user();
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(screen.getByText('Type your email.')).toBeInTheDocument();
    await u.type(screen.getByLabelText('Email'), 'dana');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(screen.getByText('That email doesn’t look right.')).toBeInTheDocument();
    expect(request).not.toHaveBeenCalled();
  });

  it('sent: "Check your email", the local part masked, a link back to sign in', async () => {
    const request = vi.spyOn(IdentityService.prototype, 'requestPasswordReset').mockResolvedValue();
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    const u = user();
    await u.type(screen.getByLabelText('Email'), ' dana@parker.test ');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Check your email' })).toHaveFocus();
    expect(request).toHaveBeenCalledWith('dana@parker.test');
    expect(screen.getByTestId('sent-text')).toHaveTextContent('If there’s an account for d…@parker.test, a link is on its way. It works for 1 hour.');
    expect(screen.getByTestId('sent-text')).not.toHaveTextContent('dana@');
    expect(screen.getByRole('link', { name: 'Back to sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('Send again wakes after 60 seconds, counting down, and sends to the same address', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    const request = vi.spyOn(IdentityService.prototype, 'requestPasswordReset').mockResolvedValue();
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'dana@parker.test');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    await screen.findByRole('heading', { name: 'Check your email' });
    const again = screen.getByRole('button', { name: 'Send again' });
    expect(again).toBeDisabled();
    expect(screen.getByText('Send again in 1:00')).toBeInTheDocument();
    await act(async () => { vi.advanceTimersByTime(18_000); });
    expect(screen.getByText('Send again in 0:42')).toBeInTheDocument();
    expect(again).toBeDisabled();
    await act(async () => { vi.advanceTimersByTime(42_000); });
    expect(screen.queryByText(/Send again in/)).toBeNull();
    expect(again).toBeEnabled();
    await u.click(again);
    await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
    expect(request).toHaveBeenLastCalledWith('dana@parker.test');
    expect(screen.getByText('Send again in 1:00')).toBeInTheDocument();
  });

  it('too many tries names the wait the server gave', async () => {
    vi.spyOn(IdentityService.prototype, 'requestPasswordReset').mockRejectedValue(httpError(429, { code: 'RateLimited' }, { 'retry-after': '840' }));
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'dana@parker.test');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 14 minutes and try again.');
    expect(screen.getByLabelText('Email')).toHaveValue('dana@parker.test');
  });

  it('offline keeps what was typed and Retry sends it again', async () => {
    const request = vi.spyOn(IdentityService.prototype, 'requestPasswordReset').mockRejectedValueOnce(networkError()).mockResolvedValue();
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'dana@parker.test');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('You’re offline. Nothing was sent.');
    expect(screen.getByLabelText('Email')).toHaveValue('dana@parker.test');
    await u.click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { name: 'Check your email' })).toBeInTheDocument();
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('says the same thing whatever the server answered for the address (204 is all it ever gets)', async () => {
    vi.spyOn(IdentityService.prototype, 'requestPasswordReset').mockResolvedValue();
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    const u = user();
    await u.type(screen.getByLabelText('Email'), 'nobody@nowhere.test');
    await u.click(screen.getByRole('button', { name: 'Send link' }));
    expect(await screen.findByTestId('sent-text')).toHaveTextContent('If there’s an account for n…@nowhere.test');
  });
});

describe('Forgot password: a new password from the emailed link', () => {
  it('takes the fragment out of the address before the reset request, and sends the link\'s uid and token', async () => {
    let hashWhenSent: string | null = null;
    const reset = vi.spyOn(IdentityService.prototype, 'resetPassword').mockImplementation(async () => { hashWhenSent = window.location.hash; });
    openWithLink();
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/forgot-password');
    expect(screen.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeInTheDocument();
    const u = user();
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), NEW_PASSWORD);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() => expect(reset).toHaveBeenCalledWith('U-1', 'tok_en-1', NEW_PASSWORD));
    expect(hashWhenSent).toBe('');
  });

  it('done: "Password changed." and a Sign in button to /sign-in; the link is forgotten', async () => {
    vi.spyOn(IdentityService.prototype, 'resetPassword').mockResolvedValue();
    openWithLink();
    const u = user();
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), NEW_PASSWORD);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Password changed.' })).toBeInTheDocument();
    expect(screen.getByText('Sign in with your new password. Other devices were signed out.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('shows the checklist, and needs every rule and the same password twice', async () => {
    const reset = vi.spyOn(IdentityService.prototype, 'resetPassword').mockResolvedValue();
    openWithLink();
    const u = user();
    await u.type(screen.getByLabelText('New password'), 'tryout');
    expect(screen.getByText('A capital letter').closest('li')).toHaveAttribute('data-ok', 'false');
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(screen.getByText('Your password needs every item in the list.')).toBeInTheDocument();
    await u.clear(screen.getByLabelText('New password'));
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), `${NEW_PASSWORD}x`);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(screen.getByText('The two passwords don’t match.')).toBeInTheDocument();
    expect(reset).not.toHaveBeenCalled();
  });

  it('ResetLinkInvalid: "This link has expired or was already used." and Send a new link opens the request', async () => {
    vi.spyOn(IdentityService.prototype, 'resetPassword').mockRejectedValue(httpError(400, { errorCode: 'ResetLinkInvalid', code: 'ResetLinkInvalid' }));
    openWithLink();
    const u = user();
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), NEW_PASSWORD);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'This link has expired or was already used.' })).toBeInTheDocument();
    expect(screen.getByText('Links work for 1 hour and only once.')).toBeInTheDocument();
    await u.click(screen.getByRole('button', { name: 'Send a new link' }));
    expect(screen.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeInTheDocument();
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
  });

  it('a password Identity refuses keeps the form (the link still works)', async () => {
    vi.spyOn(IdentityService.prototype, 'resetPassword').mockRejectedValue(httpError(400, { errorCode: 'InvalidRequest', errorDetails: ['Passwords must have at least one digit.'] }));
    openWithLink();
    const u = user();
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), NEW_PASSWORD);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByText('Your password needs every item in the list.')).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 1, name: 'Set a new password' })).toBeInTheDocument();
  });

  it('too many tries and offline keep the form', async () => {
    const reset = vi.spyOn(IdentityService.prototype, 'resetPassword').mockRejectedValueOnce(httpError(429, {}, { 'retry-after': '900' })).mockRejectedValueOnce(networkError());
    openWithLink();
    const u = user();
    await u.type(screen.getByLabelText('New password'), NEW_PASSWORD);
    await u.type(screen.getByLabelText('Confirm'), NEW_PASSWORD);
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait 15 minutes and try again.');
    await u.click(screen.getByRole('button', { name: 'Save password' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('You’re offline.'));
    expect(reset).toHaveBeenCalledTimes(2);
    expect(screen.getByLabelText('New password')).toHaveValue(NEW_PASSWORD);
  });

  it('a page opened with no link, or half of one, shows the request', () => {
    openWithLink('#uid=U-1');
    expect(screen.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('the page has no sign-in form of its own and leaves the path alone', () => {
    openWithLink();
    expect(whereAmI().path).toBe('/forgot-password');
    expect(within(screen.getByRole('main')).getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });
});

describe('Forgot password: the link opened while the page is showing', () => {
  it('switches to the new password form and clears the address', async () => {
    window.history.replaceState(null, '', '/forgot-password');
    renderAuthAt(<ForgotPasswordPage />, '/forgot-password');
    expect(screen.getByRole('heading', { level: 1, name: 'Forgot password' })).toBeInTheDocument();
    await act(async () => {
      window.history.replaceState(null, '', '/forgot-password#uid=U-2&token=tok-2');
      window.dispatchEvent(new HashChangeEvent('hashchange'));
    });
    expect(await screen.findByRole('heading', { level: 1, name: 'Set a new password' })).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });
});
