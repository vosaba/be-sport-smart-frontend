import { useSnackbar } from 'notistack';
import { useNavigate } from 'react-router-dom';

import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useUserStore } from '../../stores/UserStore';

/** Signs out and opens the sign-in page (as today's avatar menu does). */
export function useSignOut(): () => Promise<void> {
  const navigate = useNavigate();
  const { enqueueSnackbar } = useSnackbar();
  const { t } = useStaticTranslation();
  return async () => {
    try {
      await useUserStore.getState().signOut();
      navigate(routes.signIn);
    } catch {
      enqueueSnackbar(t('shell.signOutFailed'), { variant: 'error' });
    }
  };
}
