import type { AthleteSource } from '../../domain/athlete';
import { useGuestSource } from '../../features/guest/guestSource';
import { useAccountKind } from '../../hooks/useAccountKind';

import { useInjectedAthleteSource } from './context';
import { useSignedInSource } from './signedInSource';

/**
 * The current athlete, as one typed source (01-base B3b item 5). Pages read the athlete only through this, so
 * signed-in parents, guests (G6-C3) and the shared link (G6-C6) need no branches:
 * - a source provided by AthleteSourceProvider (the shared link, tests) wins;
 * - a signed-in parent gets the selected athlete ('signedIn');
 * - anyone else gets the guest card ('guest'). While the first user check runs, the guest source is returned
 *   with status 'loading'.
 */
export function useCurrentAthlete(): AthleteSource {
  const injected = useInjectedAthleteSource();
  const account = useAccountKind();
  const signedIn = useSignedInSource(!injected && account === 'parent');
  const guest = useGuestSource(!injected && account === 'guest');

  if (injected) return injected;
  if (account === 'parent') return signedIn;
  if (account === 'loading') return guest.status === 'loading' ? guest : loadingGuest(guest);
  return guest;
}

const loadingCache = new WeakMap<AthleteSource, AthleteSource>();

function loadingGuest(guest: AthleteSource): AthleteSource {
  let source = loadingCache.get(guest);
  if (!source) {
    source = { ...guest, status: 'loading' };
    loadingCache.set(guest, source);
  }
  return source;
}
