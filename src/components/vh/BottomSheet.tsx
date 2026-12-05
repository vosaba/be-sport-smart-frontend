import Drawer from '@mui/material/Drawer';
import { type ReactNode, useId } from 'react';

import { VhIcon } from './VhIcon';

import './vh.css';

interface SheetContentProps {
  title: ReactNode;
  titleId: string;
  onClose?: () => void;
  closeLabel?: string;
  footer?: ReactNode;
  children?: ReactNode;
}

function SheetContent({ title, titleId, onClose, closeLabel = 'Close', footer, children }: SheetContentProps) {
  return (
    <div className="vh-sheet__in">
      <div className="vh-sheet__grab" aria-hidden="true" />
      <div className="vh-sheet__head">
        <h2 className="vh-sheet__title" id={titleId}>{title}</h2>
        {onClose && (
          <button type="button" className="vh-iconbtn" aria-label={closeLabel} onClick={onClose}>
            <VhIcon name="close" />
          </button>
        )}
      </div>
      <div className="vh-sheet__body">{children}</div>
      {footer && <div className="vh-sheet__foot">{footer}</div>}
    </div>
  );
}

export interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  footer?: ReactNode;
  children?: ReactNode;
  closeLabel?: string;
}

/**
 * The bottom sheet (base of the entry slip on phones): an MUI Drawer from the bottom, so focus moves in, stays in,
 * Escape closes it and focus returns to where it was. At most 720 px wide on larger screens.
 */
export function BottomSheet({ open, onClose, title, footer, children, closeLabel }: BottomSheetProps) {
  const titleId = useId();
  return (
    <Drawer anchor="bottom" open={open} onClose={onClose}
      PaperProps={{ role: 'dialog', 'aria-modal': true, 'aria-labelledby': titleId, className: 'vh-sheet-paper' } as object}>
      <SheetContent title={title} titleId={titleId} onClose={onClose} closeLabel={closeLabel} footer={footer}>{children}</SheetContent>
    </Drawer>
  );
}

export interface BottomSheetPanelProps {
  title: ReactNode;
  onClose?: () => void;
  footer?: ReactNode;
  children?: ReactNode;
  closeLabel?: string;
  className?: string;
}

/** The same sheet drawn in place, without the modal (for a sheet that is part of the page, and the demo). */
export function BottomSheetPanel({ title, onClose, footer, children, closeLabel, className }: BottomSheetPanelProps) {
  const titleId = useId();
  return (
    <section className={className ? `vh-sheet ${className}` : 'vh-sheet'} aria-labelledby={titleId}>
      <SheetContent title={title} titleId={titleId} onClose={onClose} closeLabel={closeLabel} footer={footer}>{children}</SheetContent>
    </section>
  );
}
