import Button from '@mui/material/Button';

import { VhIcon } from '../../components/vh';
import type { GrowthData } from '../../domain/growthData';

import type { GrowthText } from './growthCopy';
import { growthSub, growthTitle, type GrowthLayout } from './growthHeaderText';

export interface GrowthHeaderProps {
  data: GrowthData;
  layout: GrowthLayout;
  text: GrowthText;
  /** "Add today’s height" (desktop and tablet header); left out: no button (a read-only view). */
  onAddHeight?: () => void;
}

/** The page title, its "From … latest height and weight" line and, on wider screens, the primary add button. */
export function GrowthHeader({ data, layout, text, onAddHeight }: GrowthHeaderProps) {
  const phone = layout === 'phone';
  return (
    <header className={phone ? 'gr-head gr-head--phone' : 'gr-head'}>
      <div>
        <h1>{growthTitle(data, text)}</h1>
        <p data-testid="growth-sub">{growthSub(data, text, phone)}</p>
      </div>
      {!phone && onAddHeight && (
        <Button variant="contained" color="primary" startIcon={<VhIcon name="plus" />} onClick={onAddHeight}>{text('addHeight')}</Button>
      )}
    </header>
  );
}
