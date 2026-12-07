import { useEffect, useRef, useState } from 'react';

import { ToastCard } from '../../components/vh';
import type { AthleteView, LastSwitch } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useAthleteStore } from '../../stores/AthleteStore';
import { useEntrySlipStore } from '../scorecard/entrySlipStore';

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
 * A switch that closed an open slip is always announced, a tab click too, with a second line (G1-C6): "Mia’s open
 * slip was closed. Nothing was stamped."
 */
export function SwitchToast({ athletes, phone = false }: SwitchToastProps) {
  const { t } = useStaticTranslation();
  const lastSwitch = useAthleteStore((s) => s.lastSwitch);
  // Read during the first render, before any child's effect can switch, so a `?a=` link on first load counts.
  const seen = useRef<LastSwitch | null>(lastSwitch);
  const [shown, setShown] = useState<{ lastSwitch: LastSwitch; closedSlipOf: string | null } | null>(null);

  useEffect(() => {
    if (!lastSwitch || lastSwitch === seen.current) return;
    seen.current = lastSwitch;
    // The slip closed in the same switch (entrySlipStore closes it synchronously inside selectAthlete).
    const closed = useEntrySlipStore.getState().closedBySwitch;
    const closedSlipOf = closed?.lastSwitch === lastSwitch ? closed.athleteId : null;
    const announce = lastSwitch.changed && (lastSwitch.source !== 'tab' || closedSlipOf !== null);
    setShown(announce ? { lastSwitch, closedSlipOf } : null);
  }, [lastSwitch]);

  useEffect(() => {
    if (!shown) return undefined;
    const timer = setTimeout(() => setShown(null), SWITCH_TOAST_MS);
    return () => clearTimeout(timer);
  }, [shown]);

  const athlete = shown ? athletes.find((a) => a.id === shown.lastSwitch.athleteId) : undefined;
  if (!shown || !athlete?.name) return null;
  const previous = shown.closedSlipOf ? athletes.find((a) => a.id === shown.closedSlipOf) : undefined;
  const closedLine = shown.closedSlipOf
    ? (previous?.name ? t('shell.slipClosed', { name: previous.name }) : t('shell.slipClosedNoName'))
    : undefined;
  return (
    <div className={phone ? 'shell-toast shell-toast--phone' : 'shell-toast'}>
      <ToastCard kind="switch" title={t('shell.nowShowing', { name: athlete.name })} text={closedLine} onClose={() => setShown(null)} closeLabel={t('shell.close')} />
    </div>
  );
}
