import { VhIcon } from '../../components/vh';
import type { Translate } from '../scorecard/translate';

export interface AddAthleteTileProps {
  onAdd: () => void;
  t: Translate;
}

/** The dashed tile after the cards (design `addtile`): "Add another athlete". FamilyPage decides when it shows. */
export function AddAthleteTile({ onAdd, t }: AddAthleteTileProps) {
  return (
    <button type="button" className="fam-addtile" onClick={onAdd}>
      <VhIcon name="plus" />
      <b>{t('family.tile.title')}</b>
      <span>{t('family.tile.text')}</span>
    </button>
  );
}
