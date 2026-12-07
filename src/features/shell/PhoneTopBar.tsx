import { useState } from 'react';
import { Link as RouterLink, useNavigate } from 'react-router-dom';

import { AthleteAvatar, AthleteAvatarButton, athleteColourStyle, Tag, VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { AdminMenu } from './AdminMenu';
import { SignOutGroup } from './AppBar';
import { AthleteSwitchSheet } from './AthleteSwitchSheet';
import { Bell, type BellNotifications } from './Bell';
import { ShellLogo } from './ShellLogo';
import { SwitchPill } from './SwitchPill';
import { PHONE_SHEET_FROM, type ShellModel } from './useShell';

function Chips({ shell }: { shell: ShellModel }) {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const [sheetOpen, setSheetOpen] = useState(false);
  const { athletes, raisedId, variant } = shell;

  if (variant === 'loading') {
    return (
      <span className="shell-chips" aria-busy="true">
        <span className="shell-sr" role="status">{t('shell.athletesLoading')}</span>
        {[0, 1, 2].map((i) => <span key={i} className="vh-av" aria-hidden="true" style={{ background: 'var(--cream-300)', borderColor: 'var(--line-strong)', margin: '0 7px' }} />)}
      </span>
    );
  }

  if (variant === 'one') {
    const a = athletes[0];
    // One athlete: nothing to switch, only the name.
    return (
      <span className="shell-chips">
        <span className="shell-chip" style={athleteColourStyle(a.colour)}><AthleteAvatar name={a.name ?? ''} colour={a.colour} /><span>{a.name}</span></span>
      </span>
    );
  }

  if (athletes.length >= PHONE_SHEET_FROM) {
    const raised = athletes.find((a) => a.id === raisedId) ?? null;
    return (
      <span className="shell-chips">
        <SwitchPill raised={raised} expanded={sheetOpen} popup="dialog" onClick={() => setSheetOpen(true)} />
        <AthleteSwitchSheet open={sheetOpen} onClose={() => setSheetOpen(false)} athletes={athletes} raisedId={raisedId}
          onAthlete={(id) => shell.switchTo(id, 'avatar')} onFamily={() => navigate(routes.family)} />
      </span>
    );
  }

  // The athlete on screen is spelled out in their colour; the others are avatars. On family-wide pages every
  // athlete is an avatar that opens their scorecard.
  return (
    <span className="shell-chips">
      {athletes.map((a) => (a.id === raisedId ? (
        <span key={a.id} className="shell-chip" style={athleteColourStyle(a.colour)}>
          <AthleteAvatar name={a.name ?? ''} colour={a.colour} /><span>{t('shell.athleteTab', { name: a.name, age: a.age })}</span>
        </span>
      ) : (
        <AthleteAvatarButton key={a.id} name={a.name ?? ''} colour={a.colour} label={t('shell.switchTo', { name: a.name })}
          onClick={() => shell.switchTo(a.id, 'avatar')} />
      )))}
    </span>
  );
}

/** Staff on a phone: the admin pages as icon links (the desktop bar spells them out). */
function StaffLinks({ pathname }: { pathname: string }) {
  const { t } = useStaticTranslation();
  const on = pathname === routes.sportScoreData;
  const combineDayOn = pathname === routes.adminCombineDay;
  return (
    <nav className="shell-chips" aria-label={t('shell.productNav')}>
      <RouterLink to={routes.sportScoreData} className="shell-iconlink" aria-label={t('shell.admin.sportScoreData')} aria-current={on ? 'page' : undefined}>
        <VhIcon name="assessment" size={22} />
      </RouterLink>
      <RouterLink to={routes.adminCombineDay} className="shell-iconlink" aria-label={t('shell.admin.combineDayAdmin')} aria-current={combineDayOn ? 'page' : undefined}>
        <VhIcon name="ticket" size={22} />
      </RouterLink>
    </nav>
  );
}

export interface PhoneTopBarProps {
  shell: ShellModel;
  notifications?: BellNotifications;
}

/** Phone (below 600 px): crest, the athlete chips, bell; the variants' actions at the end. */
export function PhoneTopBar({ shell, notifications }: PhoneTopBarProps) {
  const { t } = useStaticTranslation();
  const { variant, home } = shell;
  const parent = variant === 'loading' || variant === 'error' || variant === 'one' || variant === 'many';
  return (
    <header className="shell-mtop">
      <ShellLogo to={home.to} title={home.title} mark />
      {(variant === 'loading' || variant === 'one' || variant === 'many') && <Chips shell={shell} />}
      {variant === 'staff' && <StaffLinks pathname={shell.pathname} />}
      {shell.guestCard && (
        <b className="shell-mtitle">
          {shell.guestCard.name ? t('guest.nav.cardOf', { name: shell.guestCard.name }) : t('guest.nav.yourCard')}
        </b>
      )}
      <span className="shell-sp" />
      <div className="shell-end">
        {variant === 'guest' && <Tag className="shell-gtag">{t('guest.nav.guestTag')}</Tag>}
        {variant === 'staff' && <SignOutGroup email={shell.email} />}
        {variant === 'none' && <>{shell.isAdmin && <AdminMenu compact />}<SignOutGroup email={shell.email} /></>}
        {parent && (
          <>
            {notifications && <Bell {...notifications} />}
            {shell.isAdmin && <AdminMenu compact />}
          </>
        )}
      </div>
    </header>
  );
}
