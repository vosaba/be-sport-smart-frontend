import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import { useSnackbar } from 'notistack';
import { useEffect, useId, useRef, useState } from 'react';

import { BottomSheet, VhIcon } from '../../components/vh';
import type { Translate } from '../../domain/translate';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';

import { shText } from './shareCopy';
import { copyAddress } from './shareSport';

import './sportShare.css';

export interface ShareSportDialogProps {
  open: boolean;
  onClose: () => void;
  /** Phones: B3a's bottom sheet; wider screens: a dialog. */
  sheet: boolean;
  sportName: string;
  /** `${origin}/sports/<slug>`. */
  address: string;
  t: Translate;
}

/**
 * "Share the Volleyball page" (p06 A detail): what the page is, its address with "Copy link" (Clipboard API; the toast
 * "Link copied"), and the line that it never shows a child. The address is only the sport's.
 */
export function ShareSportDialog({ open, onClose, sheet, sportName, address, t }: ShareSportDialogProps) {
  const titleId = useId();
  const title = shText('title', t, { sport: sportName });
  const body = <ShareBody address={address} t={t} title={title} titleId={sheet ? undefined : titleId} onClose={sheet ? undefined : onClose} />;
  if (sheet) {
    return (
      <BottomSheet open={open} onClose={onClose} title={title} closeLabel={shText('close', t)}>
        <VhThemeProvider>{body}</VhThemeProvider>
      </BottomSheet>
    );
  }
  return (
    <Dialog open={open} onClose={onClose} className="sd-share-dlg" aria-labelledby={titleId}>
      <VhThemeProvider>{body}</VhThemeProvider>
    </Dialog>
  );
}

interface ShareBodyProps {
  address: string;
  t: Translate;
  title: string;
  /** The dialog's own heading (the sheet draws its own title). */
  titleId?: string;
  onClose?: () => void;
}

function ShareBody({ address, t, title, titleId, onClose }: ShareBodyProps) {
  const { enqueueSnackbar } = useSnackbar();
  const [failed, setFailed] = useState(false);
  const [status, setStatus] = useState('');
  const urlRef = useRef<HTMLSpanElement>(null);
  const timer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const copy = async () => {
    window.clearTimeout(timer.current);
    if (await copyAddress(address)) {
      setFailed(false);
      setStatus(shText('copied', t));
      enqueueSnackbar(shText('copied', t), { variant: 'success' });
      timer.current = window.setTimeout(() => setStatus(''), 4000);
    } else {
      setFailed(true);
      setStatus('');
      // Selected, so a long press or Ctrl+C copies it by hand.
      const node = urlRef.current;
      const selection = window.getSelection();
      if (node && selection) {
        const range = document.createRange();
        range.selectNodeContents(node);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  };

  return (
    <div className={titleId ? 'sd-share' : 'sd-share sd-share--sheet'}>
      {titleId && (
        <div className="sd-share__h">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="vh-iconbtn" aria-label={shText('close', t)} onClick={onClose}><VhIcon name="close" /></button>
        </div>
      )}
      <p>{shText('text', t)}</p>
      <div className="sd-share__row">
        <span className="sd-share__url" ref={urlRef} data-testid="share-address" aria-label={shText('addressLabel', t)} role="textbox" aria-readonly="true" tabIndex={0}>{address}</span>
        <Button variant="contained" color="primary" size="small" startIcon={<VhIcon name="copy" />} onClick={() => { void copy(); }}>
          {shText('copy', t)}
        </Button>
      </div>
      <span className="sd-sr" role="status">{status}</span>
      {failed && <p className="sd-share__err" role="alert"><VhIcon name="info" />{shText('copyFailed', t)}</p>}
      <p className="sd-share__note-fine"><VhIcon name="shield" /><span>{shText('privacy', t)}</span></p>
    </div>
  );
}
