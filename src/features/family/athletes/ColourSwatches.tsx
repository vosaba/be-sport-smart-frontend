import { VhIcon } from '../../../components/vh';
import { initialOf } from '../../../components/vh/initials';
import { athleteColourLabels, athleteColourNames, type AthleteColour } from '../../../theme/vh/tokens';
import type { Translate } from '../../scorecard/translate';

import { pickableColours, type TakenColours } from './athleteFormSchema';

export interface ColourSwatchesProps {
  value: AthleteColour;
  onChange: (colour: AthleteColour) => void;
  /** Colours other athletes use, with their names. */
  taken: TakenColours;
  /** The accessible name of the group (the field label's id). */
  labelledBy?: string;
  t: Translate;
}

const listNames = (names: string[], t: Translate) =>
  names.length <= 1 ? names.join('') : t('family.athletes.colour.names', { first: names.slice(0, -1).join(', '), last: names[names.length - 1] });

/**
 * The six athlete colours in order: blue, red, green, purple, orange, teal (44 px round swatches). A colour another
 * athlete uses shows that athlete's initial and can't be picked ("Blue, taken by Leo") while any free colour
 * remains; with all six used, every colour can be picked.
 */
export function ColourSwatches({ value, onChange, taken, labelledBy, t }: ColourSwatchesProps) {
  const pickable = pickableColours(taken);
  return (
    <div className="af-sws" role="group" aria-labelledby={labelledBy}>
      {athleteColourNames.map((colour) => {
        const names = taken[colour] ?? [];
        const label = athleteColourLabels[colour];
        const style = { ['--kc' as string]: `var(--athlete-${colour})` };
        if (!pickable.has(colour)) {
          return (
            <span key={colour} className="af-csw af-csw--taken" style={style} role="img"
              aria-label={t('family.athletes.colour.taken', { colour: label, names: listNames(names, t) })}>
              {initialOf(names[0] ?? '')}
            </span>
          );
        }
        const on = colour === value;
        const name = names.length > 0 && colour !== value
          ? t('family.athletes.colour.used', { colour: label, names: listNames(names, t) })
          : label;
        return (
          <button key={colour} type="button" className={on ? 'af-csw af-csw--on' : 'af-csw'} style={style}
            aria-pressed={on} aria-label={name} onClick={() => onChange(colour)}>
            {on ? <VhIcon name="check" /> : names.length > 0 ? initialOf(names[0]) : null}
          </button>
        );
      })}
    </div>
  );
}
