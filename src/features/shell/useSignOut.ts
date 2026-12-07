import { useSnackbar } from 'notistack';
import { useNavigate } from 'react-router-dom';

import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useAccountStore } from '../../stores/AccountStore';
import { useUserStore } from '../../stores/UserStore';
import { useNotificationPreferencesStore } from '../notifications/notificationPreferencesStore';
import { clearPendingStamps } from '../scorecard/pendingStampsStore';

/**
 * Signs out and opens the sign-in page. The sign-out is confirmed by then (Family's Sign out asks first when stamps
 * wait), so the stamps kept on this device go (G1-C6: clearPendingStamps), while the parent is still bound to them.
 * The athlete caches follow the user store (AthleteSync); the account store is dropped here.
 */
export function useSignOut(): () => Promise<void> {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { t } = useStaticTranslation();
  return async () => {
    try {
      clearPendingStamps();
      await useUserStore.getState().signOut();
      useAccountStore.getState().reset();
      useNotificationPreferencesStore.getState().reset();
      navigate(`${routes.signIn}?reason=signed-out`);
    } catch {
      enqueueSnackbar(t('shell.signOutFailed'), { variant: 'error' });
    }
  };
}
