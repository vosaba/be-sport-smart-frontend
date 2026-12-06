import Button from '@mui/material/Button';
import { Link as RouterLink } from 'react-router-dom';

import UserActionButton from '../../components/account/UserActionButton';
import { VhIcon, type VhIconName } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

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

/** Guest: "Sign in" and "Create free account" (G6 refines the guest shell). */
export function GuestActions() {
  const { t } = useStaticTranslation();
  return (
    <>
      <Button component={RouterLink} to={routes.signIn} className="shell-signin">{t('shell.signIn')}</Button>
      <Button component={RouterLink} to={routes.signUp} variant="contained" color="gold" className="shell-signup">{t('shell.createAccount')}</Button>
    </>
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
  const profileOn = pathname === routes.family;

  return (
    <header className="shell-bar">
      <ShellLogo to={home.to} title={home.title} />

      {parentWithNav && (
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
            {/* TEMP until G4-C7: the avatar menu is Sign out's only home until the Family page's account section. */}
            <UserActionButton />
          </>
        )}
      </div>
    </header>
  );
}
