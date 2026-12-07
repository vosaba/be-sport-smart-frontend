import Button from '@mui/material/Button';
import Dialog from '@mui/material/Dialog';
import useMediaQuery from '@mui/material/useMediaQuery';
import { Fragment, useCallback, useEffect, useId, useRef, useState } from 'react';

import { apiErrorMessage } from '../../helpers/apiErrors';
import { AthleteAvatar, athleteColourStyle, BottomSheet, ToastCard, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { paths } from '../../routes';
import { useShareLink, useShareLinkStore } from '../../stores/ShareLinkStore';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import type { Translate } from '../scorecard/translate';
import { PHONE_QUERY } from '../shell/useShell';

import { createdOn, shareCopy } from './shareCopy';

import './athletes/athletes.css';
import './share.css';

/** The full address of the shared page: this site plus `/shared/<code>`. Never a name. */
export const sharedUrl = (code: string): string => `${window.location.origin}${paths.shared(code)}`;

export interface ShareLinkDialogProps {
  athlete: AthleteView & { name: string };
  open: boolean;
  onClose: () => void;
}

function useTranslate(): Translate {
  const { t: ts } = useStaticTranslation();
  return useCallback((key, options) => ts(key, options ?? {}) as string, [ts]);
}

/**
 * "Manage shared link" (p02 A, p11 B "The parent's side"): before (create), on (address, copy, preview, turn off),
 * on without an address (only a hash is stored, so "Copy a new link"), and the turn-off question. A dialog on desktop,
 * a bottom sheet on phones.
 */
export function ShareLinkDialog({ athlete, open, onClose }: ShareLinkDialogProps) {
  const t = useTranslate();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const titleId = useId();
  const entry = useShareLink(athlete.id);
  const [confirmOff, setConfirmOff] = useState(false);
  const name = athlete.name;
  const title = confirmOff ? shareCopy.offTitle(name, t) : entry.active ? shareCopy.onTitle(name, t) : shareCopy.beforeTitle(name, t);

  useEffect(() => {
    if (open) useShareLinkStore.getState().load(athlete.id).catch(() => undefined);
    else setConfirmOff(false);
  }, [open, athlete.id]);

  const body = <ShareLinkBody athlete={athlete} t={t} onClose={onClose} confirmOff={confirmOff} setConfirmOff={setConfirmOff} />;

  if (phone) {
    return (
      <BottomSheet open={open} onClose={onClose} title={title} closeLabel={shareCopy.close(t)} paperClassName="shl-sheet">
        <div className="shl-in">{body}</div>
      </BottomSheet>
    );
  }
  return (
    <Dialog open={open} onClose={onClose} aria-labelledby={titleId}
      PaperProps={{ className: 'af-dlg shl-dlg', role: 'dialog' } as object}>
      <VhThemeProvider className="af-scope">
        <div className="af-dlg-in">
          <header className="af-head" style={athleteColourStyle(athlete.colour)}>
            <span className="af-kline" aria-hidden="true" />
            <AthleteAvatar name={name} colour={athlete.colour} size="sm" />
            <h2 id={titleId}>{title}</h2>
            <button type="button" className="af-iconbtn af-close" aria-label={shareCopy.close(t)} onClick={onClose}><VhIcon name="close" /></button>
          </header>
          <div className="af-body shl-body">{body}</div>
        </div>
      </VhThemeProvider>
    </Dialog>
  );
}

interface BodyProps {
  athlete: AthleteView & { name: string };
  t: Translate;
  onClose: () => void;
  confirmOff: boolean;
  setConfirmOff: (on: boolean) => void;
}

/**
 * The state's main control takes focus each time the state changes (dialogs and sheets both: a modal's own focus trap
 * would otherwise leave focus on the frame). `display: contents` keeps the wrapper out of the layout.
 */
function ShareLinkBody(props: BodyProps) {
  const entry = useShareLink(props.athlete.id);
  const root = useRef<HTMLDivElement>(null);
  const stateKey = `${entry.status}-${entry.active}-${Boolean(entry.code)}-${props.confirmOff}`;
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const box = root.current;
      // Focus already on a control of this state (the address after a blocked copy, say): leave it.
      if (!box || (document.activeElement && box.contains(document.activeElement) && document.activeElement !== box)) return;
      box.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    });
    return () => cancelAnimationFrame(frame);
  }, [stateKey]);
  return <div ref={root} className="shl-state"><ShareLinkStates {...props} /></div>;
}

function ShareLinkStates({ athlete, t, onClose, confirmOff, setConfirmOff }: BodyProps) {
  const entry = useShareLink(athlete.id);
  const name = athlete.name;
  const [busy, setBusy] = useState<'create' | 'replace' | 'revoke' | null>(null);
  const [copied, setCopied] = useState(false);
  const [blocked, setBlocked] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const store = useShareLinkStore.getState;

  const fail = (error: unknown) => setProblem(apiErrorMessage(error, t));

  const make = async (replace: boolean) => {
    setBusy(replace ? 'replace' : 'create');
    setProblem(null);
    setCopied(false);
    setBlocked(false);
    try {
      const code = await store().create(athlete.id, replace);
      // A link made to be copied (the new-link button) is copied at once.
      if (replace) await copy(sharedUrl(code));
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setBlocked(false);
    } catch {
      // No clipboard (an insecure address, a blocked permission): select the text so it can be copied by hand.
      setCopied(false);
      setBlocked(true);
      input.current?.focus();
      input.current?.select();
    }
  };

  const turnOff = async () => {
    setBusy('revoke');
    setProblem(null);
    try {
      await store().revoke(athlete.id);
      setConfirmOff(false);
      setCopied(false);
      setBlocked(false);
    } catch (error) {
      fail(error);
    } finally {
      setBusy(null);
    }
  };

  const alert = problem && <p className="shl-alert" role="alert"><VhIcon name="info" />{problem}</p>;

  if (entry.status === 'loading') {
    return <p className="shl-wait" role="status" aria-busy="true">{shareCopy.loading(t)}</p>;
  }
  if (entry.status === 'error') {
    return (
      <Fragment key="failed">
        <p className="shl-alert" role="alert"><VhIcon name="info" />{shareCopy.loadFailed(t)}</p>
        <div className="shl-acts">
          <Button variant="contained" onClick={() => { useShareLinkStore.getState().load(athlete.id, { force: true }).catch(() => undefined); }}>
            {shareCopy.retry(t)}
          </Button>
          <Button variant="text" onClick={onClose}>{shareCopy.close(t)}</Button>
        </div>
      </Fragment>
    );
  }

  if (confirmOff) {
    return (
      <Fragment key="confirm">
        <p className="shl-text" id="shl-off-text">{shareCopy.offText(t)}</p>
        {alert}
        <div className="shl-acts">
          <Button variant="contained" color="secondary" data-autofocus startIcon={<VhIcon name="cancel" />} disabled={busy !== null}
            aria-describedby="shl-off-text" onClick={() => { void turnOff(); }}>
            {busy === 'revoke' ? shareCopy.working(t) : shareCopy.turnOff(t)}
          </Button>
          <Button variant="text" disabled={busy !== null} onClick={() => setConfirmOff(false)}>{shareCopy.keepOn(t)}</Button>
        </div>
      </Fragment>
    );
  }

  if (!entry.active) {
    return (
      <Fragment key="before">
        <p className="shl-text">{shareCopy.beforeText(name, athlete.gender, t)}</p>
        <p className="shl-note"><VhIcon name="shield" />{shareCopy.beforeNote(athlete.gender, t)}</p>
        {alert}
        <div className="shl-acts">
          <Button variant="contained" data-autofocus startIcon={<VhIcon name="link" />} disabled={busy !== null} onClick={() => { void make(false); }}>
            {busy === 'create' ? shareCopy.creating(t) : shareCopy.create(t)}
          </Button>
          <Button variant="text" disabled={busy !== null} onClick={onClose}>{shareCopy.notNow(t)}</Button>
        </div>
      </Fragment>
    );
  }

  const date = createdOn(entry.createdAt);
  const url = entry.code ? sharedUrl(entry.code) : null;
  // Each state is its own element, so the control that takes focus (autoFocus) is mounted fresh and focus never falls to the page.
  return (
    <Fragment key={url ? 'on' : 'hidden'}>
      {url ? (
        <>
          <div className="shl-addr">
            <input ref={input} className="shl-url" readOnly value={url} aria-label={shareCopy.address(t)} onFocus={(e) => e.currentTarget.select()}
              data-testid="share-url" />
            <Button variant="contained" data-autofocus startIcon={<VhIcon name="copy" />} onClick={() => { void copy(url); }}>{shareCopy.copy(t)}</Button>
          </div>
          <p className="shl-note"><VhIcon name="eye" />{shareCopy.createdLine(name, date, t)}</p>
        </>
      ) : (
        <p className="shl-note"><VhIcon name="eye" />{shareCopy.hiddenText(name, date, t)}</p>
      )}
      {copied && <ToastCard kind="ok" title={shareCopy.copied(t)} text={shareCopy.copiedText(name, t)} className="shl-toast" />}
      {blocked && <p className="shl-hint" role="status"><VhIcon name="copy" />{shareCopy.copyBlocked(t)}</p>}
      {alert}
      <div className="shl-acts">
        {!url && (
          <Button variant="contained" data-autofocus startIcon={<VhIcon name="copy" />} disabled={busy !== null} onClick={() => { void make(true); }}>
            {busy === 'replace' ? shareCopy.working(t) : shareCopy.copyNew(t)}
          </Button>
        )}
        <Button variant="outlined" startIcon={<VhIcon name="close" />} disabled={busy !== null} onClick={() => setConfirmOff(true)}>
          {shareCopy.turnOff(t)}
        </Button>
        {url && (
          <a className="shl-preview" href={url} target="_blank" rel="noopener noreferrer" aria-label={shareCopy.previewAria(name, t)}>
            <VhIcon name="eye" />{shareCopy.preview(name, t)}
          </a>
        )}
      </div>
    </Fragment>
  );
}
