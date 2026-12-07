import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { registerAfterSignUp, registerGuestCardSummary } from '../../features/auth/authExtensions';
import { SignPage } from '../../pages/SignPage';
import { IdentityService } from '../../services/identity-service/IdentityService';
import { RestServiceBase } from '../../services/RestService';
import { httpError, mockCommands, networkError } from '../../test/apiMock';
import { renderAuthAt, whereAmI } from '../../test/authRender';
import { setAccount } from '../../test/sessions';

import { SignUpForm } from './SignUpForm';

vi.mock('../../i18', () => import('../../test/i18nForTests'));

const page = <SignPage kind="signUp"><SignUpForm /></SignPage>;
const parent = { userId: 'parent-a', email: 'new@parker.test', userName: 'new@parker.test', roles: ['User'] };
const PASSWORD = 'Tryout-2026!';

async function fill({ email = 'new@parker.test', password = PASSWORD, agree = true } = {}) {
  const user = userEvent.setup();
  if (email) await user.type(screen.getByLabelText('Email'), email);
  if (password) await user.type(screen.getByLabelText('Password'), password);
  if (agree) await user.click(screen.getByRole('checkbox'));
  return user;
}

const submit = () => screen.getByRole('button', { name: 'Create free account' });

function cardSummary(card: { name: string; gender?: string; filledBoxes: string[] } | null) {
  registerGuestCardSummary({ subscribe: () => () => undefined, getSnapshot: () => card });
}

beforeEach(() => {
  setAccount('guest');
  sessionStorage.clear();
});
afterEach(() => {
  registerGuestCardSummary(null);
  registerAfterSignUp(null);
});

describe('Create account', () => {
  it('has no first or last name field', () => {
    renderAuthAt(page, '/sign-up');
    expect(screen.queryByLabelText(/first name|last name/i)).toBeNull();
    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });

  it('sends the address and password and nothing else, signs up then signs in, and goes straight on (no second sign-in form)', async () => {
    const calls: string[] = [];
    const post = vi.spyOn(RestServiceBase.prototype, 'post').mockImplementation(async (url: string) => {
      calls.push(url);
      return (url === 'signIn' ? { userName: 'x' } : undefined) as never;
    });
    mockCommands({ 'identity/getUserInfo': () => parent });
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI().path).toBe('/'));
    expect(calls).toEqual(['signUp', 'signIn']);
    const [, body] = post.mock.calls[0] as [string, Record<string, unknown>];
    expect(body).toEqual({ userName: undefined, email: 'new@parker.test', password: PASSWORD });
    expect(Object.keys(body).sort()).not.toEqual(expect.arrayContaining(['firstName', 'lastName']));
    expect(screen.queryByText(/account created/i)).toBeNull();
  });

  it('a registered after-sign-up handler runs once the parent is signed in, and can take the navigation', async () => {
    vi.spyOn(RestServiceBase.prototype, 'post').mockResolvedValue({ userName: 'x' } as never);
    mockCommands({ 'identity/getUserInfo': () => parent });
    const handler = vi.fn(({ navigate }) => { navigate('/family'); return true; });
    registerAfterSignUp(handler);
    renderAuthAt(page, '/sign-up?next=%2Fcombine-day');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI().path).toBe('/family'));
    expect(handler).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(expect.objectContaining({ next: '/combine-day' }));
  });

  it.each([
    ['says it did not handle it', () => false],
    ['throws', () => { throw new Error('import failed'); }],
  ])('a handler that %s still lets the parent in (to /, where Family asks for the first athlete)', async (_name, result) => {
    vi.spyOn(RestServiceBase.prototype, 'post').mockResolvedValue({ userName: 'x' } as never);
    mockCommands({ 'identity/getUserInfo': () => parent });
    registerAfterSignUp(result);
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    await waitFor(() => expect(whereAmI().path).toBe('/'));
  });

  it('needs the consent box, and says so without calling anything', async () => {
    const signUp = vi.spyOn(IdentityService.prototype, 'signUp');
    renderAuthAt(page, '/sign-up');
    const user = await fill({ agree: false });
    await user.click(submit());
    expect(screen.getByText('Tick the box to agree.')).toBeInTheDocument();
    expect(screen.getByRole('checkbox')).toHaveFocus();
    expect(signUp).not.toHaveBeenCalled();
  });

  it('the consent line links to the Terms and the Privacy notice (new tab: the form keeps what was typed)', () => {
    renderAuthAt(page, '/sign-up');
    const consent = screen.getByRole('checkbox').closest('label') as HTMLElement;
    expect(within(consent).getByRole('link', { name: 'Terms' })).toHaveAttribute('href', '/terms');
    expect(within(consent).getByRole('link', { name: 'Privacy notice' })).toHaveAttribute('href', '/privacy');
    expect(within(consent).getByRole('link', { name: 'Terms' })).toHaveAttribute('target', '_blank');
  });

  it('the checklist follows the rules as the password is typed', async () => {
    renderAuthAt(page, '/sign-up');
    const user = userEvent.setup();
    const rule = (name: string) => screen.getByText(name).closest('li') as HTMLElement;
    const ok = (name: string) => rule(name).getAttribute('data-ok');
    const input = screen.getByLabelText('Password');
    expect([ok('6 or more characters'), ok('A capital letter'), ok('A small letter'), ok('A number'), ok('A symbol')]).toEqual(['false', 'false', 'false', 'false', 'false']);
    await user.type(input, 'Tryout');
    expect([ok('6 or more characters'), ok('A capital letter'), ok('A small letter'), ok('A number'), ok('A symbol')]).toEqual(['true', 'true', 'true', 'false', 'false']);
    await user.type(input, '1');
    expect(ok('A number')).toBe('true');
    await user.type(input, '!');
    expect(ok('A symbol')).toBe('true');
    await user.clear(input);
    await user.type(input, 'tryout');
    expect([ok('A capital letter'), ok('A small letter')]).toEqual(['false', 'true']);
  });

  it('a password that breaks a rule is not sent', async () => {
    const signUp = vi.spyOn(IdentityService.prototype, 'signUp');
    renderAuthAt(page, '/sign-up');
    const user = await fill({ password: 'Tryout' });
    await user.click(submit());
    expect(screen.getByText('Your password needs every item in the list.')).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toHaveFocus();
    expect(signUp).not.toHaveBeenCalled();
  });

  it.each([
    ['DuplicateEmail', { code: 'DuplicateEmail', errorCode: 'DuplicateEmail' }],
    ['DuplicateUserName', { code: 'DuplicateUserName', errorCode: 'DuplicateUserName' }],
    ['the description the server sends today', { code: 'InvalidRequest', errorCode: 'InvalidRequest', errorDetails: ['Username \'new@parker.test\' is already taken.'] }],
  ])('an address in use (%s) says so, with links to sign in and to reset the password', async (_name, body) => {
    vi.spyOn(IdentityService.prototype, 'signUp').mockRejectedValue(httpError(400, body));
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('There’s already an account with this email. Sign in or reset your password.');
    expect(within(alert).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
    expect(within(alert).getByRole('link', { name: 'reset your password' })).toHaveAttribute('href', '/forgot-password');
    expect(whereAmI().path).toBe('/sign-up');
  });

  it('a password Identity refuses is shown as the password rule, not the server\'s text', async () => {
    vi.spyOn(IdentityService.prototype, 'signUp').mockRejectedValue(httpError(400, { errorCode: 'InvalidRequest', errorDetails: ['Passwords must have at least one digit (\'0\'-\'9\').'] }));
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    expect(await screen.findByText('Your password needs every item in the list.')).toBeInTheDocument();
    expect(screen.queryByText(/digit/)).toBeNull();
  });

  it('429 and offline have their own notes', async () => {
    vi.spyOn(IdentityService.prototype, 'signUp').mockRejectedValueOnce(httpError(429)).mockRejectedValueOnce(networkError());
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    expect(await screen.findByRole('alert')).toHaveTextContent('Too many tries. Wait a minute and try again.');
    await user.click(submit());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('You’re offline. Nothing was sent.'));
  });

  it('when the account is made but signing in fails, it says so and links to Sign in', async () => {
    vi.spyOn(IdentityService.prototype, 'signUp').mockResolvedValue();
    vi.spyOn(IdentityService.prototype, 'signIn').mockRejectedValue(httpError(500));
    renderAuthAt(page, '/sign-up');
    const user = await fill();
    await user.click(submit());
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Your account is made, but signing in didn’t work.');
    expect(within(alert).getByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(whereAmI().path).toBe('/sign-up');
  });

  it('shows "Your card comes with you" and the filled boxes for a guest card with values', () => {
    cardSummary({ name: 'Mia', gender: 'Female', filledBoxes: ['Height', 'Weight', 'Wing span', 'Long jump'] });
    renderAuthAt(page, '/sign-up');
    expect(screen.getByText('Your card comes with you.').closest('div')).toHaveTextContent('4 boxes filled: Height, Weight, Wing span, Long jump.');
    expect(screen.getByTestId('saved-card')).toHaveTextContent('Your card is saved for Mia. Sign in or create an account and it becomes her card.');
    expect(screen.getByTestId('brand-panel')).toHaveTextContent('Nothing typed is lost.');
  });

  it('says "1 box filled" for one value, and shows no list for a card with nothing filled yet', () => {
    cardSummary({ name: 'Leo', gender: 'Male', filledBoxes: ['Height'] });
    const { unmount } = renderAuthAt(page, '/sign-up');
    expect(screen.getByText('Your card comes with you.').closest('div')).toHaveTextContent('1 box filled: Height.');
    unmount();
    cardSummary({ name: 'Leo', gender: 'Male', filledBoxes: [] });
    renderAuthAt(page, '/sign-up');
    expect(screen.queryByText('Your card comes with you.')).toBeNull();
  });

  it('without a guest card the panel has the plain brand line', () => {
    renderAuthAt(page, '/sign-up');
    expect(screen.queryByText('Your card comes with you.')).toBeNull();
    expect(screen.queryByTestId('saved-card')).toBeNull();
    expect(screen.getByTestId('brand-panel')).toHaveTextContent('Welcome to the gym.');
    expect(screen.getByTestId('brand-panel')).toHaveTextContent('There’s a sport with your name on it.');
  });

  it('links back to Sign in', () => {
    renderAuthAt(page, '/sign-up');
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });
});
