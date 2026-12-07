import Button from '@mui/material/Button';

import { EmptyState, VhIcon } from '../../components/vh';
import emptyScorecard from '../../components/vh/assets/empty-scorecard.svg';
import type { Translate } from '../scorecard/translate';

import { problemText, type SharedProblem as ProblemKind } from './sharedCopy';

/**
 * The page when there is no card to show (p11 B "Shared page: states"): a link that is off or never existed (one
 * answer for both), an empty card, too many tries, a failed load. The same words for a bad code as for a turned-off
 * link, so nobody can tell which codes exist.
 */
export function SharedProblem({ kind, name, onRetry, t }: { kind: ProblemKind; name: string | null; onRetry?: () => void; t: Translate }) {
  const copy = problemText(kind, name, t);
  if (kind === 'empty') {
    return (
      <main className="shr-state" id="main">
        <EmptyState titleAs="h1" title={copy.title} text={copy.text} illustration={emptyScorecard} />
      </main>
    );
  }
  const icon = kind === 'off' ? 'link' : kind === 'rateLimited' ? 'clock' : 'offline';
  return (
    <main className="shr-state" id="main" role={kind === 'error' ? 'alert' : undefined}>
      <div className="shr-state__in">
        <span className="shr-state__ico" aria-hidden="true"><VhIcon name={icon} /></span>
        <h1>{copy.title}</h1>
        <p>{copy.text}</p>
        {kind === 'error' && onRetry && (
          <Button variant="outlined" color="primary" onClick={onRetry}>{copy.retry}</Button>
        )}
      </div>
    </main>
  );
}
