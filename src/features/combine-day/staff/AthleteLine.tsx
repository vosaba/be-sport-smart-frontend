import { AthleteDot } from '../../../components/vh';
import type { StaffAthlete } from '../../../domain/combineDayStaff';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { athleteColourNames } from '../../../theme/vh/tokens';

import { genderWord } from './staffFormat';

const colourOf = (name: string) => (athleteColourNames as readonly string[]).includes(name) ? (name as (typeof athleteColourNames)[number]) : athleteColourNames[0];

/** "● Mia 11 · girl": the athlete's colour dot always comes with the name. A deleted athlete is "Athlete removed", no name. */
export function AthleteLine({ athlete, children }: { athlete: StaffAthlete | null; children?: React.ReactNode }) {
  const { t } = useStaticTranslation();
  if (!athlete) {
    return <span className="cda-ath cda-ath--gone"><i className="vh-kdot cda-ath__none" aria-hidden="true" />{t('combineDayStaff.athleteRemoved')}{children}</span>;
  }
  return (
    <span className="cda-ath">
      <AthleteDot colour={colourOf(athlete.colour)} />
      <b>{athlete.name}</b>
      <span className="cda-ath__who">{athlete.age} · {genderWord(athlete.gender, (k, o) => t(k, o))}</span>
      {children}
    </span>
  );
}
