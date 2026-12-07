import Dialog from '@mui/material/Dialog';
import { useEffect, useId, useState } from 'react';

import { YoutubeEmbed } from '../../components/common/youtube-embed/YoutubeEmbed';
import { VhIcon } from '../../components/vh';

import type { HowTo } from './howTo';
import { howToText, slipText } from './slipCopy';
import type { Translate } from './translate';

export interface HowToDialogProps {
  open: boolean;
  onClose: () => void;
  howTo: HowTo;
  label: string;
  /** Opened with "Watch the how-to video": the player loads at once (that press is the tap). */
  playNow: boolean;
  /** G2-C6: the public sport page opens the how-to with its picture first (the slip shows the picture beside it). */
  withPicture?: boolean;
  t: Translate;
}

const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/**
 * How to measure, in full (replaces today's HowToMeasure for signed-in use): the steps (or the runtime description)
 * and the video. The player loads only after a tap, from youtube-nocookie.com. Offline or failed: "The video can’t
 * load right now. The steps above are all you need." in its place.
 */
export function HowToDialog({ open, onClose, howTo, label, playNow, withPicture = false, t }: HowToDialogProps) {
  const titleId = useId();
  const [play, setPlay] = useState(playNow);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (open) {
      setPlay(playNow);
      setFailed(false);
    }
  }, [open, playNow]);

  useEffect(() => {
    if (!open) return undefined;
    const off = () => setFailed(true);
    window.addEventListener('offline', off);
    return () => window.removeEventListener('offline', off);
  }, [open]);

  const unavailable = failed || (play && isOffline());
  return (
    <Dialog open={open} onClose={onClose} className="es-dlg" aria-labelledby={titleId}>
      <div className="es-dlg__h">
        <h2 id={titleId}>{howToText('dialogTitle', t, { measure: label })}</h2>
        <button type="button" className="vh-iconbtn" aria-label={howToText('close', t)} onClick={onClose}><VhIcon name="close" /></button>
      </div>
      <div className="es-dlg__b">
        {withPicture && howTo.picture && <img className="es-dlg__pic" src={howTo.picture.src} alt={howTo.picture.alt} />}
        {howTo.steps.length > 0 ? (
          <ol>{howTo.steps.map((s, i) => <li key={s}><b aria-hidden="true">{i + 1}</b><span>{s}</span></li>)}</ol>
        ) : howTo.description && <p>{howTo.description}</p>}
        {howTo.videoId && (unavailable ? (
          <p className="es-dlg__off" role="status">{howToText('videoUnavailable', t)}</p>
        ) : play ? (
          <YoutubeEmbed embedId={howTo.videoId} titleKey={howToText('videoTitle', t, { measure: label.toLowerCase() })} noCookie onError={() => setFailed(true)} />
        ) : (
          <button type="button" className="es-link" onClick={() => setPlay(true)}><VhIcon name="video" />{slipText('watchVideo', t)}</button>
        ))}
      </div>
    </Dialog>
  );
}
