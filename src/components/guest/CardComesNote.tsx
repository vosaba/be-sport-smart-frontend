import { pronounsFor } from '../../domain/pronouns';
import { filledBoxLabels } from '../../features/guest/guestSummary';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useGuestCardStore } from '../../stores/GuestCardStore';
import { VhIcon } from '../vh/VhIcon';

import '../../features/guest/guest.css';

/**
 * "Mia's 4 boxes come with her: Height, Weight, Wing span, Long jump." (design p12 A, "First athlete, prefilled"): shown
 * on "Name your first athlete" while the guest card is being saved as the athlete. Nothing when the card has no boxes.
 */
export function CardComesNote() {
  const { t } = useStaticTranslation();
  const name = useGuestCardStore((s) => s.name);
  const gender = useGuestCardStore((s) => s.gender);
  const values = useGuestCardStore((s) => s.values);
  const labels = filledBoxLabels({ values }, t);
  if (labels.length === 0) return null;
  const possessive = pronounsFor(gender).possessive;
  const text = name
    ? t('guest.import.comesWith', { count: labels.length, name, possessive, list: labels.join(', ') })
    : t('guest.import.comesWithNoName', { count: labels.length, list: labels.join(', ') });
  return <div className="gu-comes" role="status" data-testid="card-comes-note"><VhIcon name="saved" /><span>{text}</span></div>;
}
