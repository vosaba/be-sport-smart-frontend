/** Loading: a skeleton band and boxes (desktop), or a skeleton strip and lines (phone). */
export function ScorecardSkeleton({ phone, label }: { phone: boolean; label: string }) {
  if (phone) {
    return (
      <div aria-busy="true" aria-label={label} role="status">
        <div className="sc-strip"><span className="sc-skel" style={{ height: 40 }} /><span /></div>
        <div className="sc-phone">
          <span className="sc-skel sc-skel--title" />
          {[0, 1, 2, 3].map((i) => <span key={i} className="sc-skel sc-skel--box" />)}
        </div>
      </div>
    );
  }
  return (
    <div aria-busy="true" aria-label={label} role="status">
      <div className="sc-band">
        <div className="sc-band__top"><div style={{ flex: 1 }}><span className="sc-skel sc-skel--title" /><span className="sc-skel sc-skel--line" /></div><div className="sc-band__sharp"><span className="sc-skel sc-skel--ruler" /></div></div>
        <div className="sc-tiles">{[0, 1, 2, 3, 4].map((i) => <span key={i} className="sc-skel sc-skel--tile" />)}</div>
      </div>
      <div className="sc-pad">
        <div className="sc-card">
          {[2, 3, 3, 2, 3].map((n, c) => (
            <div key={c} className="sc-col">
              <span className="sc-skel sc-skel--head" />
              {Array.from({ length: n }, (_, i) => <span key={i} className="sc-skel sc-skel--box" />)}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
