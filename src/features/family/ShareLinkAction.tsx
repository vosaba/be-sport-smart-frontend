import { useCallback, useEffect, useRef, useState } from 'react';

import { VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useShareLink, useShareLinkStore } from '../../stores/ShareLinkStore';
import type { Translate } from '../scorecard/translate';

import { canShare, shareCopy } from './shareCopy';
import { ShareLinkDialog } from './ShareLinkDialog';

/**
 * Slot `athleteCardActions` (G4-C5): "Share read-only link" on the card of an athlete aged 13 or older (p02 A: only
 * Leo, 14), and "Read-only link is on · Manage" while a link is on. Both open the same dialog. Younger athletes get
 * nothing (and no call to the server).
 */
export function ShareLinkAction({ athlete }: { athlete: AthleteView }) {
  const eligible = canShare(athlete) && athlete.name !== null;
  if (!eligible) return null;
  return <ShareLinkActionFor athlete={athlete as AthleteView & { name: string }} />;
}

function ShareLinkActionFor({ athlete }: { athlete: AthleteView & { name: string } }) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const entry = useShareLink(athlete.id);
  const [open, setOpen] = useState(false);
  useEffect(() => { useShareLinkStore.getState().load(athlete.id).catch(() => undefined); }, [athlete.id]);
  const on = entry.status === 'ready' && entry.active;
  const button = useRef<HTMLButtonElement>(null);
  const wasOpen = useRef(false);

  // The button that opened the dialog may be replaced while it is open ("Share" becomes "Manage", and back), so the
  // dialog's own return of focus can find nothing: once it has closed, focus goes to the button that is there now.
  useEffect(() => {
    if (open) { wasOpen.current = true; return undefined; }
    if (!wasOpen.current) return undefined;
    wasOpen.current = false;
    const timers = [60, 250, 600].map((ms) => window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) button.current?.focus();
    }, ms));
    return () => timers.forEach(window.clearTimeout);
  }, [open]);

  return (
    <span className="fam-share">
      {on ? (
        <>
          <span className="fam-share__on"><VhIcon name="link" />{shareCopy.on(t)}</span>
          <button ref={button} type="button" className="fam-share__btn" aria-label={shareCopy.manageAria(athlete.name, t)} onClick={() => setOpen(true)}>
            {shareCopy.manage(t)}
          </button>
        </>
      ) : (
        <button ref={button} type="button" className="fam-share__btn" aria-label={shareCopy.offerAria(athlete.name, t)} onClick={() => setOpen(true)}>
          {shareCopy.offer(t)}
        </button>
      )}
      <ShareLinkDialog athlete={athlete} open={open} onClose={() => setOpen(false)} />
    </span>
  );
}
