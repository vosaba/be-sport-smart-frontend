import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toAthlete } from '../../../api/athletes';
import type { AthleteDto } from '../../../api/types';
import { StaticNamespace } from '../../../constants/LocalizationConstants';
import { resetClock, setClock } from '../../../domain/clock';
import type { NotificationPreferences } from '../../../services/notification-service/NotificationService';
import type { FamilyResults } from '../../../stores/athleteSource';
import { bodiesFor, httpError, mockCommands, type CommandHandler } from '../../../test/apiMock';
import { ava, leo, mia } from '../../../test/athleteFixtures';
import i18nForTests from '../../../test/i18nForTests';
import { setAccount } from '../../../test/sessions';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { useNotificationPreferencesStore } from '../../notifications/notificationPreferencesStore';
import { selectUnreadCount, useNotificationsStore } from '../../notifications/notificationsStore';
import { resetServerSource } from '../../notifications/serverSource';
import { DEFAULT_NOTIFICATION_SOURCES } from '../../notifications/sources';
import { AVA, LEO, MIA } from '../../scorecard/__fixtures__/designStates';

import { AccountSection, type AccountLayout } from './AccountSection';

// G5-C4: the Family Notifications card (and the phone row), wired to GetNotificationPreferences and
// UpdateNotificationPreferences, against a mocked API. README decision 9: hidden until this chunk's wiring.

vi.mock('../../../i18', () => import('../../../test/i18nForTests'));

const flags = vi.hoisted(() => ({ settingsReady: true }));
vi.mock('../../notifications/sources', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../notifications/sources')>();
  return {
    ...actual,
    get NOTIFICATION_SETTINGS_READY() { return flags.settingsReady; },
  };
});

const fam = vi.hoisted(() => ({ value: null as FamilyResults | null }));
vi.mock('../../../stores/athleteSource', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../../stores/athleteSource')>()),
  useFamilyResults: () => fam.value,
}));

const DANA = { email: 'dana@parker.test', displayName: 'Dana Parker', hasPassword: true, isAdmin: false };
const DEFAULTS: NotificationPreferences = { combineDay: { inApp: true, email: true }, measureAgain: { inApp: true, email: false } };

function setPhone(phone: boolean) {
  window.matchMedia = ((query: string) => ({
    matches: phone, media: query, onchange: null,
    addListener: () => undefined, removeListener: () => undefined,
    addEventListener: () => undefined, removeEventListener: () => undefined, dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
}

/** A fake server: the settings, and GetNotifications hiding a category whose in-app switch is off. */
function fakeServer(handlers: Record<string, CommandHandler> = {}) {
  const state = { prefs: structuredClone(DEFAULTS) };
  const items = [
    {
      id: 'n1', key: 'measure-again:ava-id:2026-09-05', type: 'MeasureAgain', kind: 'measureAgain', category: 'MeasureAgain',
      athleteId: 'ava-id', createdAt: '2026-12-05T14:00:00Z', read: false, data: { lastMeasuredOn: '2026-09-05', dueOn: '2026-12-04' },
    },
    {
      id: 'n2', key: 'combine-day-requested:r1:mia-id', type: 'CombineDayRequested', kind: 'combineDayRequested', category: 'CombineDay',
      athleteId: 'mia-id', createdAt: '2026-12-05T09:00:00Z', read: false, data: { requestId: 'r1', ticketId: 't1' },
    },
  ];
  const spy = mockCommands({
    'identity/getAccount': () => DANA,
    'notifications/getNotificationPreferences': () => structuredClone(state.prefs),
    'notifications/updateNotificationPreferences': (body) => {
      for (const [category, channels] of Object.entries(body) as [keyof NotificationPreferences, Record<string, boolean>][]) {
        state.prefs[category] = { ...state.prefs[category], ...channels };
      }
      return structuredClone(state.prefs);
    },
    'notifications/getNotifications': () => {
      const shown = items.filter((i) => (i.category === 'CombineDay' ? state.prefs.combineDay.inApp : state.prefs.measureAgain.inApp));
      return { unreadCount: shown.length, items: shown };
    },
    ...handlers,
  });
  return { state, spy, updates: () => bodiesFor(spy, 'notifications/updateNotificationPreferences') };
}

function renderAccount(layout: AccountLayout = 'family', initial = '/family') {
  fam.value = {
    athletes: [LEO, MIA, AVA], resultsById: {}, latestById: {}, summaryById: {}, statusById: {},
    listStatus: 'ready', remeasureAfterDays: 90, status: 'ready',
  } as unknown as FamilyResults;
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[initial]}>
        <VhThemeProvider>
          <Routes><Route path="/family" element={<AccountSection layout={layout} />} /></Routes>
        </VhThemeProvider>
      </MemoryRouter>
    </I18nextProvider>,
  );
}

const notificationsCard = () => screen.getByRole('region', { name: 'Notifications' });
const toggle = (name: string) => screen.getByRole('switch', { name });

beforeEach(() => {
  flags.settingsReady = true;
  setClock(() => new Date(2026, 11, 5, 10, 0));
  setPhone(false);
  localStorage.clear();
  setAccount('parent');
  useNotificationPreferencesStore.getState().reset();
  useNotificationsStore.getState().stop();
  useNotificationsStore.getState().setSources(DEFAULT_NOTIFICATION_SOURCES);
  resetServerSource();
});
afterEach(() => {
  useNotificationsStore.getState().stop();
  vi.restoreAllMocks();
  resetClock();
});

describe('the Notifications card', () => {
  it('hidden before this chunk\'s wiring (README decision 9): three cards, no switch, no settings call', async () => {
    flags.settingsReady = false;
    const server = fakeServer();
    renderAccount();
    expect(await screen.findByText('Dana Parker')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Notifications' })).toBeNull();
    expect(screen.queryByRole('switch')).toBeNull();
    expect(document.querySelectorAll('.acc-grid > .acc-card')).toHaveLength(3);
    expect(bodiesFor(server.spy, 'notifications/getNotificationPreferences')).toEqual([]);
  });

  it('shown after: the design\'s table with the server\'s defaults ("In app: all · Email: Combine Day") and the fine print', async () => {
    fakeServer();
    renderAccount();
    const card = notificationsCard();
    expect(card).toHaveAttribute('id', 'notifications');
    expect(within(card).getByRole('status', { name: 'Loading your settings' })).toBeInTheDocument();
    await within(card).findAllByRole('switch');
    expect(within(card).getAllByRole('columnheader').map((h) => h.textContent)).toEqual(['In app', 'Email']);
    expect(within(card).getAllByRole('rowheader').map((h) => h.textContent)).toEqual([
      'Combine Dayrequest, reminder, results', 'Time to measure againevery few months, per athlete',
    ]);
    expect(toggle('Combine Day, in the app')).toHaveAttribute('aria-checked', 'true');
    expect(toggle('Combine Day, by email')).toHaveAttribute('aria-checked', 'true');
    expect(toggle('Time to measure again, in the app')).toHaveAttribute('aria-checked', 'true');
    expect(toggle('Time to measure again, by email')).toHaveAttribute('aria-checked', 'false');
    expect(card).toHaveTextContent('No alerts for ranking changes: they would only echo what you typed.');
  });

  it.each([
    ['Combine Day, in the app', { combineDay: { inApp: false } }],
    ['Combine Day, by email', { combineDay: { email: false } }],
    ['Time to measure again, in the app', { measureAgain: { inApp: false } }],
    ['Time to measure again, by email', { measureAgain: { email: true } }],
  ])('"%s" calls UpdateNotificationPreferences once, with only that switch', async (name, body) => {
    const server = fakeServer();
    renderAccount();
    await screen.findAllByRole('switch');
    const before = toggle(name).getAttribute('aria-checked');
    await userEvent.click(toggle(name));
    expect(toggle(name)).toHaveAttribute('aria-checked', before === 'true' ? 'false' : 'true');
    await waitFor(() => expect(server.updates()).toEqual([body]));
  });

  it('a failure rolls the switch back and says "Couldn\'t save the setting."; the next change clears it', async () => {
    let fail = true;
    const server = fakeServer({
      'notifications/updateNotificationPreferences': (body) => {
        if (fail) throw httpError(500);
        return { ...DEFAULTS, ...body };
      },
    });
    renderAccount();
    await screen.findAllByRole('switch');
    const user = userEvent.setup();
    await user.click(toggle('Time to measure again, by email'));
    expect(await within(notificationsCard()).findByRole('alert')).toHaveTextContent('Couldn’t save the setting.');
    expect(toggle('Time to measure again, by email')).toHaveAttribute('aria-checked', 'false');
    expect(server.updates()).toHaveLength(1);

    fail = false;
    await user.click(toggle('Time to measure again, by email'));
    await waitFor(() => expect(within(notificationsCard()).queryByRole('alert')).toBeNull());
    expect(toggle('Time to measure again, by email')).toHaveAttribute('aria-checked', 'true');
  });

  it('turning an in-app switch off takes that category\'s items (and their count) out of the panel at once', async () => {
    fakeServer();
    const athletes = [leo, mia, ava].map((a) => toAthlete(a.athlete as AthleteDto, a.latest));
    useNotificationsStore.getState().start({
      parentUserId: 'parent-a', athletes, athletesStatus: 'ready', remeasureAfterDays: 90, today: new Date(2026, 11, 5, 10),
      t: (key, options) => i18nForTests.t(key, { ns: StaticNamespace, ...options }) as string,
    });
    await waitFor(() => expect(useNotificationsStore.getState().items).toHaveLength(2));
    expect(selectUnreadCount(useNotificationsStore.getState())).toBe(2);

    renderAccount();
    await screen.findAllByRole('switch');
    await userEvent.click(toggle('Time to measure again, in the app'));
    await waitFor(() => expect(useNotificationsStore.getState().items.map((i) => i.kind)).toEqual(['combineDayRequested']));
    expect(selectUnreadCount(useNotificationsStore.getState())).toBe(1);

    // On again: back at once.
    await userEvent.click(toggle('Time to measure again, in the app'));
    await waitFor(() => expect(useNotificationsStore.getState().items).toHaveLength(2));
  });

  it('settings failed to load: "Couldn\'t load your settings." and Try again', async () => {
    let fail = true;
    fakeServer({
      'notifications/getNotificationPreferences': () => {
        if (fail) throw httpError(500);
        return DEFAULTS;
      },
    });
    renderAccount();
    const alert = await within(notificationsCard()).findByRole('alert');
    expect(alert).toHaveTextContent('Couldn’t load your settings.');
    fail = false;
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await within(notificationsCard()).findAllByRole('switch')).toHaveLength(4);
  });

  it('/family#notifications (the panel\'s footer link) brings the card into view', async () => {
    fakeServer();
    const scrolled: Element[] = [];
    const original = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push(this); };
    try {
      renderAccount('family', '/family#notifications');
      await waitFor(() => expect(scrolled).toContain(notificationsCard()));
    } finally {
      Element.prototype.scrollIntoView = original;
    }
  });
});

describe('the phone row', () => {
  beforeEach(() => setPhone(true));

  it('"Notifications" after Profile with the summary; it opens a sheet with the four switches; the summary follows a change', async () => {
    const server = fakeServer();
    renderAccount('phone');
    const row = await screen.findByRole('button', { name: 'Notifications In app: all · Email: Combine Day' });
    expect([...document.querySelectorAll('.acc-rowbtn b')].map((b) => b.textContent)).toEqual(['Profile', 'Notifications', 'Privacy & data', 'Sign out']);
    const user = userEvent.setup();
    await user.click(row);
    const sheet = screen.getByRole('dialog', { name: 'Notifications' });
    expect(within(sheet).getAllByRole('switch')).toHaveLength(4);
    await user.click(within(sheet).getByRole('switch', { name: 'Combine Day, in the app' }));
    await user.click(within(sheet).getByRole('switch', { name: 'Time to measure again, by email' }));
    await waitFor(() => expect(server.updates()).toHaveLength(2));
    await user.click(within(sheet).getByRole('button', { name: 'Close' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(screen.getByRole('button', { name: 'Notifications In app: measure again · Email: all' })).toHaveFocus();

    await act(async () => {
      await useNotificationPreferencesStore.getState().setPreference('measureAgain', 'inApp', false);
      await useNotificationPreferencesStore.getState().setPreference('combineDay', 'email', false);
    });
    expect(screen.getByRole('button', { name: 'Notifications In app: off · Email: measure again' })).toBeInTheDocument();
  });

  it('hidden before this chunk\'s wiring: three rows', async () => {
    flags.settingsReady = false;
    fakeServer();
    renderAccount('phone');
    expect(await screen.findByRole('button', { name: /^Profile/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Notifications/ })).toBeNull();
    expect(document.querySelectorAll('.acc-rowbtn')).toHaveLength(3);
  });
});
