import { useEffect } from 'react';

import { AccountPromptSheet } from '../../components/guest/AccountPromptSheet';
import { ToastCard, VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import { dismissClearedCard, undoClearGuestCard, UNDO_MS, useClearedCardStore } from './clearCard';
import { WelcomeSheetHost } from './WelcomeSheetHost';

import './guest.css';

/** "Card cleared. Undo" for UNDO_MS. */
function ClearedToast({ phone }: { phone: boolean }) {
  const { t } = useStaticTranslation();
  const cleared = useClearedCardStore((s) => s.cleared);
  const at = useClearedCardStore((s) => s.at);

  useEffect(() => {
    if (!cleared) return undefined;
    const timer = setTimeout(dismissClearedCard, UNDO_MS);
    return () => clearTimeout(timer);
  }, [cleared, at]);

  if (!cleared) return null;
  return (
    <div className={phone ? 'gu-toast gu-toast--phone' : 'gu-toast'}>
      <ToastCard kind="ok" title={t('guest.clear.done')} closeLabel={t('shell.close')} onClose={dismissClearedCard}
        text={(
          <button type="button" className="gu-undo" onClick={undoClearGuestCard}><VhIcon name="reschedule" />{t('guest.clear.undo')}</button>
        )} />
    </div>
  );
}

/** Everything a guest can open from any page, mounted once in AppShell for guests (G6-C3). */
export function GuestHosts({ phone }: { phone: boolean }) {
  return (
    <>
      <WelcomeSheetHost />
      <AccountPromptSheet phone={phone} />
      <ClearedToast phone={phone} />
    </>
  );
}
