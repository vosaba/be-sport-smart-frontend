import { useEffect, useRef, useState } from 'react';

import { ToastCard } from '../../components/vh';
import type { AthleteView, LastSwitch } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';

/** How long the toast stays (shell B state 6). */
export const SWITCH_TOAST_MS = 4000;

export interface SwitchToastProps {
  athletes: AthleteView[];
  phone?: boolean;
}

/**
 * "Now showing Leo": every switch goes through AthleteStore.selectAthlete(id, source); the shell reads lastSwitch
 * and confirms the change for every source except 'tab' (a click on a tab is its own confirmation). A switch that
 * keeps the same athlete says nothing. Switches made before the shell appeared are not announced.
 * G1-C6 adds the second line ("Mia's open slip was closed. Nothing was stamped.").
 */
export function SwitchToast({ athletes, phone = false }: SwitchToastProps) {
  const { t } = useStaticTranslation();
  const lastSwitch = useAthleteStore((s) => s.lastSwitch);
  // Read during the first render, before any child's effect can switch, so a `?a=` link on first load counts.
  const seen = useRef<LastSwitch | null>(lastSwitch);
  const [shown, setShown] = useState<LastSwitch | null>(null);

  useEffect(() => {
    if (!lastSwitch || lastSwitch === seen.current) return;
    seen.current = lastSwitch;
    setShown(lastSwitch.source !== 'tab' && lastSwitch.changed ? lastSwitch : null);
  }, [lastSwitch]);

  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setShown(null), SWITCH_TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const athlete = shown ? athletes.find((a) => a.id === shown.athleteId) : undefined;
  if (!shown || !athlete?.name) return null;
  return (
    <div className={phone ? 'shell-toast shell-toast--phone' : 'shell-toast'}>
      <ToastCard kind="switch" title={t('shell.nowShowing', { name: athlete.name })} onClose={() => setShown(null)} closeLabel={t('shell.close')} />
    </div>
  );
}
