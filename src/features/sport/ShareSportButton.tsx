import Button from '@mui/material/Button';
import { useCallback, useState } from 'react';

import { VhIcon } from '../../components/vh';
import type { Translate } from '../../domain/translate';
import { useSportName } from '../../hooks/useSportName';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import { shText } from './shareCopy';
import { shareWithSystem, sportShareAddress, sportShareHost } from './shareSport';
import { ShareSportDialog } from './ShareSportDialog';
import type { SportActionsContext } from './SportActions';

import './sportShare.css';

/**
 * "Share sport page" and its note (C6's `share` slot in the sport detail). It shares the public page of the sport
 * (`${origin}/sports/<slug>`): about the sport only, so it never reads the athlete (`source` is not used). On phones
 * with `navigator.share` the system sheet opens at once; otherwise, or when it fails, the dialog (a bottom sheet on
 * phones) with "Copy link".
 */
export function ShareSportButton({ entry, sportName, mode }: SportActionsContext) {
  const { t: ts } = useStaticTranslation();
  const t: Translate = useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
  const { sportName: nameOf } = useSportName();
  const [open, setOpen] = useState(false);
  const phone = mode === 'page';
  const slug = entry.sport.slug;
  const address = sportShareAddress(window.location.origin, slug);
  const name = sportName || nameOf(entry.sport.key);
  const noteId = `sd-share-note-${slug}`;

  const press = async () => {
    if (phone && await shareWithSystem(shText('shareTitle', t, { sport: name, brand: ts('common.brand') }), address) !== 'unavailable') return;
    setOpen(true);
  };

  return (
    <>
      <Button className="sd-share__btn" variant="outlined" color="primary" size="small" startIcon={<VhIcon name="share" />}
        aria-haspopup={phone ? undefined : 'dialog'} aria-describedby={noteId} onClick={() => { void press(); }}>
        {shText('button', t)}
      </Button>
      {/* On phones the foot of the screen keeps only the buttons (p06 A phone): the note is still read with the button. */}
      <p id={noteId} className={phone ? 'sd-sr' : 'sd-fine sd-share__note'}>
        {!phone && <VhIcon name="shield" />}
        <span>{shText('note', t, { host: sportShareHost(), slug })}</span>
      </p>
      <ShareSportDialog open={open} onClose={() => setOpen(false)} sheet={phone} sportName={name} address={address} t={t} />
    </>
  );
}
