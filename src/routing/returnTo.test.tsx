import { render, screen, waitFor } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it } from 'vitest';

import { RETURN_TO_KEY } from '../helpers/returnPath';
import { mockCommands } from '../test/apiMock';
import { athletesResponse } from '../test/athleteFixtures';
import i18nForTests from '../test/i18nForTests';
import { setAccount, type TestAccount } from '../test/sessions';

import { AthleteSync } from './AthleteSync';
import { LandingRedirect } from './guards';

// G6-C2: back from Google or GitHub, `/` sends a signed-in parent to the page kept in sessionStorage `bss.returnTo`.

function Probe() {
  const location = useLocation();
  return <div data-testid="at" data-path={location.pathname} />;
}

function openRoot(account: TestAccount) {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={['/']}>
        <AthleteSync />
        <Routes>
          <Route path="/" element={<LandingRedirect landing={<div data-testid="landing" />} />} />
          <Route path="*" element={<div />} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const at = () => screen.getByTestId('at').getAttribute('data-path');

beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  mockCommands({ 'athletes/getAthletes': () => athletesResponse([]) });
});

describe('the landing redirect and bss.returnTo', () => {
  it('goes there once and clears the key', async () => {
    sessionStorage.setItem(RETURN_TO_KEY, '/standings');
    openRoot('parent');
    await waitFor(() => expect(at()).toBe('/standings'));
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBeNull();
  });

  it('a second visit to / lands the usual way', async () => {
    sessionStorage.setItem(RETURN_TO_KEY, '/standings');
    const first = openRoot('parent');
    await waitFor(() => expect(at()).toBe('/standings'));
    first.unmount();
    openRoot('parent');
    await waitFor(() => expect(at()).toBe('/family'));
  });

  it('a value that is not a same-origin path is ignored (and the usual landing is used)', async () => {
    sessionStorage.setItem(RETURN_TO_KEY, '//evil.com');
    openRoot('parent');
    await waitFor(() => expect(at()).toBe('/family'));
  });

  it('a way-in page is never the target', async () => {
    sessionStorage.setItem(RETURN_TO_KEY, '/sign-in');
    openRoot('parent');
    await waitFor(() => expect(at()).toBe('/family'));
  });

  it('a guest on / keeps the usual landing and the key (it is not theirs to use)', async () => {
    sessionStorage.setItem(RETURN_TO_KEY, '/standings');
    openRoot('guest');
    expect(await screen.findByTestId('landing')).toBeInTheDocument();
    expect(at()).toBe('/');
    expect(sessionStorage.getItem(RETURN_TO_KEY)).toBe('/standings');
  });

  it('nothing kept: the usual landing', async () => {
    openRoot('parent');
    await waitFor(() => expect(at()).toBe('/family'));
  });
});
