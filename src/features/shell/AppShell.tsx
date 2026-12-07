import useMediaQuery from '@mui/material/useMediaQuery';
import { type ReactNode, useEffect } from 'react';

import { AnnouncerStrip } from '../../components/common/AnnouncerStrip';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import { AthleteEditorHost } from '../family/athletes/AthleteEditorHost';
import { GuestHosts } from '../guest/GuestHosts';
import { EntrySlipHost } from '../scorecard/EntrySlipHost';

import { AppBar } from './AppBar';
import { AthleteTabs } from './AthleteTabs';
import type { BellNotifications } from './Bell';
import { PhoneTabBar } from './PhoneTabBar';
import { PhoneTopBar } from './PhoneTopBar';
import { SwitchToast } from './SwitchToast';
import { PHONE_QUERY, useShell } from './useShell';

import './shell.css';

export interface AppShellProps {
  children: ReactNode;
  /** The bell's state, from the notifications panel (G1-C7). Without it no bell is drawn. */
  notifications?: BellNotifications;
}

/**
 * Shell B, the frame every page sits in (G1-C3): the bar, one tab per athlete in their colour and the Family tab,
 * the guest, staff, loading, failed, no-athlete and one-athlete variants, the phone top bar and five bottom tabs,
 * the "Now showing" toast, the entry slip's host (G1-C5) and the athlete editor's host (G4-C3). Draws nothing until
 * the first user check has answered.
 * Who lands where is B3b's (src/routing/guards.tsx); the shell only draws the variant.
 *
 * Theme: only the shell's own chrome sits inside the Varsity Heritage scope (VhThemeProvider). The page content
 * stays outside it, under the app's outer theme, so today's pages (the old dashboard, Sport score data) keep their
 * look; new pages put themselves in the scope, as B3a's components and the B3b states already do.
 */
export function AppShell({ children, notifications }: AppShellProps) {
  const { t } = useStaticTranslation();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const shell = useShell({
    athlete: (name) => t('shell.logoTitle', { name }),
    family: t('shell.logoTitleFamily'),
    guest: t('shell.logoTitleGuest'),
    staff: t('shell.logoTitleStaff'),
  });
  const { variant } = shell;
  const parent = variant === 'loading' || variant === 'error' || variant === 'one' || variant === 'many';
  const guest = variant === 'guest';
  const tabbar = phone && (parent || guest);

  // Lets fixed parts of today's pages (the old phone dashboard's drawer) make room for the bottom tabs.
  useEffect(() => {
    document.documentElement.classList.toggle('shell-has-tabbar', tabbar);
    return () => document.documentElement.classList.remove('shell-has-tabbar');
  }, [tabbar]);

  if (variant === 'hidden') return null;
  const className = ['shell', phone ? 'shell--phone' : 'shell--desk', tabbar && 'shell--tabbar'].filter(Boolean).join(' ');

  return (
    <div className={className} data-variant={variant}>
      <VhThemeProvider className="shell-top">
        {phone ? <PhoneTopBar shell={shell} notifications={notifications} /> : (
          <>
            <AppBar shell={shell} notifications={notifications} />
            {(variant === 'many' || variant === 'loading') && <AthleteTabs shell={shell} loading={variant === 'loading'} />}
          </>
        )}
        {parent && !phone && <SwitchToast athletes={shell.athletes} />}
        {/* G6-C7: the announcer strip under the bar (p14 B) on every page: on phones it sticks with the top bar. */}
        {phone && <AnnouncerStrip />}
      </VhThemeProvider>
      <main className="shell-main">
        {/* On the desktop the bar scrolls away; the strip sticks to the top of the window instead. */}
        {!phone && <AnnouncerStrip className="vh-strip-live--sticky" />}
        {children}
      </main>
      {/* The entry slip, opened from any page with openEntrySlip (G1-C5). */}
      <EntrySlipHost />
      {/* Add, edit and delete an athlete, opened from any page with openAdd / openEdit (G4-C3). */}
      <AthleteEditorHost />
      {/* The welcome sheet, "Add another child", the Clear card undo: for a guest only (G6-C3). */}
      {guest && <GuestHosts phone={phone} />}
      {tabbar && (
        <VhThemeProvider className="shell-bottom">
          <PhoneTabBar pathname={shell.pathname} one={variant === 'one'} guest={guest} />
          <SwitchToast athletes={shell.athletes} phone />
        </VhThemeProvider>
      )}
    </div>
  );
}
