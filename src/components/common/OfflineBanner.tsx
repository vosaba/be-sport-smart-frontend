import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useConnectionStore } from '../../stores/ConnectionStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { VhIcon } from '../vh';

import '../../features/states/states.css';

/**
 * "You're offline. What you stamp stays on this device." (G6-C7), under the shell's bar on every page while the
 * browser is offline or the server can't be reached (ConnectionStore). It says one thing, the connection; the
 * Scorecard's save bar (G1-C6) keeps saying what happened to the stamps and offers Retry, so the banner has no button.
 * The live region is always in the page, so screen readers hear the line when it appears.
 */
export function OfflineBanner({ className }: { className?: string }) {
  const offline = useConnectionStore((s) => s.offline);
  const { t } = useStaticTranslation();
  return (
    <div role="status" className={['vh-offline-live', className].filter(Boolean).join(' ')}>
      {offline && (
        <VhThemeProvider className="vh-offline">
          <div className="vh-offline__in">
            <VhIcon name="offline" />
            <span><b>{t('states.offline.lead')}</b> {t('states.offline.rest')}</span>
          </div>
        </VhThemeProvider>
      )}
    </div>
  );
}
