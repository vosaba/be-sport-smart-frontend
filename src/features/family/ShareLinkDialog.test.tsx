import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteView } from '../../domain/athlete';
import { resetClock, setClock } from '../../domain/clock';
import { useShareLinkStore } from '../../stores/ShareLinkStore';
import { bodiesFor, httpError, mockCommands } from '../../test/apiMock';
import i18nForTests from '../../test/i18nForTests';
import { AVA, LEO, MIA } from '../scorecard/__fixtures__/designStates';

import { ShareLinkAction } from './ShareLinkAction';

// G6-C6: the card's action and the read-only link dialog: before → create → on → copy → turn off → before.

vi.mock('../../i18', () => import('../../test/i18nForTests'));

const CODE = 'k7Qm2x9dRt4LwZ8nBv3HpA';

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

type LinkState = { active: boolean; createdAt: string | null };

function backend(initial: LinkState = { active: false, createdAt: null }) {
  const state = { ...initial };
  const api = mockCommands({
    'athletes/getAthleteShareLink': () => ({ ...state }),
    'athletes/createAthleteShareLink': (b) => {
      if (state.active && !b.replace) throw httpError(400, { errorCode: 'ShareLinkActive', errorData: { createdOn: '2026-12-05' } });
      state.active = true;
      state.createdAt = '2026-12-07T10:00:00Z';
      return { code: CODE, createdAt: state.createdAt };
    },
    'athletes/revokeAthleteShareLink': () => { state.active = false; state.createdAt = null; },
  });
  return { api, state };
}

const renderAction = (athlete: AthleteView = LEO) => render(
  <I18nextProvider i18n={i18nForTests}>
    <MemoryRouter><ShareLinkAction athlete={athlete} /></MemoryRouter>
  </I18nextProvider>,
);

let writeText: ReturnType<typeof vi.fn>;
// userEvent.setup() installs its own clipboard stub, so ours goes in after it.
function setupUser() {
  const user = userEvent.setup();
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return user;
}
beforeEach(() => {
  setPhone(false);
  setClock(() => new Date(2026, 11, 7, 12));
  useShareLinkStore.getState().reset();
  writeText = vi.fn(() => Promise.resolve());
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
});
afterEach(() => {
  cleanup();
  resetClock();
  useShareLinkStore.getState().reset();
});

const dialog = () => screen.getByRole('dialog');

describe('who is offered it', () => {
  it('Leo, 14, is offered "Share read-only link"; Mia, 11, and Ava, 9, are not (and nothing is asked of the server)', async () => {
    const { api } = backend();
    renderAction(MIA);
    cleanup();
    renderAction(AVA);
    expect(screen.queryByRole('button')).toBeNull();
    expect(api).not.toHaveBeenCalled();
    cleanup();
    renderAction(LEO);
    expect(await screen.findByRole('button', { name: 'Share a read-only link for Leo' })).toHaveTextContent('Share read-only link');
  });

  it('from age 13 (13 yes, 12 no)', () => {
    backend();
    renderAction({ ...LEO, age: 12 });
    expect(screen.queryByRole('button')).toBeNull();
    cleanup();
    renderAction({ ...LEO, age: 13 });
    expect(screen.getByRole('button', { name: /Share a read-only link/ })).toBeInTheDocument();
  });

  it('while a link is on the card says "Read-only link is on · Manage"', async () => {
    backend({ active: true, createdAt: '2026-12-05T10:00:00Z' });
    renderAction();
    expect(await screen.findByText('Read-only link is on')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Manage Leo’s read-only link' })).toHaveTextContent('Manage');
  });
});

describe('the flow', () => {
  it('before → create → on → copy → turn off (confirm) → before', async () => {
    const { api } = backend();
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Share a read-only link for Leo' }));

    // Before.
    expect(within(dialog()).getByRole('heading', { name: 'A read-only link for Leo' })).toBeInTheDocument();
    expect(within(dialog()).getByText(/Leo opens his scorecard and standings on his own phone\. He can look, not change: no account, no password, nothing to stamp\./)).toBeInTheDocument();
    expect(within(dialog()).getByText('The link is a random code. It never contains his name.')).toBeInTheDocument();
    expect(within(dialog()).getByRole('button', { name: 'Not now' })).toBeInTheDocument();

    // Create → on, with the full address.
    await user.click(within(dialog()).getByRole('button', { name: 'Create link' }));
    const url = await within(dialog()).findByTestId('share-url');
    expect(url).toHaveValue(`${window.location.origin}/shared/${CODE}`);
    expect(within(dialog()).getByRole('heading', { name: 'Leo’s read-only link' })).toBeInTheDocument();
    expect(within(dialog()).getByText(/Created 7 Dec\. Anyone with this link can view Leo’s card\. Turn it off and the link stops working at once\./)).toBeInTheDocument();
    expect(bodiesFor(api, 'athletes/createAthleteShareLink')).toEqual([{ athleteId: 'leo-id', replace: false }]);

    // Copy.
    await user.click(within(dialog()).getByRole('button', { name: 'Copy' }));
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/shared/${CODE}`);
    expect(await within(dialog()).findByText('Link copied')).toBeInTheDocument();

    // Preview opens a new tab, without leaking the opener.
    const preview = within(dialog()).getByRole('link', { name: 'Preview what Leo sees (opens a new tab)' });
    expect(preview).toHaveAttribute('target', '_blank');
    expect(preview).toHaveAttribute('rel', expect.stringContaining('noopener'));
    expect(preview).toHaveAttribute('href', `${window.location.origin}/shared/${CODE}`);

    // Turn off asks first.
    await user.click(within(dialog()).getByRole('button', { name: 'Turn link off' }));
    expect(within(dialog()).getByRole('heading', { name: 'Turn off Leo’s link?' })).toBeInTheDocument();
    expect(api).not.toHaveBeenCalledWith('athletes/revokeAthleteShareLink', expect.anything(), expect.anything());
    await user.click(within(dialog()).getByRole('button', { name: 'Turn link off' }));
    expect(await within(dialog()).findByRole('heading', { name: 'A read-only link for Leo' })).toBeInTheDocument();
    expect(bodiesFor(api, 'athletes/revokeAthleteShareLink')).toEqual([{ athleteId: 'leo-id' }]);
    expect(screen.queryByTestId('share-url')).toBeNull();
  });

  it('"Keep it on" goes back without calling the server', async () => {
    const { api } = backend({ active: true, createdAt: '2026-12-05T10:00:00Z' });
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Manage Leo’s read-only link' }));
    await user.click(await within(dialog()).findByRole('button', { name: 'Turn link off' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Keep it on' }));
    expect(within(dialog()).getByRole('heading', { name: 'Leo’s read-only link' })).toBeInTheDocument();
    expect(bodiesFor(api, 'athletes/revokeAthleteShareLink')).toEqual([]);
  });

  it('a link that is on, made earlier: the address can’t be shown again; "Copy a new link" replaces it and copies it', async () => {
    const { api } = backend({ active: true, createdAt: '2026-12-05T10:00:00Z' });
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Manage Leo’s read-only link' }));
    expect(await within(dialog()).findByText(/on since 5 Dec.*shown only when it is made/)).toBeInTheDocument();
    expect(within(dialog()).queryByTestId('share-url')).toBeNull();
    expect(within(dialog()).queryByRole('link', { name: /Preview/ })).toBeNull();
    await user.click(within(dialog()).getByRole('button', { name: 'Copy a new link' }));
    expect(await within(dialog()).findByTestId('share-url')).toHaveValue(`${window.location.origin}/shared/${CODE}`);
    expect(bodiesFor(api, 'athletes/createAthleteShareLink')).toEqual([{ athleteId: 'leo-id', replace: true }]);
    expect(writeText).toHaveBeenCalledTimes(1);
  });

  it('when copying is blocked the address is selected and the dialog says so', async () => {
    backend();
    writeText.mockRejectedValue(new Error('denied'));
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Share a read-only link for Leo' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Create link' }));
    await within(dialog()).findByTestId('share-url');
    await user.click(within(dialog()).getByRole('button', { name: 'Copy' }));
    expect(await within(dialog()).findByText(/Copying is blocked here, so the address is selected/)).toBeInTheDocument();
    expect(screen.getByTestId('share-url')).toHaveFocus();
  });

  it('a failed create says why in a short line, keeps the dialog and allows another try', async () => {
    mockCommands({
      'athletes/getAthleteShareLink': () => ({ active: false, createdAt: null }),
      'athletes/createAthleteShareLink': () => { throw httpError(500, { errorMessage: 'secret' }); },
    });
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Share a read-only link for Leo' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Create link' }));
    expect(await within(dialog()).findByRole('alert')).not.toHaveTextContent('secret');
    expect(within(dialog()).getByRole('button', { name: 'Create link' })).toBeEnabled();
  });

  it('the code lives only in memory: never in storage, and it is gone when the store resets (sign out)', async () => {
    backend();
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Share a read-only link for Leo' }));
    await user.click(within(dialog()).getByRole('button', { name: 'Create link' }));
    await within(dialog()).findByTestId('share-url');
    expect(JSON.stringify({ ...localStorage })).not.toContain(CODE);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(CODE);
    useShareLinkStore.getState().reset();
    expect(useShareLinkStore.getState().byAthlete).toEqual({});
  });

  it('on phones it is a bottom sheet with the same words', async () => {
    setPhone(true);
    backend();
    const user = setupUser();
    renderAction();
    await user.click(await screen.findByRole('button', { name: 'Share a read-only link for Leo' }));
    await waitFor(() => expect(screen.getByRole('dialog')).toHaveClass('vh-sheet-paper'));
    expect(within(dialog()).getByRole('heading', { name: 'A read-only link for Leo' })).toBeInTheDocument();
  });

  it('Escape closes it and focus goes back to the button that opened it', async () => {
    backend();
    const user = setupUser();
    renderAction();
    const open = await screen.findByRole('button', { name: 'Share a read-only link for Leo' });
    await user.click(open);
    await waitFor(() => expect(within(screen.getByRole('dialog')).getByRole('button', { name: 'Create link' })).toHaveFocus());
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(open).toHaveFocus();
  });
});
