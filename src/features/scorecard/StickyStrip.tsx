import { LetterPatches, SharpnessRuler } from '../../components/vh';
import type { PatchLetter, PatchState } from '../../components/vh';

import { sharpnessAria } from './boardCopy';
import type { ScorecardModel } from './model';
import type { Translate } from './translate';

/** Phone: the one sticky strip under the top bar: "No. 1 so far" + sport (or "—"), small patches, slim ruler. */
export function StickyStrip({ model, no1, t }: { model: ScorecardModel; no1: string | null; t: Translate }) {
  const states = Object.fromEntries(model.events.map((e) => [e.letter, e.patch])) as Partial<Record<PatchLetter, PatchState>>;
  const label = t('scorecard.strip.sharpness', { defaultValue: 'Sharpness' });
  return (
    <div className="sc-strip" data-testid="sticky-strip">
      <p className="sc-strip__no1" style={{ margin: 0 }}>
        <small>{t('scorecard.strip.no1', { defaultValue: 'No. 1 so far' })}</small>
        <b>{no1 ?? '—'}</b>
      </p>
      <LetterPatches states={states} size="sm" label={t('scorecard.strip.patches', { defaultValue: 'Letter patches' })} />
      {model.sharpness === null ? <span className="sc-skel" style={{ gridColumn: '1 / -1', height: 14 }} aria-hidden="true" /> : (
        <SharpnessRuler value={model.sharpness} variant="slim" inverse homeMax={model.homeMax} label={label} legend={null}
          ariaLabel={sharpnessAria(label, model.sharpness, model.homeMax, t)} />
      )}
    </div>
  );
}
