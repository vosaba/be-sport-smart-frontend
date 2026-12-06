import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useId, useRef, useState } from 'react';

import { AthleteAvatar, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import { playsLine } from './playsLine';
import { SwitchPill } from './SwitchPill';

export interface AthleteSwitchMenuProps {
  athletes: AthleteView[];
  /** The athlete shown as current; null on family-wide pages (the pill then reads "Family"). */
  raisedId: string | null;
  onAthlete: (athleteId: string) => void;
  onFamily: () => void;
}

/**
 * Desktop, 7 or more athletes: the current athlete as a pill opening shell A's switch menu (`role="menu"`,
 * `menuitemradio` rows, a Family item). No "Add athlete" (README decision 3).
 */
export function AthleteSwitchMenu({ athletes, raisedId, onAthlete, onFamily }: AthleteSwitchMenuProps) {
  const { t } = useStaticTranslation();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const raised = athletes.find((a) => a.id === raisedId) ?? null;
  const close = () => setOpen(false);
  const pick = (run: () => void) => () => { close(); run(); };

  return (
    <>
      <SwitchPill ref={anchor} raised={raised} expanded={open} controls={open ? menuId : undefined} popup="menu" onClick={() => setOpen((o) => !o)} />
      <Menu id={menuId} anchorEl={anchor.current} open={open} onClose={close} className="shell-menu"
        MenuListProps={{ 'aria-label': t('shell.menu.label') }}>
        <li className="shell-menu__h" role="presentation">{t('shell.menu.athletes')}</li>
        {athletes.map((a) => {
          const on = a.id === raisedId;
          return (
            <MenuItem key={a.id} role="menuitemradio" aria-checked={on} selected={on} className={on ? 'shell-mi on' : 'shell-mi'} onClick={pick(() => onAthlete(a.id))}>
              <AthleteAvatar name={a.name ?? ''} colour={a.colour} />
              <span><b>{t('shell.athleteTab', { name: a.name, age: a.age })}</b>{a.plays.length > 0 && <small>{playsLine(a.plays)}</small>}</span>
              {on ? <VhIcon name="check" /> : <span />}
            </MenuItem>
          );
        })}
        <li role="presentation"><hr className="shell-menu__hr" /></li>
        <MenuItem className="shell-mi" onClick={pick(onFamily)}>
          <span className="shell-mi__i"><VhIcon name="family" /></span>
          <span><b>{t('shell.menu.family')}</b><small>{t('shell.menu.familySub')}</small></span>
          <span />
        </MenuItem>
        <li className="shell-menu__n" role="presentation">{t('shell.menu.note')}</li>
      </Menu>
    </>
  );
}
