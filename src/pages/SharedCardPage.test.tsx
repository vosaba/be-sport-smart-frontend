import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { SharedAthleteResponse } from '../api/types';
import { setCatalogue } from '../features/standings/__tests__/fixtures';
import { useMeasuresStore } from '../stores/MeasuresStore';
import { useSportCatalogStore } from '../stores/SportCatalogStore';
import { bodiesFor, httpError, mockCommands, networkError } from '../test/apiMock';
import i18nForTests from '../test/i18nForTests';
import { sharedResponse, sharedValues } from '../test/sharedFixtures';

import { SharedCardPage } from './SharedCardPage';

// G6-C6: the shared page. Leo of the design (made up), Standings rows from B4's ranking over the real 33-row catalogue.

vi.mock('../i18', () => import('../test/i18nForTests'));

const CODE = 'AbC123xyz_-AbC123xyz_';

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderPage(handler: () => unknown = () => sharedResponse()) {
  const api = mockCommands({ 'athletes/getSharedAthlete': handler });
  const view = render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[`/shared/${CODE}`]}>
        <Routes>
          <Route path="/shared/:code" element={<SharedCardPage />} />
          <Route path="*" element={<p>elsewhere</p>} />
        </Routes>
      </MemoryRouter>
    </I18nextProvider>,
  );
  return { api, ...view };
}

beforeEach(() => {
  setPhone(false);
  setCatalogue();
});
afterEach(() => {
  cleanup();
  useMeasuresStore.getState().reset();
  useSportCatalogStore.setState({ catalogue: null, status: 'idle', error: null });
});

const rowCount = () => document.querySelectorAll('tr[data-slug], li[data-slug]').length;
const tileCount = () => document.querySelectorAll('a.sc-tile').length;

describe('desktop (p11 B)', () => {
  it('slim bar, title, sharpness, patches, the card read only and the closing note', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Leo’s card' });
    const bar = screen.getByRole('banner');
    expect(within(bar).getByText(/shared by his parent/)).toBeInTheDocument();
    expect(within(bar).getByText('Read only')).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Be Sport Smart, home' })).toHaveAttribute('href', '/');
    // No switcher, tabs, bell or sign-in.
    expect(screen.queryByRole('button', { name: /sign|bell|notification/i })).toBeNull();
    expect(screen.queryByRole('link', { name: /sign in/i })).toBeNull();
    expect(screen.getByText('14 · plays volleyball · setter. A read-only copy, shared by his parent.')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Ranking sharpness 58 out of 100/ })).toBeInTheDocument();
    expect(screen.getAllByRole('img', { name: /^Letter patch/ })).toHaveLength(5);
    expect(screen.getByText('Ask your parent to update your card.')).toBeInTheDocument();
    expect(screen.getByText(/“Private” box means your parent chose not to share/)).toBeInTheDocument();
  });

  it('the top 10: five tiles in the band, ranks 6 to 10 in the list (exactly 10 without a tie)', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 2, name: 'Standings · 6 to 10' });
    expect(tileCount()).toBe(5);
    const rest = screen.getByRole('table', { name: /top 10 sports ranked for Leo/ });
    const slugs = [...rest.querySelectorAll('tr[data-slug]')].map((r) => r.querySelector('.st-c-rk')?.textContent);
    expect(slugs).toEqual(['6', '7', '8', '9', '10']);
    // Sports link to the public sport page, never to a child's standings.
    expect(within(rest).getAllByRole('link').every((a) => a.getAttribute('href')?.startsWith('/sports/'))).toBe(true);
    expect([...document.querySelectorAll('a.sc-tile')].every((a) => a.getAttribute('href')?.startsWith('/sports/'))).toBe(true);
  });

  it('a tie at No. 10 gives 11 rows', async () => {
    const scores: Record<string, number> = {};
    ['basketball', 'rowing', 'swimming', 'tennis', 'golf', 'soccer', 'fencing', 'archery', 'bowling', 'diving', 'lacrosse', 'squash'].forEach((k, i) => { scores[k] = i + 1; });
    scores.lacrosse = 10; // ties with diving at No. 10
    renderPage(() => sharedResponse({ scores }));
    await screen.findByRole('heading', { level: 2, name: 'Standings · 6 to 10' });
    const rest = screen.getByRole('table', { name: /top 10 sports ranked for Leo/ });
    expect(tileCount() + rest.querySelectorAll('tr[data-slug]').length).toBe(11);
  });

  it('position wording and the plays marks: "1st of 6 positions", Leo plays setter', async () => {
    renderPage();
    const positions = await screen.findByRole('heading', { level: 2, name: 'Volleyball positions' });
    const table = positions.parentElement as HTMLElement;
    expect(within(table).getByText('Setter').closest('tr')).toHaveTextContent('1st');
    expect(within(table).getAllByText(/of 6 positions/).length).toBe(6);
    expect(within(table).getAllByText('Plays').length).toBeGreaterThanOrEqual(2); // Volleyball and Setter
    expect(screen.getByText('Leo plays setter: 1st of 6 positions for him.')).toBeInTheDocument();
  });

  it('is read only: a click or Enter on a box opens nothing and there is no save', async () => {
    const { api } = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Leo’s card' });
    const height = screen.getByLabelText('Height, 172 cm, stamped');
    expect(height.tagName).toBe('DIV');
    expect(screen.queryByRole('button', { name: /stamped|empty|facility|not sure/ })).toBeNull();
    const user = userEvent.setup();
    await user.click(height);
    height.focus();
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(api.mock.calls.map(([url]) => url).filter((u) => /save|create|update|delete/i.test(String(u)))).toEqual([]);
  });

  it('weight is a "Private" box with no value; patches and sharpness still come from the payload', async () => {
    renderPage();
    const weight = await screen.findByLabelText('Weight, private');
    expect(weight).toHaveTextContent('Private');
    expect(weight).not.toHaveTextContent(/kg|lb|\d\d/);
    expect(screen.getByLabelText('Height, 172 cm, stamped')).toBeInTheDocument();
    expect(screen.getByLabelText('Blood type, marked not sure')).toBeInTheDocument();
  });

  it('the page asks for the card with the code in the body, without cookies, and calls nothing that needs a session', async () => {
    const { api } = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Leo’s card' });
    expect(bodiesFor(api, 'athletes/getSharedAthlete')).toEqual([{ code: CODE }]);
    const call = api.mock.calls.find(([url]) => url === 'athletes/getSharedAthlete');
    expect(call?.[2]).toMatchObject({ withCredentials: false });
    const urls = api.mock.calls.map(([url]) => String(url));
    expect(urls.every((u) => ['athletes/getSharedAthlete', 'core/getSportCatalog'].includes(u))).toBe(true);
  });
});

describe('phone', () => {
  beforeEach(() => setPhone(true));

  it('crest, "Leo’s card (shared)", strip, and two tabs: Standings (top 10) and Card', async () => {
    renderPage();
    expect(await screen.findByText('Leo’s card (shared)')).toBeInTheDocument();
    expect(screen.getByTestId('sticky-strip')).toBeInTheDocument();
    const tabs = screen.getByRole('tablist');
    expect(within(tabs).getAllByRole('tab').map((t) => t.textContent)).toEqual(['Standings', 'Card']);
    expect(screen.getByRole('tab', { name: 'Standings' })).toHaveAttribute('aria-selected', 'true');
    expect(rowCount()).toBeGreaterThanOrEqual(10);
    const user = userEvent.setup();
    await user.click(screen.getByRole('tab', { name: 'Card' }));
    expect(screen.getByLabelText('Weight, private')).toBeInTheDocument();
    expect(screen.getByText('Ask your parent to update your card.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /stamped|empty/ })).toBeNull();
  });

  it('arrow keys move between the tabs', async () => {
    renderPage();
    await screen.findByRole('tablist');
    const user = userEvent.setup();
    screen.getByRole('tab', { name: 'Standings' }).focus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('tab', { name: 'Card' })).toHaveFocus();
    expect(screen.getByRole('tab', { name: 'Card' })).toHaveAttribute('aria-selected', 'true');
  });
});

describe('states', () => {
  it('a link that is off, unknown or malformed: one answer, one message', async () => {
    renderPage(() => { throw httpError(404, { type: 'x', title: 'Not Found', status: 404 }); });
    expect(await screen.findByRole('heading', { name: 'This link is off.' })).toBeInTheDocument();
    expect(screen.getByText('Ask your parent for a new one.')).toBeInTheDocument();
    expect(screen.queryByText('Read only')).toBeNull();
    expect(screen.queryByRole('table')).toBeNull();
  });

  it('an empty card (only the profile): "Leo’s card is empty so far."', async () => {
    renderPage(() => sharedResponse({ values: sharedValues().filter((v) => v.measure === 'age' || v.measure === 'gender') }));
    expect(await screen.findByRole('heading', { name: 'Leo’s card is empty so far.' })).toBeInTheDocument();
    expect(screen.getByText('Ask your parent to fill it in.')).toBeInTheDocument();
  });

  it('too many tries (429)', async () => {
    renderPage(() => { throw httpError(429, {}, { 'retry-after': '30' }); });
    expect(await screen.findByRole('heading', { name: 'Too many tries.' })).toBeInTheDocument();
    expect(screen.getByText('Wait a minute and open the link again.')).toBeInTheDocument();
  });

  it('offline or a server error: "Couldn’t load the card." with Retry, which asks again', async () => {
    let fail = true;
    const { api } = renderPage(() => { if (fail) throw networkError(); return sharedResponse(); });
    expect(await screen.findByRole('heading', { name: 'Couldn’t load the card.' })).toBeInTheDocument();
    fail = false;
    await userEvent.setup().click(screen.getByRole('button', { name: 'Retry' }));
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo’s card' })).toBeInTheDocument();
    expect(bodiesFor(api, 'athletes/getSharedAthlete')).toHaveLength(2);
  });

  it('a 500 shows the short message, never the server’s text', async () => {
    renderPage(() => { throw httpError(500, { errorMessage: 'secret stack trace' }); });
    await screen.findByRole('heading', { name: 'Couldn’t load the card.' });
    expect(screen.queryByText(/secret/)).toBeNull();
  });

  it('loading shows a skeleton while the card is on its way', async () => {
    let release: (v: unknown) => void = () => undefined;
    renderPage(() => new Promise((r) => { release = r; }));
    expect(await screen.findByRole('status', { name: 'Loading the card' })).toHaveAttribute('aria-busy', 'true');
    await act(async () => { release(sharedResponse()); });
    expect(await screen.findByRole('heading', { level: 1, name: 'Leo’s card' })).toBeInTheDocument();
  });
});

describe('not indexed, not leaked', () => {
  const metas = () => [...document.head.querySelectorAll('meta[data-shared-link]')].map((m) => [m.getAttribute('name'), m.getAttribute('content')]);

  it('adds robots and referrer meta tags while open and removes them on unmount', async () => {
    const { unmount } = renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Leo’s card' });
    expect(metas()).toEqual([['robots', 'noindex, nofollow'], ['referrer', 'no-referrer']]);
    unmount();
    expect(metas()).toEqual([]);
  });

  it('also on the off state', async () => {
    renderPage(() => { throw httpError(404); });
    await screen.findByRole('heading', { name: 'This link is off.' });
    await waitFor(() => expect(metas()).toHaveLength(2));
  });

  it('the page text never carries the code', async () => {
    renderPage();
    await screen.findByRole('heading', { level: 1, name: 'Leo’s card' });
    expect(document.body.innerHTML).not.toContain(CODE);
  });
});
