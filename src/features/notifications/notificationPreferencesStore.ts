// The parent's four notification settings (G5-C3 stores them; G5-C4 draws them on Family, README decision 9).
// Loaded once per parent. A switch changes at once (optimistic) and goes back when the server refuses, with
// "Couldn't save the setting." An in-app switch also reloads the bell's items, so the category's items and their
// badge count go (or come back) at once.
import { create } from 'zustand';

import {
  type NotificationCategory, type NotificationChannel, type NotificationPreferences, notificationService,
} from '../../services/notification-service/NotificationService';

import { useNotificationsStore } from './notificationsStore';

export type NotificationPreferencesStatus = 'idle' | 'loading' | 'ready' | 'error';

type State = {
  /** The parent these settings belong to (UserStore.userId); null when nobody is loaded. */
  userId: string | null;
  status: NotificationPreferencesStatus;
  preferences: NotificationPreferences | null;
  /** The last change was refused (and rolled back). Cleared by the next change. */
  saveFailed: boolean;
};

type Actions = {
  /** GetNotificationPreferences for this parent, unless loaded or loading (another parent: starts over). */
  ensureLoaded: (userId: string) => Promise<void>;
  reload: () => Promise<void>;
  /** UpdateNotificationPreferences with this one switch; resolves false when it was refused and rolled back. */
  setPreference: (category: NotificationCategory, channel: NotificationChannel, value: boolean) => Promise<boolean>;
  /** Signed out, account deleted. Late answers are ignored. */
  reset: () => void;
};

export type NotificationPreferencesStore = State & Actions;

const empty = (): State => ({ userId: null, status: 'idle', preferences: null, saveFailed: false });

let generation = 0;

const withSwitch = (p: NotificationPreferences, category: NotificationCategory, channel: NotificationChannel, value: boolean): NotificationPreferences =>
  ({ ...p, [category]: { ...p[category], [channel]: value } });

export const useNotificationPreferencesStore = create<NotificationPreferencesStore>()((set, get) => {
  const load = async (userId: string) => {
    const mine = ++generation;
    set({ userId, status: 'loading', saveFailed: false });
    try {
      const preferences = await notificationService.getPreferences();
      if (mine === generation) set({ status: 'ready', preferences });
    } catch {
      if (mine === generation) set({ status: 'error' });
    }
  };

  return {
    ...empty(),

    ensureLoaded: (userId) => {
      const { userId: current, status } = get();
      if (current === userId && (status === 'ready' || status === 'loading')) return Promise.resolve();
      if (current !== userId) set({ preferences: null });
      return load(userId);
    },

    reload: () => {
      const { userId } = get();
      return userId ? load(userId) : Promise.resolve();
    },

    setPreference: async (category, channel, value) => {
      const { preferences } = get();
      if (!preferences || preferences[category][channel] === value) return true;
      const mine = generation;
      const previous = preferences[category][channel];
      set({ preferences: withSwitch(preferences, category, channel, value), saveFailed: false });
      try {
        await notificationService.updatePreference(category, channel, value);
        // In app: the server now hides (or shows) the category in GetNotifications.
        if (channel === 'inApp' && mine === generation) void useNotificationsStore.getState().refresh();
        return true;
      } catch {
        if (mine !== generation) return false;
        const current = get().preferences;
        // Only undo this change: a later change of the same switch wins.
        if (current && current[category][channel] === value) set({ preferences: withSwitch(current, category, channel, previous) });
        set({ saveFailed: true });
        return false;
      }
    },

    reset: () => {
      generation++;
      set(empty());
    },
  };
});
