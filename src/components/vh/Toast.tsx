import type { ReactNode } from 'react';

import { type VhIconName, VhIcon } from './VhIcon';

import './vh.css';

/** ok: saved. top: a new No. 1. info: Combine Day news. switch: "Now showing Leo". err: could not save. */
export type ToastKind = 'ok' | 'top' | 'info' | 'switch' | 'err';

const ICON: Record<ToastKind, VhIconName> = { ok: 'check', top: 'star', info: 'ticket', switch: 'switch', err: 'info' };

export interface ToastCardProps {
  kind: ToastKind;
  title: ReactNode;
  text?: ReactNode;
  onClose?: () => void;
  closeLabel?: string;
  className?: string;
}

/**
 * The toast's look (.toast): navy card, round gold mark, title in capitals. Errors are cream with a red edge and
 * are announced as alerts; the others as status. Place it with MUI's Snackbar or notistack.
 */
export function ToastCard({ kind, title, text, onClose, closeLabel = 'Dismiss', className }: ToastCardProps) {
  const cls = ['vh-toast', `vh-toast--${kind}`, className].filter(Boolean).join(' ');
  return (
    <div className={cls} role={kind === 'err' ? 'alert' : 'status'}>
      <span className="vh-toast__st"><VhIcon name={ICON[kind]} /></span>
      <span className="vh-toast__body"><b>{title}</b>{text}</span>
      {onClose && (
        <button type="button" className="vh-iconbtn" aria-label={closeLabel} onClick={onClose}>
          <VhIcon name="close" />
        </button>
      )}
    </div>
  );
}
