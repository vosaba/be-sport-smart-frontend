import Button from '@mui/material/Button';

import { EmptyState } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import './states.css';

/**
 * GetAthletes failed: an error state with "Try again", never the "no athletes" state (that would invite adding the
 * same child twice). G1's shell and G4's Family page show this one.
 */
export function AthletesLoadError() {
  const { t } = useStaticTranslation();
  const retry = () => {
    useAthleteStore.getState().loadAthletes().catch(() => undefined);
  };
  return (
    <VhThemeProvider className="vh-state">
      <div className="vh-state__in" role="alert">
        <EmptyState
          titleAs="h1"
          illustration={null}
          title={t('states.athletesFailed.title')}
          text={t('states.athletesFailed.text')}
          action={<Button variant="contained" color="gold" onClick={retry}>{t('states.athletesFailed.action')}</Button>}
        />
      </div>
    </VhThemeProvider>
  );
}
