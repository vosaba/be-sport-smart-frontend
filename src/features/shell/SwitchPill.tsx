import { forwardRef } from 'react';

import { AthleteAvatar, athleteColourStyle, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';

export interface SwitchPillProps {
  raised: AthleteView | null;
  expanded: boolean;
  controls?: string;
  popup: 'menu' | 'dialog';
  onClick: () => void;
}

/** The pill (.who): "Mia, 11 ▾", or "Family ▾" on family-wide pages. */
export const SwitchPill = forwardRef<HTMLButtonElement, SwitchPillProps>(function SwitchPill({ raised, expanded, controls, popup, onClick }, ref) {
  const { t } = useStaticTranslation();
  const label = raised ? t('shell.pill', { name: raised.name, age: raised.age }) : t('shell.pillFamily');
  return (
    <button ref={ref} type="button" className={raised ? 'shell-who' : 'shell-who shell-who--fam'} aria-label={label} aria-haspopup={popup}
      aria-expanded={expanded} aria-controls={controls} onClick={onClick} style={raised ? athleteColourStyle(raised.colour) : undefined}>
      {raised
        ? <AthleteAvatar name={raised.name ?? ''} colour={raised.colour} />
        : <span className="shell-who__mark"><VhIcon name="family" /></span>}
      <b>{raised ? t('shell.athleteTab', { name: raised.name, age: raised.age }) : t('shell.menu.family')}</b>
      <VhIcon name="chevron-down" />
    </button>
  );
});
