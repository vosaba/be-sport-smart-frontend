import { act, cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { AthleteSummaryDto } from '../../api/types';
import { resetClock, setClock } from '../../domain/clock';
import { AthleteSync } from '../../routing/AthleteSync';
import { useAthleteStore } from '../../stores/AthleteStore';
import { bodiesFor, httpError, mockCommands } from '../../test/apiMock';
import { athletesResponse, ava, evaluationResponse, leo, mia, valuesResponse } from '../../test/athleteFixtures';
import { evaluateComputationsHandler, resetGuest } from '../../test/guestFixtures';
import i18nForTests from '../../test/i18nForTests';
import { setAccount, type TestAccount } from '../../test/sessions';
import { openEntrySlip } from '../scorecard/entrySlipStore';
import { AppShell } from '../shell/AppShell';

import { useNotificationsStore } from './notificationsStore';
import { resetServerSource } from './serverSource';
import { DEFAULT_NOTIFICATION_SOURCES } from './sources';
import { useNotificationsBell } from './useNotificationsBell';

// The bell and its panel inside shell B (G1-C7), against a mocked API and a fixed clock (5 Dec 2026), with the
// sources the app registers: since G5-C4 the server's (GetNotifications; a small fake server below keeps read state).
// Fixtures: Ava's last height 5 Sep (due 4 Dec: the server has her MeasureAgain item), Leo's and Mia's 12 Sep (not
// due). The entry slip itself is G1-C5's; here we check that "measure again" asks for Ava's Height slip after
// switching to her on /scorecard.

vi.mock('../scorecard/entrySlipStore', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../scorecard/entrySlipStore')>();
  return { ...actual, openEntrySlip: vi.fn(() => Promise.resolve({ saved: false })) };
});

function Page() {
  const location = useLocation();
  return <output data-testid="location" data-path={location.pathname}>{location.pathname}</output>;
}

function Harness() {
  const notifications = useNotificationsBell();
  return (
    <AppShell notifications={notifications}>
      <AthleteSync />
      <Routes><Route path="*" element={<Page />} /></Routes>
    </AppShell>
  );
}

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** What G5-C3's MeasureAgainJob wrote for Ava (due 4 Dec, the job ran on 5 Dec). */
const avaMeasureAgain = () => ({
  id: 'n-ava', key: 'measure-again:ava-id:2026-09-05', type: 'MeasureAgain', kind: 'measureAgain', category: 'MeasureAgain',
  athleteId: 'ava-id', createdAt: '2026-12-05T14:00:05Z', read: false, data: { lastMeasuredOn: '2026-09-05', dueOn: '2026-12-04' },
});
type FakeItem = ReturnType<typeof avaMeasureAgain>;
/** The fake server's notifications and read state (it outlives a "reload"). */
const server = { items: [] as FakeItem[], fail: false };

const notificationHandlers = {
  'notifications/getNotifications': () => {
    if (server.fail) throw httpError(500);
    return { unreadCount: server.items.filter((i) => !i.read).length, items: server.items.map((i) => ({ ...i })) };
  },
  'notifications/markNotificationsRead': (b: Record<string, unknown>) => {
    const keys = (b.keys as string[] | undefined) ?? [];
    server.items = server.items.map((i) => (keys.length === 0 || keys.includes(i.key) ? { ...i, read: true } : i));
    return undefined;
  },
};

const api = (athletes: AthleteSummaryDto[] = [leo, mia, ava], remeasureAfterDays = 90) => {
  server.items = athletes.includes(ava) ? [avaMeasureAgain()] : [];
  return mockCommands({
    'athletes/getAthletes': () => athletesResponse(athletes, remeasureAfterDays),
    'athletes/getAthleteValues': (b) => valuesResponse(b.athleteId as string),
    'athletes/evaluateAthlete': (b) => evaluationResponse(b.athleteId as string),
    ...notificationHandlers,
  });
};

function renderAt(path = '/scorecard', account: TestAccount = 'parent') {
  setAccount(account);
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}><Harness /></MemoryRouter>
    </I18nextProvider>,
  );
}

const findBell = (name: string | RegExp = /^Notifications/) => screen.findByRole('button', { name });
const panel = () => screen.getByRole('dialog', { name: 'Notifications' });
const path = () => screen.getByTestId('location').getAttribute('data-path');

beforeEach(() => {
  localStorage.clear();
  setClock(() => new Date(2026, 11, 5, 12));
  setPhone(false);
  useNotificationsStore.getState().stop();
  useNotificationsStore.getState().setSources(DEFAULT_NOTIFICATION_SOURCES);
  resetServerSource();
  server.items = [];
  server.fail = false;
  vi.mocked(openEntrySlip).mockClear();
});
afterEach(() => {
  resetClock();
});

describe('the bell', () => {
  it('shows a badge for Ava\'s measure-again item: "Notifications, 1 new"', async () => {
    api();
    renderAt();
    const bell = await findBell('Notifications, 1 new');
    expect(bell).toHaveTextContent('1');
    expect(bell).toHaveAttribute('aria-haspopup', 'dialog');
    expect(bell).toHaveAttribute('aria-expanded', 'false');
  });

  it('nothing due: "Notifications" without a badge', async () => {
    api([leo, mia]);
    renderAt();
    expect(await findBell('Notifications')).toHaveTextContent('');
  });

  it('guests and staff: GetNotifications is never called (G5-C4)', async () => {
    resetGuest(undefined, true);
    const spy = mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler, ...notificationHandlers });
    renderAt('/scorecard', 'guest');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    cleanup();
    renderAt('/sport-score-data', 'staff');
    await act(() => new Promise((resolve) => setTimeout(resolve, 20)));
    expect(bodiesFor(spy, 'notifications/getNotifications')).toEqual([]);
    expect(useNotificationsStore.getState().status).toBe('idle');
  });

  it('no bell for guests and staff', async () => {
    resetGuest(undefined, true);
    mockCommands({ 'core/evaluateComputations': evaluateComputationsHandler });
    renderAt('/scorecard', 'guest');
    expect(await screen.findByRole('link', { name: 'Sign in' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Notifications/ })).toBeNull();
  });
});

describe('the panel (desktop)', () => {
  it('opens as a dialog: title, Mark all read, Ava\'s group in her colour with the item, time and the note', async () => {
    api();
    renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    const dialog = panel();
    expect(within(dialog).getByRole('heading', { level: 2, name: 'Notifications' })).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Mark all read' })).toBeInTheDocument();
    const group = within(dialog).getByRole('region', { name: 'Ava' });
    expect(group.style.getPropertyValue('--kc')).toBe('var(--athlete-green)');
    const item = within(group).getByRole('button', { name: /Time to measure Ava again/ });
    expect(item).toHaveTextContent('Her last height is from 5 Sep. Kids grow; the card should too.');
    expect(item).toHaveTextContent('New:');
    expect(item).toHaveClass('nt-i--unread');
    expect(within(item).getByText('Fri')).toHaveAttribute('dateTime', '2026-12-04'); // due 4 Dec, a Friday
    expect(within(dialog).queryByRole('region', { name: 'Leo' })).toBeNull();
    expect(dialog).toHaveTextContent('Tapping one switches to that athlete. No alerts for ranking changes: they would only echo what you typed.');
    // The settings sentence and its link, since G5-C4 shows the settings card (README decision 9).
    expect(dialog).toHaveTextContent('Email and in-app settings are in Family.');
    expect(within(dialog).getByRole('link', { name: 'Family' })).toHaveAttribute('href', '/family#notifications');
  });

  it('tapping Ava\'s item: marks it read, switches to Ava ("Now showing Ava"), goes to /scorecard and opens her Height slip', async () => {
    api();
    renderAt('/family');
    await waitFor(() => expect(useAthleteStore.getState().selectedAthleteId).toBe('leo-id'));
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    await user.click(within(panel()).getByRole('button', { name: /Time to measure Ava again/ }));
    expect(useAthleteStore.getState().selectedAthleteId).toBe('ava-id');
    expect(useAthleteStore.getState().lastSwitch).toMatchObject({ source: 'notification', athleteId: 'ava-id' });
    await waitFor(() => expect(path()).toBe('/scorecard'));
    expect(await screen.findByText('Now showing Ava')).toBeInTheDocument();
    await waitFor(() => expect(openEntrySlip).toHaveBeenCalledWith({ athleteId: 'ava-id', measure: 'height' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('Mark all read: the count goes to 0, "You\'re all caught up", and it survives a reload (read state on the server)', async () => {
    const spy = api();
    const view = renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    await user.click(within(panel()).getByRole('button', { name: 'Mark all read' }));
    expect(within(panel()).queryByRole('button', { name: 'Mark all read' })).toBeNull();
    expect(within(panel()).getByText('You’re all caught up.')).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: /Time to measure Ava again/ })).not.toHaveClass('nt-i--unread');
    expect(panel()).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.getByRole('button', { name: 'Notifications' })).toBeInTheDocument();
    await waitFor(() => expect(bodiesFor(spy, 'notifications/markNotificationsRead')).toEqual([{ ids: [], keys: [] }]));
    expect(server.items[0].read).toBe(true);

    // Reload: a fresh app on the same device.
    view.unmount();
    useNotificationsStore.getState().stop();
    useAthleteStore.getState().reset();
    renderAt();
    expect(await findBell('Notifications')).toHaveTextContent('');
  });

  it('empty: "Nothing yet." and the line about Combine Day and measuring again; no Mark all read', async () => {
    api([leo, mia]);
    renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications'));
    expect(within(panel()).getByText('Nothing yet.')).toBeInTheDocument();
    expect(within(panel()).getByText('Combine Day news and “time to measure again” show up here.')).toBeInTheDocument();
    expect(within(panel()).queryByRole('button', { name: 'Mark all read' })).toBeNull();
  });

  it('failed (the athlete list did not load): "Couldn\'t load notifications." and Try again, which loads it again', async () => {
    let fail = true;
    server.items = [avaMeasureAgain()];
    const spy = mockCommands({
      'athletes/getAthletes': () => {
        if (fail) throw httpError(500);
        return athletesResponse([leo, mia, ava]);
      },
      ...notificationHandlers,
    });
    renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications'));
    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load notifications.');
    expect(within(panel()).queryByText('Nothing yet.')).toBeNull();
    fail = false;
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await within(panel()).findByRole('button', { name: /Time to measure Ava again/ })).toBeInTheDocument();
    expect(spy.mock.calls.filter(([url]) => url === 'athletes/getAthletes').length).toBeGreaterThanOrEqual(2);
  });

  it('failed after items had loaded: keeps the last items under "Couldn\'t load new notifications"', async () => {
    api();
    renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    server.fail = true;
    await act(() => useNotificationsStore.getState().refresh());
    const alert = await within(panel()).findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load new notifications. These are the last ones we had.');
    expect(within(alert).getByRole('button', { name: 'Retry' })).toBeInTheDocument();
    expect(within(panel()).getByRole('button', { name: /Time to measure Ava again/ })).toBeInTheDocument();
  });
});

describe('keyboard', () => {
  it('Enter opens; focus moves in and stays in (Tab wraps); Escape closes and focus returns to the bell', async () => {
    api();
    renderAt();
    const bell = await findBell('Notifications, 1 new');
    const user = userEvent.setup();
    bell.focus();
    await user.keyboard('{Enter}');
    const dialog = panel();
    await waitFor(() => expect(dialog.contains(document.activeElement)).toBe(true));
    expect(bell).toHaveAttribute('aria-expanded', 'true');
    for (let i = 0; i < 5; i++) {
      await user.tab();
      expect(dialog.contains(document.activeElement)).toBe(true);
    }
    await user.keyboard('{Escape}');
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications, 1 new' })).toHaveFocus();
  });

  it('the item is reachable with Tab and opens with Enter', async () => {
    api();
    renderAt('/standings');
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    const item = within(panel()).getByRole('button', { name: /Time to measure Ava again/ });
    while (document.activeElement !== item) await user.tab();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(path()).toBe('/scorecard'));
    await waitFor(() => expect(openEntrySlip).toHaveBeenCalledWith({ athleteId: 'ava-id', measure: 'height' }));
  });
});

describe('phone (375)', () => {
  it('a full-screen sheet with Mark all read, a close button, the groups and the short note', async () => {
    setPhone(true);
    api();
    renderAt();
    const user = userEvent.setup();
    await user.click(await findBell('Notifications, 1 new'));
    const sheet = screen.getByRole('dialog', { name: 'Notifications' });
    expect(sheet).toHaveClass('nt-sheet');
    expect(within(sheet).getByRole('button', { name: 'Mark all read' })).toBeInTheDocument();
    expect(within(sheet).getByRole('region', { name: 'Ava' })).toBeInTheDocument();
    expect(sheet).toHaveTextContent('Tapping one switches to that athlete. No alerts for ranking changes.');
    expect(sheet).not.toHaveTextContent('they would only echo');
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Notifications' })).toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications, 1 new' })).toHaveFocus();
  });
});
