import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useUserStore } from '../../stores/UserStore';
import i18nForTests from '../../test/i18nForTests';

import { SignInForm } from './SignInForm';

// G6-C7: today's sign-in page honours `next` from the session-expired dialog (`/sign-in?reason=expired&next=<path>`),
// only for a path of this app. G6-C2 replaces the page later.

vi.mock('../../i18', () => import('../../test/i18nForTests'));

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{`${pathname}${search}`}</output>;
}

function renderAt(path: string) {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/sign-in" element={<SignInForm />} />
          <Route path="*" element={<Where />} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

async function signIn() {
  const u = userEvent.setup();
  // Today's form doesn't tie its labels to the fields (G6-C2 rebuilds it).
  await u.type(document.querySelector('input[name="email"]') as HTMLInputElement, 'dana@parker.test');
  await u.type(document.querySelector('input[name="password"]') as HTMLInputElement, 'not-a-real-password');
  await u.click(screen.getByRole('button', { name: 'Sign in' }));
}

const realSignIn = useUserStore.getState().signIn;
afterEach(() => {
  useUserStore.setState({ signIn: realSignIn });
  vi.restoreAllMocks();
});

describe('after signing in', () => {
  it('goes to `next` when it is a path of this app', async () => {
    useUserStore.setState({ signIn: vi.fn().mockResolvedValue(undefined) });
    renderAt('/sign-in?reason=expired&next=%2Fstandings%3Fx%3D1');
    await signIn();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent('/standings?x=1'));
  });

  it.each(['https%3A%2F%2Fevil.example%2F', '%2F%2Fevil.example', '%2Fsign-in'])('goes home for next=%s', async (next) => {
    useUserStore.setState({ signIn: vi.fn().mockResolvedValue(undefined) });
    renderAt(`/sign-in?next=${next}`);
    await signIn();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
  });

  it('goes home without `next`, as before', async () => {
    useUserStore.setState({ signIn: vi.fn().mockResolvedValue(undefined) });
    renderAt('/sign-in');
    await signIn();
    await waitFor(() => expect(screen.getByTestId('where')).toHaveTextContent(/^\/$/));
  });
});
