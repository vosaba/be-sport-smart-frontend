import type { ElementType, ReactNode } from 'react';

import emptyScorecard from './assets/empty-scorecard.svg';

import './vh.css';

export interface EmptyStateProps {
  title: ReactNode;
  titleAs?: ElementType;
  text?: ReactNode;
  /** One action, usually a gold button. */
  action?: ReactNode;
  /** An image address; null for none. Defaults to the brand book's empty scorecard (clipboard, pennant, whistle). */
  illustration?: string | null;
  compact?: boolean;
  className?: string;
}

export function EmptyState({ title, titleAs: Title = 'h3', text, action, illustration = emptyScorecard, compact = false, className }: EmptyStateProps) {
  return (
    <div className={['vh-empty', compact && 'vh-empty--compact', className].filter(Boolean).join(' ')}>
      {illustration && <img src={illustration} alt="" width={230} height={163} />}
      <Title className="vh-empty__title">{title}</Title>
      {text && <p>{text}</p>}
      {action && <div className="vh-empty__act">{action}</div>}
    </div>
  );
}
