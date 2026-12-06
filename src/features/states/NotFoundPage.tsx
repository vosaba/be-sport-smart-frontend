import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

import { EmptyState } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import './states.css';

/** The 404 page (architect decision 5: "This page didn't make the cut"). G6-C7 adds the guest and parent buttons. */
export function NotFoundPage() {
  const { t } = useStaticTranslation();
  return (
    <VhThemeProvider className="vh-state">
      <div className="vh-state__in">
        <EmptyState
          titleAs="h1"
          title={t('states.notFound.title')}
          text={t('states.notFound.text')}
          action={<Button component={RouterLink} to={routes.home} variant="contained" color="gold">{t('states.notFound.action')}</Button>}
        />
      </div>
    </VhThemeProvider>
  );
}
