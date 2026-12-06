import type { GrowthLayout } from './growthHeaderText';

/** Loading: the shapes of the numbers, the chart and the log (G3-C3), in the layout's order. */
export function GrowthSkeleton({ layout, label }: { layout: GrowthLayout; label: string }) {
  const phone = layout === 'phone';
  return (
    <div className={phone ? 'gr-phone' : 'gr-pad'} aria-busy="true" aria-label={label} role="status" data-testid="growth-skeleton">
      <div>
        <span className="gr-skel gr-skel--title" />
        <span className="gr-skel gr-skel--line" />
      </div>
      <span className="gr-skel gr-skel--nums" data-skel="numbers" />
      <span className={phone ? 'gr-skel gr-skel--chart-sm' : 'gr-skel gr-skel--chart'} data-skel="chart" />
      <div className={layout === 'desktop' ? 'gr-grid' : 'gr-grid gr-grid--tablet'}>
        <span className="gr-skel gr-skel--log" data-skel="log" />
        {!phone && <span className="gr-skel gr-skel--card" />}
        {!phone && <span className="gr-skel gr-skel--card" />}
      </div>
    </div>
  );
}
