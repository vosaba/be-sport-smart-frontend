import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteDto, AthleteSummaryDto } from '../../api/types';
import MainRoutes from '../../components/MainRoutes';
import { resetClock, setClock } from '../../domain/clock';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useUserStore } from '../../stores/UserStore';
import { type CommandHandler, httpError, mockCommands } from '../../test/apiMock';
import { athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../test/athleteFixtures';
import { evaluateComputationsHandler, resetGuest } from '../../test/guestFixtures';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, type TestAccount } from '../../test/sessions';

import { AppShell } from './AppShell';
import { Bell } from './Bell';
import { playsLine } from './playsLine';
import { SWITCH_TOAST_MS } from './SwitchToast';

// Today's pages are heavy and covered elsewhere; here they only need to show which one rendered.
vi.mock('../../helpers/evaluationErrorHelpers', () => ({ notifyEvaluationFailed: vi.fn() }));
vi.mock('../../pages/SportManager', () => ({ default: () => <div data-testid="page">SportScoreData</div> }));
vi.mock('../../pages/SignPage', () => ({ SignPage: () => <div data-testid="page">SignPage</div> }));

function Probe() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname} data-search={location.search} />;
}

/** More made-up athletes, after the Parker three in family order. */
const extra = (n: number): AthleteSummaryDto[] =>
  ['Noah', 'Zoe', 'Sam', 'Ivy'].slice(0, n).map((name, i) => ({
    ...ava,
    athlete: {
      ...(ava.athlete as AthleteDto), id: `${name.toLowerCase()}-id`, name, colour: (['purple', 'orange', 'teal', 'blue'] as const)[i],
      createdAt: `2026-03-0${i + 1}T09:00:00Z`, plays: [],
    },
  }));

const api = (athletes: AthleteSummaryDto[] = [leo, mia, ava], overrides: Record<string, CommandHandler> = {}) => mockCommands({
  'athletes/getAthletes': () => athletesResponse(athletes),
  'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
  'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
  ...overrides,
});

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

function renderAt(path: string, account: TestAccount = 'parent') {
  setAccount(account);
  const [pathname, search] = path.split('?');
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[{ pathname, search: search ? `?${search}` : '' }]}>
        <AppShell><MainRoutes /></AppShell>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const location = () => screen.getByTestId('location');
const pathIs = (path: string) => waitFor(() => expect(location()).toHaveAttribute('data-path', path));
const tabRow = () => screen.getByRole('navigation', { name: 'Athletes and family' });
// hidden: true: on a sport address the modal sport panel (G2-C4) marks the shell aria-hidden, as it should.
const findTabRow = () => screen.findByRole('navigation', { name: 'Athletes and family', hidden: true });
const tabNames = (row: HTMLElement) => within(row).getAllByRole('link').map((l) => l.getAttribute('aria-label') ?? l.textContent);
const store = () => useAthleteStore.getState();
const toast = () => screen.queryByText(/^Now showing/);

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
});
afterEach(() => {
  resetClock();
  vi.useRealTimers();
});

describe('before the user check', () => {
  it('renders nothing until UserStore.isInitialized', () => {
    const { container } = renderAt('/scorecard', 'loading');
    expect(container.querySelector('.shell')).toBeNull();
    expect(screen.queryByRole('banner')).toBeNull();
    expect(screen.queryByRole('navigation')).toBeNull();
  });
});

describe('guest', () => {
  beforeEach(() => resetGuest({ name: 'Mia', birthYear: 2015, birthMonth: 3, gender: 'Female' }));

  it('desktop: the tabs, the card\'s name and age, Sign in and Create free account coming back here; no bell', async () => {
    api([], { 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/standings', 'guest');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2Fstandings');
    expect(screen.getByRole('link', { name: 'Create free account' })).toHaveAttribute('href', '/sign-up?next=%2Fstandings');
    const nav = screen.getByRole('navigation', { name: 'Product' });
    expect(within(nav).getAllByRole('link').map((l) => l.textContent)).toEqual(expect.arrayContaining(['Scorecard', 'Standings', 'Growth']));
    expect(within(screen.getAllByRole('banner')[0]).getByText(/Mia, 11/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Sign out' })).toBeNull();
    // The logo goes to the home page, not the scorecard.
    expect(screen.getByRole('link', { name: 'Be Sport Smart' })).toHaveAttribute('href', '/');
  });

  it('phone: "Mia’s card" and a Guest tag at the top, Sign in as the last tab, no bell', async () => {
    api([], { 'core/evaluateComputations': evaluateComputationsHandler });
    setPhone(true);
    renderAt('/scorecard', 'guest');
    const tabs = await screen.findByRole('navigation', { name: 'Product' });
    expect(within(tabs).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in?next=%2Fscorecard');
    expect(within(tabs).queryByRole('link', { name: 'Family' })).toBeNull();
    expect(within(screen.getByRole('banner')).getByText('Mia’s card')).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByText('Guest')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
  });
});

describe('no athlete', () => {
  it.each(['/family', '/combine-day'])('%s: no tabs, the email and Sign out, no bottom tabs', async (path) => {
    api([]);
    setPhone(true);
    renderAt(path);
    expect(await screen.findByText('dana@parker.test')).toBeInTheDocument();
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation')).toBeNull();
    expect(location()).toHaveAttribute('data-path', path);
  });

  it('desktop: the logo goes to Family, titled "To Family"', async () => {
    api([]);
    renderAt('/family');
    await screen.findByText('dana@parker.test');
    expect(within(screen.getByRole('banner')).getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    const logo = screen.getByRole('link', { name: 'Be Sport Smart' });
    expect(logo).toHaveAttribute('href', '/family');
    expect(logo).toHaveAttribute('title', 'To Family');
    expect(screen.queryByRole('navigation', { name: 'Athletes and family' })).toBeNull();
  });

  it('signs out to the sign-in page', async () => {
    api([]);
    const original = useUserStore.getState().signOut;
    const signOut = vi.fn(() => Promise.resolve(undefined));
    useUserStore.setState({ signOut });
    try {
      renderAt('/family');
      fireEvent.click(within(await screen.findByRole('banner')).getByRole('button', { name: 'Sign out' }));
      await pathIs('/sign-in');
      expect(signOut).toHaveBeenCalled();
    } finally {
      useUserStore.setState({ signOut: original });
    }
  });
});

describe('athletes loading and failed', () => {
  it('loading: skeleton tabs and no redirect', async () => {
    api([], { 'athletes/getAthletes': () => new Promise(() => undefined) });
    renderAt('/standings');
    const row = await findTabRow();
    expect(row).toHaveAttribute('aria-busy', 'true');
    expect(within(row).getByRole('status')).toHaveTextContent('Loading your athletes');
    expect(within(row).getAllByRole('link')).toHaveLength(1); // only Family
    expect(location()).toHaveAttribute('data-path', '/standings');
  });

  it('GetAthletes failure: "Try again", no tab row, no redirect, never the no-athlete variant', async () => {
    api([], { 'athletes/getAthletes': () => { throw httpError(500); } });
    renderAt('/scorecard');
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Athletes and family' })).toBeNull();
    expect(screen.queryByText('dana@parker.test')).toBeNull();
    expect(screen.getByRole('navigation', { name: 'Product' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/scorecard');
  });
});

describe('staff and admin', () => {
  it('an Admin-only account gets the staff bar; /scorecard goes to /sport-score-data; GetAthletes is never called', async () => {
    const spy = api();
    setAccount('staff');
    renderAt('/scorecard', 'staff');
    await pathIs('/sport-score-data');
    const nav = screen.getByRole('navigation', { name: 'Product' });
    expect(within(nav).getByRole('link', { name: 'Sport score data' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    expect(screen.getByText('dana@parker.test')).toBeInTheDocument();
    const logo = screen.getByRole('link', { name: 'Be Sport Smart' });
    expect(logo).toHaveAttribute('href', '/sport-score-data');
    expect(screen.queryByRole('navigation', { name: 'Athletes and family' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Scorecard' })).toBeNull();
    expect(spy).not.toHaveBeenCalled();
  });

  it('staff on a phone: the admin link, Sign out, no bottom tabs', async () => {
    api();
    setPhone(true);
    renderAt('/sport-score-data', 'staff');
    expect(await screen.findByRole('button', { name: 'Sign out' })).toBeInTheDocument();
    const nav = screen.getByRole('navigation', { name: 'Product' });
    expect(within(nav).getAllByRole('link')).toHaveLength(2);
    expect(within(nav).getByRole('link', { name: 'Sport score data' })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Combine Day admin' })).toHaveAttribute('href', '/admin/combine-day');
    expect(screen.queryByRole('link', { name: 'Scorecard' })).toBeNull();
  });

  it('a parent who is also Admin gets the Admin menu', async () => {
    api();
    renderAt('/scorecard', 'parentAdmin');
    await findTabRow();
    const admin = screen.getByRole('button', { name: 'Admin' });
    expect(admin).toHaveAttribute('aria-haspopup', 'menu');
    fireEvent.click(admin);
    const menu = await screen.findByRole('menu', { name: 'Admin' });
    expect(within(menu).getByRole('menuitem', { name: 'Sport score data' })).toHaveAttribute('href', '/sport-score-data');
    expect(within(menu).getByRole('menuitem', { name: 'Combine Day admin' })).toHaveAttribute('href', '/admin/combine-day');
  });

  it('a parent without the Admin role has no Admin menu', async () => {
    api();
    renderAt('/scorecard');
    await findTabRow();
    expect(screen.queryByRole('button', { name: 'Admin' })).toBeNull();
  });
});

describe('one athlete', () => {
  it('no tab row; "Profile" in the bar goes to /family', async () => {
    api([mia]);
    renderAt('/scorecard');
    const profile = await screen.findByRole('link', { name: 'Profile' });
    expect(profile).toHaveAttribute('href', '/family');
    expect(screen.queryByRole('navigation', { name: 'Athletes and family' })).toBeNull();
    const logo = screen.getByRole('link', { name: 'Be Sport Smart' });
    expect(logo).toHaveAttribute('href', '/scorecard');
    expect(logo).toHaveAttribute('title', 'To Mia’s scorecard');
  });

  it('phone: a plain "Mia" chip (no button) and "Profile" as the fifth bottom tab', async () => {
    api([mia]);
    setPhone(true);
    renderAt('/scorecard');
    const bottom = await screen.findByRole('navigation', { name: 'Product' });
    expect(within(bottom).getAllByRole('link').map((l) => l.textContent)).toEqual(['Scorecard', 'Standings', 'Growth', 'Combine', 'Profile']);
    expect(screen.getByText('Mia')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Switch/ })).toBeNull();
  });
});

describe('two or more athletes', () => {
  it('two: two tabs in family order, then Family', async () => {
    api([mia, leo]);
    renderAt('/scorecard');
    const row = await findTabRow();
    expect(tabNames(row)).toEqual(['Leo, 14', 'Mia, 11', 'Family']);
  });

  it('three: tabs in family order, the current raised with aria-current, Family last', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard');
    const row = await findTabRow();
    await waitFor(() => expect(within(row).getByRole('link', { name: 'Mia, 11' })).toHaveAttribute('aria-current', 'true'));
    expect(tabNames(row)).toEqual(['Leo, 14', 'Mia, 11', 'Ava, 9', 'Family']);
    expect(within(row).getByRole('link', { name: 'Leo, 14' })).not.toHaveAttribute('aria-current');
    expect(within(row).getByRole('link', { name: 'Family' })).not.toHaveAttribute('aria-current');
    const logo = screen.getByRole('link', { name: 'Be Sport Smart' });
    expect(logo).toHaveAttribute('href', '/scorecard');
    expect(logo).toHaveAttribute('title', 'To Mia’s scorecard');
  });

  it('the product nav marks the active page, Standings for one sport too', async () => {
    api();
    renderAt('/standings/volleyball');
    await findTabRow();
    const nav = screen.getByRole('navigation', { name: 'Product', hidden: true });
    expect(within(nav).getByRole('link', { name: 'Standings', hidden: true })).toHaveAttribute('aria-current', 'page');
    expect(within(nav).getByRole('link', { name: 'Scorecard', hidden: true })).not.toHaveAttribute('aria-current');
  });

  it.each(['/family', '/combine-day'])('%s: no athlete tab is raised; Family is', async (path) => {
    api();
    renderAt(path);
    const row = await findTabRow();
    expect(within(row).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'true');
    for (const name of ['Leo, 14', 'Mia, 11', 'Ava, 9']) {
      expect(within(row).getByRole('link', { name })).not.toHaveAttribute('aria-current');
    }
  });

  it('/sports/volleyball (public, no child; G2-C6): no athlete tab is raised, and a tab opens that athlete\'s scorecard', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/sports/volleyball');
    const row = await findTabRow();
    for (const name of ['Leo, 14', 'Mia, 11', 'Ava, 9', 'Family']) {
      expect(within(row).getByRole('link', { name })).not.toHaveAttribute('aria-current');
    }
    expect(within(row).getByRole('link', { name: 'Leo, 14' })).toHaveAttribute('href', '/scorecard?a=leo-id');
  });

  it('a long name is cut short with its full name as the title', async () => {
    api([leo, { ...mia, athlete: { ...(mia.athlete as AthleteDto), name: 'Maximiliana-Josefina' } }]);
    renderAt('/scorecard');
    const row = await findTabRow();
    expect(within(row).getByRole('link', { name: 'Maximiliana-Josefina, 11' })).toHaveAttribute('title', 'Maximiliana-Josefina');
    expect(within(row).getByRole('link', { name: 'Leo, 14' })).not.toHaveAttribute('title');
  });
});

describe('switching', () => {
  it('a tab on /standings/volleyball keeps the page and changes the athlete, without a toast', async () => {
    api();
    renderAt('/standings/volleyball');
    const row = await findTabRow();
    await waitFor(() => expect(store().selectedAthleteId).toBe('leo-id'));
    const tab = within(row).getByRole('link', { name: 'Ava, 9', hidden: true });
    expect(tab).toHaveAttribute('href', '/standings/volleyball?a=ava-id');
    fireEvent.click(tab);
    expect(store().selectedAthleteId).toBe('ava-id');
    expect(store().lastSwitch?.source).toBe('tab');
    expect(location()).toHaveAttribute('data-path', '/standings/volleyball');
    expect(location()).toHaveAttribute('data-search', '');
    await waitFor(() => expect(within(row).getByRole('link', { name: 'Ava, 9', hidden: true })).toHaveAttribute('aria-current', 'true'));
    expect(toast()).toBeNull();
  });

  it('a tab on /family opens that athlete\'s scorecard', async () => {
    api();
    renderAt('/family');
    const row = await findTabRow();
    const tab = within(row).getByRole('link', { name: 'Mia, 11' });
    expect(tab).toHaveAttribute('href', '/scorecard?a=mia-id');
    fireEvent.click(tab);
    await pathIs('/scorecard');
    expect(store().selectedAthleteId).toBe('mia-id');
    expect(toast()).toBeNull();
  });

  it('/scorecard?a=<leoId> shows "Now showing Leo"', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard?a=leo-id');
    expect(await screen.findByText('Now showing Leo')).toBeInTheDocument();
    expect(screen.getByText('Now showing Leo').closest('[role="status"]')).not.toBeNull();
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(within(tabRow()).getByRole('link', { name: 'Leo, 14' })).toHaveAttribute('aria-current', 'true');
  });

  it('/combine-day?a=<leoId> shows no toast and raises no athlete tab', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/combine-day?a=leo-id');
    const row = await findTabRow();
    await waitFor(() => expect(location()).toHaveAttribute('data-search', ''));
    expect(store().selectedAthleteId).toBe('mia-id');
    expect(within(row).getByRole('link', { name: 'Leo, 14' })).not.toHaveAttribute('aria-current');
    expect(within(row).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'true');
    expect(toast()).toBeNull();
  });

  it('selectAthlete(leo, "link") from outside the shell shows the toast; "tab" does not; ✕ closes it', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/growth');
    await findTabRow();
    act(() => { store().selectAthlete('ava-id', 'tab'); });
    expect(toast()).toBeNull();
    act(() => { store().selectAthlete('leo-id', 'link'); });
    expect(await screen.findByText('Now showing Leo')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Close' }));
    expect(toast()).toBeNull();
  });

  it('a notification switch shows the toast, which hides itself after 4 s', async () => {
    api();
    renderAt('/scorecard');
    await findTabRow();
    await waitFor(() => expect(store().selectedAthleteId).toBe('leo-id'));
    vi.useFakeTimers();
    act(() => { store().selectAthlete('ava-id', 'notification'); });
    expect(screen.getByText('Now showing Ava')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(SWITCH_TOAST_MS - 100); });
    expect(screen.getByText('Now showing Ava')).toBeInTheDocument();
    act(() => { vi.advanceTimersByTime(200); });
    expect(toast()).toBeNull();
  });

  it('selecting the athlete already shown says nothing', async () => {
    api();
    renderAt('/scorecard');
    await findTabRow();
    await waitFor(() => expect(store().selectedAthleteId).toBe('leo-id'));
    act(() => { store().selectAthlete('leo-id', 'link'); });
    expect(toast()).toBeNull();
  });

  it('a tab switch hides a toast that is showing', async () => {
    api();
    renderAt('/scorecard');
    const row = await findTabRow();
    await waitFor(() => expect(store().selectedAthleteId).toBe('leo-id'));
    act(() => { store().selectAthlete('ava-id', 'link'); });
    expect(screen.getByText('Now showing Ava')).toBeInTheDocument();
    fireEvent.click(within(row).getByRole('link', { name: 'Mia, 11' }));
    expect(toast()).toBeNull();
  });
});

describe('seven or more athletes (desktop menu)', () => {
  const seven = () => [leo, mia, ava, ...extra(4)];

  it('the pill names the current athlete and opens the switch menu', async () => {
    api(seven());
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard');
    const row = await findTabRow();
    const pill = await within(row).findByRole('button', { name: 'Athlete: Mia, 11. Switch athlete' });
    expect(pill).toHaveAttribute('aria-haspopup', 'menu');
    expect(within(row).queryByRole('link', { name: 'Leo, 14' })).toBeNull();
    fireEvent.click(pill);
    const menu = await screen.findByRole('menu', { name: 'Switch athlete' });
    const radios = within(menu).getAllByRole('menuitemradio');
    expect(radios).toHaveLength(7);
    expect(within(menu).getByRole('menuitemradio', { name: /Mia, 11/ })).toHaveAttribute('aria-checked', 'true');
    expect(within(menu).getByRole('menuitemradio', { name: /Leo, 14/ })).toHaveAttribute('aria-checked', 'false');
    expect(within(menu).getByRole('menuitemradio', { name: /Leo, 14/ })).toHaveTextContent('volleyball · setter');
    expect(within(menu).getByRole('menuitem', { name: /Family/ })).toHaveTextContent('my athletes and account');
    expect(within(menu).queryByText(/Add athlete/)).toBeNull();
    expect(menu).toHaveTextContent('Switching closes any open entry slip and says who is showing now.');

    fireEvent.click(within(menu).getByRole('menuitemradio', { name: /Leo, 14/ }));
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch?.source).toBe('avatar');
    expect(await screen.findByText('Now showing Leo')).toBeInTheDocument();
  });

  it.each(['/family', '/combine-day'])('%s: the pill reads "Family"', async (path) => {
    api(seven());
    renderAt(path);
    const row = await findTabRow();
    expect(await within(row).findByRole('button', { name: 'Family. Switch athlete' })).toHaveTextContent('Family');
    expect(within(row).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'true');
  });

  it('six athletes still get tabs', async () => {
    api([leo, mia, ava, ...extra(3)]);
    renderAt('/scorecard');
    const row = await findTabRow();
    expect(within(row).getAllByRole('link')).toHaveLength(7);
    expect(within(row).queryByRole('button')).toBeNull();
  });
});

describe('phone', () => {
  beforeEach(() => setPhone(true));

  it('three athletes: the current one spelled out, the others as avatar buttons; five bottom tabs', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard');
    expect(await screen.findByText('Mia, 11')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Leo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Ava' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Switch to Mia' })).toBeNull();
    const bottom = screen.getByRole('navigation', { name: 'Product' });
    expect(within(bottom).getAllByRole('link').map((l) => l.textContent)).toEqual(['Scorecard', 'Standings', 'Growth', 'Combine', 'Family']);
    expect(within(bottom).getByRole('link', { name: 'Scorecard' })).toHaveAttribute('aria-current', 'page');
    expect(screen.queryByRole('navigation', { name: 'Athletes and family' })).toBeNull();
  });

  it('an avatar tap switches and toasts', async () => {
    api();
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/standings');
    fireEvent.click(await screen.findByRole('button', { name: 'Switch to Leo' }));
    expect(store().selectedAthleteId).toBe('leo-id');
    expect(store().lastSwitch?.source).toBe('avatar');
    expect(await screen.findByText('Now showing Leo')).toBeInTheDocument();
    expect(screen.getByText('Leo, 14')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Mia' })).toBeInTheDocument();
    expect(location()).toHaveAttribute('data-path', '/standings');
  });

  it('family-wide page: every athlete is an avatar that opens their scorecard', async () => {
    api();
    renderAt('/family');
    expect(await screen.findByRole('button', { name: 'Switch to Leo' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Mia' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Switch to Ava' })).toBeInTheDocument();
    expect(within(screen.getByRole('navigation', { name: 'Product' })).getByRole('link', { name: 'Family' })).toHaveAttribute('aria-current', 'page');
    fireEvent.click(screen.getByRole('button', { name: 'Switch to Ava' }));
    await pathIs('/scorecard');
    expect(store().selectedAthleteId).toBe('ava-id');
  });

  it('five athletes: a pill opening "Who are we looking at?"', async () => {
    api([leo, mia, ava, ...extra(2)]);
    localStorage.setItem('bss.selectedAthlete.parent-a', 'mia-id');
    renderAt('/scorecard');
    const pill = await screen.findByRole('button', { name: 'Athlete: Mia, 11. Switch athlete' });
    expect(pill).toHaveAttribute('aria-haspopup', 'dialog');
    expect(screen.queryByRole('button', { name: 'Switch to Leo' })).toBeNull();
    fireEvent.click(pill);
    const sheet = await screen.findByRole('dialog', { name: 'Who are we looking at?' });
    expect(within(sheet).getByRole('button', { name: /Mia, 11/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(sheet).getByRole('button', { name: /Leo, 14/ })).toHaveAttribute('aria-pressed', 'false');
    expect(within(sheet).getByRole('button', { name: 'Family' })).toBeInTheDocument();
    expect(within(sheet).queryByText(/Add athlete/)).toBeNull();
    expect(sheet).toHaveTextContent('Switching closes any open entry slip.');
    fireEvent.click(within(sheet).getByRole('button', { name: /Ava, 9/ }));
    expect(store().selectedAthleteId).toBe('ava-id');
    expect(await screen.findByText('Now showing Ava')).toBeInTheDocument();
  });

  it('five athletes on a family-wide page: the pill reads "Family"', async () => {
    api([leo, mia, ava, ...extra(2)]);
    renderAt('/combine-day');
    expect(await screen.findByRole('button', { name: 'Family. Switch athlete' })).toBeInTheDocument();
  });
});

describe('bell and keyboard', () => {
  it('without the notifications prop the shell draws no bell (G1-C7 passes it from MainLayout)', async () => {
    api();
    renderAt('/scorecard');
    await findTabRow();
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
  });

  it('Bell: label with the count, badge, and the label without new ones', () => {
    const onToggle = vi.fn();
    const { rerender } = render(<I18nextProvider i18n={i18nForTests}><Bell unread={2} open={false} onToggle={onToggle} /></I18nextProvider>);
    const bell = screen.getByRole('button', { name: 'Notifications, 2 new' });
    expect(bell).toHaveTextContent('2');
    expect(bell).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(bell);
    expect(onToggle).toHaveBeenCalled();
    rerender(<I18nextProvider i18n={i18nForTests}><Bell unread={0} open onToggle={onToggle} /></I18nextProvider>);
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('button', { name: 'Notifications' })).toHaveTextContent('');
  });

  it('every control of the bar and the tab row is reachable with Tab, and Enter on a tab switches', async () => {
    api();
    renderAt('/scorecard', 'parentAdmin');
    const row = await findTabRow();
    const user = userEvent.setup();
    const expected = [
      screen.getByRole('link', { name: 'Be Sport Smart' }),
      ...within(screen.getByRole('navigation', { name: 'Product' })).getAllByRole('link'),
      screen.getByRole('button', { name: 'Admin' }),
      ...within(row).getAllByRole('link'),
    ];
    // G4-C7: no avatar menu in the bar any more; the account lives on Family.
    expect(screen.queryByRole('button', { name: 'Account' })).toBeNull();
    const reached: Element[] = [];
    for (let i = 0; i < expected.length; i++) {
      await user.tab();
      reached.push(document.activeElement as Element);
    }
    expect(reached).toEqual(expected);
    const ava = within(row).getByRole('link', { name: 'Ava, 9' });
    ava.focus();
    await user.keyboard('{Enter}');
    expect(store().selectedAthleteId).toBe('ava-id');
  });
});

describe('playsLine', () => {
  it('reads sports and positions from catalogue keys', () => {
    expect(playsLine([{ sport: 'volleyball', position: 'volleyball_setter' }])).toBe('volleyball · setter');
    expect(playsLine([{ sport: 'swimming', position: null }])).toBe('swimming');
    expect(playsLine([{ sport: 'team_handball', position: null }, { sport: 'soccer', position: 'goalkeeper' }])).toBe('team handball, soccer · goalkeeper');
    expect(playsLine([])).toBe('');
  });
});
