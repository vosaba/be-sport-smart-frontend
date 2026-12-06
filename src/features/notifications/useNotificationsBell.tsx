import useMediaQuery from '@mui/material/useMediaQuery';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { now } from '../../domain/clock';
import { useAccountKind } from '../../hooks/useAccountKind';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useUserStore } from '../../stores/UserStore';
import { openEntrySlip } from '../scorecard/entrySlipStore';
import type { BellNotifications } from '../shell/Bell';
import { PHONE_QUERY } from '../shell/useShell';

import { selectUnreadCount, useNotificationsStore } from './notificationsStore';
import { NotificationsPanel } from './NotificationsPanel';
import { NotificationsSheet } from './NotificationsSheet';
import type { NotificationItem } from './types';

import './notifications.css';

/** Keeps the notifications store in step with the signed-in parent, the athlete list and the day. */
function useNotificationsSync(enabled: boolean): Date {
  const { t, i18n } = useStaticTranslation();
  const userId = useUserStore((s) => s.userId);
  const athletes = useAthleteStore((s) => s.athletes);
  const status = useAthleteStore((s) => s.status);
  const remeasureAfterDays = useAthleteStore((s) => s.remeasureAfterDays);
  // "Today" moves on while the app stays open: look again when the window comes back.
  const [today, setToday] = useState(() => now());
  useEffect(() => {
    const onFocus = () => setToday((previous) => {
      const next = now();
      return next.toDateString() === previous.toDateString() ? previous : next;
    });
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, []);

  useEffect(() => {
    const store = useNotificationsStore.getState();
    if (!enabled) {
      store.stop();
      return;
    }
    // Wait for GetAthletes: "loading" is not "nothing to say". A failed list is the failed state, with Retry.
    if (status !== 'ready' && status !== 'error') return;
    store.start({
      // Without a user id (older API) read state lasts for the visit only.
      parentUserId: userId ?? '',
      athletes,
      athletesStatus: status,
      remeasureAfterDays,
      today,
      t: (key, options) => t(key, options ?? {}) as string,
      reloadAthletes: () => useAthleteStore.getState().loadAthletes(),
    });
    // i18n.language: the items' copy is translated when they load.
  }, [enabled, userId, athletes, status, remeasureAfterDays, today, t, i18n.language]);

  useEffect(() => () => useNotificationsStore.getState().stop(), []);
  return today;
}

/**
 * The bell and its panel for the shell (G1-C7): for a signed-in parent, the props AppShell takes as `notifications`;
 * undefined for guests and staff (no bell). Tapping an item marks it read, switches to its athlete (source
 * 'notification', so the shell says "Now showing Ava"), opens its page and, for "measure again", the Height entry
 * slip on /scorecard (README decision 10).
 */
export function useNotificationsBell(): BellNotifications | undefined {
  const account = useAccountKind();
  const enabled = account === 'parent';
  const today = useNotificationsSync(enabled);
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const unread = useNotificationsStore(selectUnreadCount);
  const items = useNotificationsStore((s) => s.items);
  const status = useNotificationsStore((s) => s.status);
  const failed = useNotificationsStore((s) => s.failed);
  const athletes = useNotificationsStore((s) => s.context?.athletes);
  const [open, setOpen] = useState(false);
  const [anchorEl, setAnchorEl] = useState<HTMLButtonElement | null>(null);
  const pendingSlip = useRef<number | null>(null);

  useEffect(() => {
    if (!enabled) setOpen(false);
  }, [enabled]);
  useEffect(() => () => {
    if (pendingSlip.current !== null) clearTimeout(pendingSlip.current);
  }, []);

  const close = useCallback(() => setOpen(false), []);

  const onItem = useCallback((item: NotificationItem) => {
    const store = useNotificationsStore.getState();
    store.markRead(item.id);
    setOpen(false);
    useAthleteStore.getState().selectAthlete(item.athleteId, 'notification');
    navigate(item.target.path);
    const slip = item.target.entrySlip;
    if (slip) {
      // After the panel has closed and given focus back to the bell, so the slip takes focus (and returns it there).
      pendingSlip.current = window.setTimeout(() => {
        pendingSlip.current = null;
        void openEntrySlip({ athleteId: item.athleteId, measure: slip.measure });
      }, 0);
    }
  }, [navigate]);

  const panel = useMemo(() => {
    if (!enabled) return null;
    const common = {
      items,
      athletes: athletes ?? [],
      status,
      failed,
      today,
      oneAthlete: (athletes?.length ?? 0) === 1,
      onItem,
      onMarkAllRead: () => useNotificationsStore.getState().markAllRead(),
      onRetry: () => void useNotificationsStore.getState().retry(),
      onClose: close,
    };
    return phone
      ? <NotificationsSheet open={open} {...common} />
      : <NotificationsPanel open={open} anchorEl={anchorEl} {...common} />;
  }, [enabled, phone, open, anchorEl, items, athletes, status, failed, today, onItem, close]);

  if (!enabled) return undefined;
  return { unread, open, onToggle: () => setOpen((o) => !o), buttonRef: setAnchorEl, panel };
}
