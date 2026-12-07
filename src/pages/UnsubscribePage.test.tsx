import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { I18nextProvider } from 'react-i18next';
import { BrowserRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bodiesFor, type CommandHandler, httpError, mockCommands, networkError } from '../test/apiMock';
import i18nForTests from '../test/i18nForTests';
import { setAccount } from '../test/sessions';

import { UnsubscribePage } from './UnsubscribePage';
import { tokenFromHash } from './unsubscribeToken';

// G5-C4: /unsubscribe, the link at the foot of every notification email (README decision 7). Anonymous; the token
// travels in the fragment and leaves the address before the request.

const TOKEN = 'CfDJ8Abc-_x1';

function renderPage(hash = `#t=${TOKEN}`, handler?: CommandHandler) {
  window.history.replaceState(null, '', `/unsubscribe${hash}`);
  const seenHash: string[] = [];
  const spy = mockCommands({
    'notifications/unsubscribeEmail': (body) => {
      seenHash.push(window.location.href);
      return handler ? handler(body) : { category: 'MeasureAgain' };
    },
  });
  render(
    <StrictMode>
      <I18nextProvider i18n={i18nForTests}>
        <BrowserRouter><UnsubscribePage /></BrowserRouter>
      </I18nextProvider>
    </StrictMode>,
  );
  return { spy, seenHash, calls: () => bodiesFor(spy, 'notifications/unsubscribeEmail') };
}

const heading = (name: string) => screen.findByRole('heading', { level: 1, name });

beforeEach(() => setAccount('guest'));
afterEach(() => {
  vi.restoreAllMocks();
  window.history.replaceState(null, '', '/');
});

describe('the token', () => {
  it('is read from #t=', () => {
    expect(tokenFromHash('#t=abc')).toBe('abc');
    expect(tokenFromHash('#x=1&t=a%2Bb')).toBe('a+b');
    expect(tokenFromHash('#t=')).toBeNull();
    expect(tokenFromHash('')).toBeNull();
    expect(tokenFromHash('#nothing')).toBeNull();
  });

  it('leaves the address before the request (history.replaceState), and is sent once (React\'s double effect too)', async () => {
    const page = renderPage();
    expect(await heading('Done.')).toBeInTheDocument();
    expect(page.calls()).toEqual([{ token: TOKEN }]);
    expect(page.seenHash).toEqual([`${window.location.origin}/unsubscribe`]);
    expect(window.location.hash).toBe('');
    expect(window.location.pathname).toBe('/unsubscribe');
  });
});

describe('states', () => {
  it('working, then done for "Time to measure again"', async () => {
    let release: (v: unknown) => void = () => undefined;
    renderPage(undefined, () => new Promise((resolve) => { release = resolve; }));
    expect(await screen.findByRole('status')).toHaveTextContent('Turning these emails off…');
    release({ category: 'MeasureAgain' });
    expect(await heading('Done.')).toBeInTheDocument();
    expect(screen.getByText('No more “Time to measure again” emails. Change this any time on your Family page.')).toBeInTheDocument();
    // Signed out: the way back in is Sign in.
    expect(screen.getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('done for Combine Day; a signed-in parent gets a link to Family', async () => {
    setAccount('parent');
    renderPage(undefined, () => ({ category: 'CombineDay' }));
    expect(await heading('Done.')).toBeInTheDocument();
    expect(screen.getByText('No more Combine Day emails. Change this any time on your Family page.')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to the Family page' })).toHaveAttribute('href', '/family');
  });

  it('expired or tampered (400 UnsubscribeLinkInvalid): "This link has expired." with the way to the settings', async () => {
    renderPage(undefined, () => { throw httpError(400, { errorCode: 'UnsubscribeLinkInvalid', code: 'UnsubscribeLinkInvalid' }); });
    expect(await heading('This link has expired.')).toBeInTheDocument();
    expect(screen.getByText(/Unsubscribe links work for 6 months/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });

  it('no token: the expired state, and no request', async () => {
    const page = renderPage('');
    expect(await heading('This link has expired.')).toBeInTheDocument();
    expect(page.calls()).toEqual([]);
  });

  it('offline: "Couldn\'t reach Be Sport Smart." and Try again, which sends the same token', async () => {
    let offline = true;
    const page = renderPage(undefined, () => {
      if (offline) throw networkError();
      return { category: 'MeasureAgain' };
    });
    expect(await heading('Couldn’t reach Be Sport Smart.')).toBeInTheDocument();
    offline = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await heading('Done.')).toBeInTheDocument();
    expect(page.calls()).toEqual([{ token: TOKEN }, { token: TOKEN }]);
  });

  it('too many tries (429) and a server error offer Try again too', async () => {
    renderPage(undefined, () => { throw httpError(429); });
    expect(await heading('Too many tries.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('a server error says the emails are unchanged', async () => {
    renderPage(undefined, () => { throw httpError(500); });
    expect(await heading('Something went wrong on our side.')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByText('Your emails are unchanged. Try again in a moment.')).toBeInTheDocument());
  });
});
