import './states.css';

export interface PageSkeletonProps {
  /** The screen-reader name of the waiting page ("Loading"). */
  label: string;
  /** How many card blocks to draw under the title (default 3). */
  blocks?: number;
}

/**
 * A page still loading, drawn as its rough shape (G6-C7; the box's "Loading: keep last results"): a title line, a
 * sub line and a few cards, in the Scorecard skeleton's colours. Pages with their own skeleton (Scorecard, Standings,
 * Growth) keep it; this is for the waits before a page knows its shape (the user check, the athlete list).
 */
export function PageSkeleton({ label, blocks = 3 }: PageSkeletonProps) {
  return (
    <div className="vh-skel-page" role="status" aria-label={label} aria-busy="true">
      <span className="vh-skel vh-skel--title" aria-hidden="true" />
      <span className="vh-skel vh-skel--line" aria-hidden="true" />
      <div className="vh-skel-page__grid" aria-hidden="true">
        {Array.from({ length: blocks }, (_, i) => <span key={i} className="vh-skel vh-skel--card" />)}
      </div>
    </div>
  );
}
