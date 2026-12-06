import Button from '@mui/material/Button';

import { CardFrame, VhIcon } from '../../components/vh';
import type { GrowthData } from '../../domain/growthData';
import { pronounsFor } from '../../domain/pronouns';

import { BmiPair } from './BmiPair';
import { useGrowthText } from './growthCopy';
import { GrowthHeader } from './GrowthHeader';
import type { GrowthLayout } from './growthHeaderText';
import { GrowthMeaning } from './GrowthMeaning';
import { GrowthNumbers } from './GrowthNumbers';
import { HeightChart } from './HeightChart';
import { heightChartData } from './heightChartModel';
import { HEIGHTS_ID, HeightLog } from './HeightLog';

export type { GrowthLayout } from './growthHeaderText';

export interface GrowthViewProps {
  data: GrowthData;
  /** desktop: 1200 px and wider; tablet: 600 to 1199 px; phone: under 600 px. */
  layout: GrowthLayout;
  /** "Add today’s height" (header, the log's Today row, the phone list). Left out: no add buttons. */
  onAddHeight?: () => void;
  /** "Add weight" in the BMI card when there is no weight. */
  onAddWeight?: () => void;
}

/** No height yet: what the chart's plot says instead ("Add Ava’s height to see the estimate at 18.") and the add button. */
export function ChartEmpty({ data, onAddHeight }: { data: GrowthData; onAddHeight?: () => void }) {
  const { text } = useGrowthText();
  const name = data.subject.name;
  return (
    <div className="gr-empty" data-testid="growth-empty">
      <p>{name ? text('emptyChart', { name }) : text('emptyChartNoName')}</p>
      {onAddHeight && (
        <Button size="small" variant="contained" color="gold" startIcon={<VhIcon name="plus" />} onClick={onAddHeight}>{text('addHeight')}</Button>
      )}
    </div>
  );
}

/**
 * The Growth page's body, presentational (G3-C3): everything comes from one GrowthData, so G6 can pass a guest object
 * with sample flags. p08 Growth C, "Road to 18":
 * - desktop: header, the wide chart with the numbers on it, then the log, BMI and "What it means" in three columns;
 * - tablet: the same blocks stacked, the numbers above the chart, BMI and meaning side by side;
 * - phone: title and sub, the numbers, the small chart, the log, BMI, the short meaning.
 */
export function GrowthView({ data, layout, onAddHeight, onAddWeight }: GrowthViewProps) {
  const { text, t } = useGrowthText();
  const phone = layout === 'phone';
  const name = data.subject.name;

  const empty = data.state.kind === 'noHeight' ? <ChartEmpty data={data} onAddHeight={onAddHeight} /> : undefined;

  const numbers = (variant: 'overlay' | 'card' | 'phone') => <GrowthNumbers data={data} variant={variant} text={text} t={t} />;
  const chart = (
    <HeightChart {...heightChartData(data)} variant={phone ? 'small' : 'wide'} name={name} pronoun={pronounsFor(data.subject.gender)}
      oneHeightMessage={data.remeasure ? { dueOn: data.remeasure.dueOn, due: data.remeasure.due } : { dueOn: null }}
      emptyMessage={empty} tableId={HEIGHTS_ID}>
      {layout === 'desktop' ? numbers('overlay') : undefined}
    </HeightChart>
  );
  const log = <HeightLog data={data} layout={layout} text={text} t={t} onAddHeight={onAddHeight} />;
  const bmi = <BmiPair data={data} text={text} onAddWeight={onAddWeight} />;

  if (phone) {
    return (
      <div className="gr-phone" data-layout="phone">
        <GrowthHeader data={data} layout={layout} text={text} />
        {numbers('phone')}
        {chart}
        {log}
        {bmi}
        <GrowthMeaning data={data} text={text} short />
      </div>
    );
  }

  return (
    <div className="gr-pad" data-layout={layout}>
      <GrowthHeader data={data} layout={layout} text={text} onAddHeight={onAddHeight} />
      {layout === 'tablet' && <CardFrame className="gr-nums-card" component="div">{numbers('card')}</CardFrame>}
      {chart}
      <div className={layout === 'desktop' ? 'gr-grid' : 'gr-grid gr-grid--tablet'}>
        {log}
        {bmi}
        <GrowthMeaning data={data} text={text} />
      </div>
    </div>
  );
}
