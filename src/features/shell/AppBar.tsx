import Button from '@mui/material/Button';
import { Link as RouterLink, useLocation } from 'react-router-dom';

import { AthleteAvatar, VhIcon, type VhIconName } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { athleteColourNames } from '../../theme/vh/tokens';
import { signInPath, signUpPath } from '../guest/guestLinks';

import { AdminMenu } from './AdminMenu';
import { Bell, type BellNotifications } from './Bell';
import { isActive, useProductNav } from './productNav';
import { ShellLogo } from './ShellLogo';
import { COMBINE_DAY_ADMIN_READY, type ShellModel } from './useShell';
import { useSignOut } from './useSignOut';

function NavLink({ to, icon, label, on }: { to: string; icon: VhIconName; label: string; on: boolean }) {
  return (
    <RouterLink to={to} className={on ? 'on' : undefined} aria-current={on ? 'page' : undefined}>
      <VhIcon name={icon} /><span>{label}</span>
    </RouterLink>
  );
}

/** Email and a Sign out button: the no-athlete and staff bars. */
export function SignOutGroup({ email }: { email?: string }) {
  const { t } = useStaticTranslation();
  const signOut = useSignOut();
  return (
    <>
      {email && <span className="shell-email">{email}</span>}
      <Button startIcon={<VhIcon name="signout" />} onClick={() => void signOut()}>{t('shell.signOut')}</Button>
    </>
  );
}

/** Guest: "Sign in" and "Create free account", both coming back to the page the guest is on (`next`). */
export function GuestActions() {
  const { t } = useStaticTranslation();
  const { pathname } = useLocation();
  return (
    <>
      <Button component={RouterLink} to={signInPath(pathname)} className="shell-signin">{t('shell.signIn')}</Button>
      <Button component={RouterLink} to={signUpPath(pathname)} variant="contained" color="gold" className="shell-signup">{t('shell.createAccount')}</Button>
    </>
  );
}

/** Guest: the card's name and age where parents have the athlete switcher ("Mia, 11"), without a switcher. */
export function GuestWho({ card }: { card: NonNullable<ShellModel['guestCard']> }) {
  const { t } = useStaticTranslation();
  const label = card.name
    ? (card.age !== null ? t('shell.athleteTab', { name: card.name, age: card.age }) : card.name)
    : t('guest.nav.yourCard');
  return (
    <span className={card.name ? 'shell-gwho' : 'shell-gwho shell-gwho--none'}>
      {card.name && <AthleteAvatar name={card.name} colour={athleteColourNames[0]} />}
      <b>{label}</b>
    </span>
  );
}

export interface AppBarProps {
  shell: ShellModel;
  notifications?: BellNotifications;
}

/** The desktop bar of shell B: logo, product nav, bell, and the variant's end (Profile, Admin, account). */
export function AppBar({ shell, notifications }: AppBarProps) {
  const { t } = useStaticTranslation();
  const nav = useProductNav();
  const { variant, pathname, home } = shell;
  const parentWithNav = variant === 'loading' || variant === 'error' || variant === 'one' || variant === 'many';
  const guest = variant === 'guest';
  const profileOn = pathname === routes.family;

  return (
    <header className="shell-bar">
      <ShellLogo to={home.to} title={home.title} />

      {(parentWithNav || guest) && (
        <nav className="shell-nav" aria-label={t('shell.productNav')}>
          {nav.map((n) => <NavLink key={n.key} to={n.to} icon={n.icon} label={n.label} on={isActive(n.patterns, pathname)} />)}
        </nav>
      )}
      {variant === 'staff' && (
        <nav className="shell-nav" aria-label={t('shell.productNav')}>
          <NavLink to={routes.sportScoreData} icon="assessment" label={t('shell.admin.sportScoreData')} on={pathname === routes.sportScoreData} />
          {COMBINE_DAY_ADMIN_READY && (
            <NavLink to={routes.adminCombineDay} icon="ticket" label={t('shell.admin.combineDayAdmin')} on={pathname === routes.adminCombineDay} />
          )}
        </nav>
      )}

      <span className="shell-sp" />

      <div className="shell-end">
        {shell.guestCard && <GuestWho card={shell.guestCard} />}
        {variant === 'guest' && <GuestActions />}
        {variant === 'staff' && <SignOutGroup email={shell.email} />}
        {variant === 'none' && <>{shell.isAdmin && <AdminMenu />}<SignOutGroup email={shell.email} /></>}
        {parentWithNav && (
          <>
            {notifications && <Bell {...notifications} />}
            {shell.isAdmin && <AdminMenu />}
            {variant === 'one' && (
              <RouterLink to={routes.family} className={profileOn ? 'shell-famlink on' : 'shell-famlink'} aria-current={profileOn ? 'page' : undefined}>
                <VhIcon name="user" />{t('shell.nav.profile')}
              </RouterLink>
            )}
          </>
        )}
      </div>
    </header>
  );
}
