// The athlete switcher, as other features may need it (G1-C6's "Right child?" check). Only the shell reads the
// athlete list directly; this is part of the shell.
import { useAthleteStore } from '../../stores/AthleteStore';

/** True when the signed-in parent has another athlete to switch to. */
export function useCanSwitchAthlete(): boolean {
  return useAthleteStore((s) => s.athletes.length > 1);
}

// Desktop: the first athlete tab that is not the current one (the Family tab comes last), or the 7+ pill.
// Phone: the first avatar button (or the 5+ pill).
const SWITCHER = '.shell-tabs a.vh-atab:not(.vh-atab--fam):not([aria-current="true"]), .shell-tabs .shell-who, .shell-chips button';

/** Moves focus to the athlete tabs (desktop) or the phone avatars. False when none is on screen. */
export function focusAthleteSwitcher(): boolean {
  const el = document.querySelector<HTMLElement>(SWITCHER);
  if (!el) return false;
  el.focus();
  return true;
}
