import { VhIcon } from '../../components/vh';

import type { Translate } from './translate';

/** The save bar's resting state (C5 and C6 add saving, saved and the error states). */
export function SaveBar({ name, t }: { name: string | null; t: Translate }) {
  return (
    <div className="sc-savebar" role="status">
      <VhIcon name="saved" />
      <span>
        {name
          ? t('scorecard.save.resting', { defaultValue: 'Stamps save to {{name}}’s card by themselves.', name })
          : t('scorecard.save.restingNoName', { defaultValue: 'Stamps save to the card by themselves.' })}
      </span>
    </div>
  );
}
