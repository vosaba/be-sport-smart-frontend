import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';

import { WelcomeSheet } from '../../components/guest/WelcomeSheet';
import { now } from '../../domain/clock';
import { useAccountKind } from '../../hooks/useAccountKind';
import { routes } from '../../routes';
import { useGuestCardStore } from '../../stores/GuestCardStore';
import { useMeasuresStore } from '../../stores/MeasuresStore';
import { PHONE_QUERY } from '../shell/useShell';
import { useSessionExpiryStore } from '../states/sessionExpiry';

import { closeWelcomeSheet, useWelcomeStore } from './welcomeStore';

/**
 * Draws the welcome sheet for a guest: on the first visit to /scorecard (once per device: answering or skipping marks
 * it seen), and whenever openWelcomeSheet() is called ("Edit" on Event S, Growth). Mounted once in AppShell.
 */
export function WelcomeSheetHost() {
  const account = useAccountKind();
  const { pathname } = useLocation();
  const welcomeSeen = useGuestCardStore((s) => s.welcomeSeen);
  const asked = useWelcomeStore((s) => s.open);
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const measures = useMeasuresStore((s) => s.measures);
  const name = useGuestCardStore((s) => s.name);
  const birthYear = useGuestCardStore((s) => s.birthYear);
  const birthMonth = useGuestCardStore((s) => s.birthMonth);
  const gender = useGuestCardStore((s) => s.gender);
  const card = useMemo(() => ({ name, birthYear, birthMonth, gender }), [name, birthYear, birthMonth, gender]);
  const today = useMemo(() => now(), []);

  const guest = account === 'guest';
  // A parent whose session just ran out sees the "signed out" strip, not a sheet asking who the card is for.
  const expired = useSessionExpiryStore((s) => s.open);
  const first = guest && !welcomeSeen && !expired && pathname === routes.scorecard;
  const open = guest && (asked || first);

  // A guest who signs in while the sheet is open leaves nothing open behind.
  useEffect(() => {
    if (!guest && asked) closeWelcomeSheet();
  }, [guest, asked]);

  if (!open) return null;
  const mode = welcomeSeen ? 'edit' : 'first';
  const dismiss = () => {
    if (!welcomeSeen) useGuestCardStore.getState().skipWelcome();
    closeWelcomeSheet();
  };
  return (
    <WelcomeSheet mode={mode} initial={card} today={today} measures={measures} phone={phone}
      onSubmit={(profile) => { useGuestCardStore.getState().setProfile(profile); closeWelcomeSheet(); }}
      onDismiss={dismiss} />
  );
}
