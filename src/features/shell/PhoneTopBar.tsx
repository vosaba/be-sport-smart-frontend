import { useState } from 'react';
import { useNavigate } from 'react-router-dom';

import UserActionButton from '../../components/account/UserActionButton';
import { AthleteAvatar, AthleteAvatarButton, athleteColourStyle } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { AdminMenu } from './AdminMenu';
import { GuestActions, SignOutGroup } from './AppBar';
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

export interface PhoneTopBarProps {
  shell: ShellModel;
  notifications?: BellNotifications;
}

/** Phone (below 600 px): crest, the athlete chips, bell; the variants' actions at the end. */
export function PhoneTopBar({ shell, notifications }: PhoneTopBarProps) {
  const { variant, home } = shell;
  const parent = variant === 'loading' || variant === 'error' || variant === 'one' || variant === 'many';
  return (
    <header className="shell-mtop">
      <ShellLogo to={home.to} title={home.title} mark />
      {(variant === 'loading' || variant === 'one' || variant === 'many') && <Chips shell={shell} />}
      <span className="shell-sp" />
      <div className="shell-end">
        {variant === 'guest' && <GuestActions />}
        {variant === 'staff' && <SignOutGroup email={shell.email} />}
        {variant === 'none' && <>{shell.isAdmin && <AdminMenu compact />}<SignOutGroup email={shell.email} /></>}
        {parent && (
          <>
            {notifications && <Bell {...notifications} />}
            {shell.isAdmin && <AdminMenu compact />}
            {/* TEMP until G4-C7 (Sign out's only home). */}
            <UserActionButton />
          </>
        )}
      </div>
    </header>
  );
}
