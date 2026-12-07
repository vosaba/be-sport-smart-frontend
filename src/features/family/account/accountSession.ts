// What this device keeps for a parent, and how it is cleared when the parent signs out or deletes the account
// (G4-C7; 01-base B3b.5; G1-C6's note on clearPendingStamps).
import { useAccountStore } from '../../../stores/AccountStore';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { useUserStore } from '../../../stores/UserStore';
import { useNotificationPreferencesStore } from '../../notifications/notificationPreferencesStore';
import { useNotificationsStore } from '../../notifications/notificationsStore';
import { clearPendingStamps } from '../../scorecard/pendingStampsStore';

/**
 * Removes every `bss.*` localStorage key of this parent: per-parent keys end with `.<userId>` (selected athlete,
 * pending stamps, notification read ids; 01-base B3b.5). Other parents' keys and device-wide keys stay.
 */
export function clearParentDeviceKeys(userId: string | null | undefined): void {
  if (!userId) return;
  try {
    const mine: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('bss.') && key.endsWith(`.${userId}`)) mine.push(key);
    }
    mine.forEach((key) => localStorage.removeItem(key));
  } catch {
    // Storage blocked: nothing was kept either.
  }
}

/**
 * After the account was deleted (the server already signed this device out): the stamps kept on the device, every
 * `bss.*` key of the parent, and the account, athlete and notification stores; then the app is signed out.
 */
export function forgetDeletedAccount(): void {
  const { userId } = useUserStore.getState();
  clearPendingStamps();
  useNotificationsStore.getState().stop();
  useNotificationPreferencesStore.getState().reset();
  clearParentDeviceKeys(userId);
  useAccountStore.getState().reset();
  useAthleteStore.getState().reset();
  useUserStore.getState().endSession();
}
