import Button from '@mui/material/Button';

import { AthleteAvatar, BottomSheet, VhIcon } from '../../components/vh';
import type { AthleteView } from '../../domain/athlete';
import { useStaticTranslation } from '../../hooks/UseTranslation';

import { playsLine } from './playsLine';

export interface AthleteSwitchSheetProps {
  open: boolean;
  onClose: () => void;
  athletes: AthleteView[];
  raisedId: string | null;
  onAthlete: (athleteId: string) => void;
  onFamily: () => void;
}

/** Phone, 5 or more athletes: "Who are we looking at?" (shell A's sheet) without "Add athlete" (README decision 3). */
export function AthleteSwitchSheet({ open, onClose, athletes, raisedId, onAthlete, onFamily }: AthleteSwitchSheetProps) {
  const { t } = useStaticTranslation();
  const pick = (run: () => void) => () => { onClose(); run(); };
  return (
    <BottomSheet open={open} onClose={onClose} title={t('shell.sheet.title')} closeLabel={t('shell.close')}>
      <div className="shell-sheet-rows">
        {athletes.map((a) => {
          const on = a.id === raisedId;
          return (
            <button key={a.id} type="button" className="shell-sheet-row" aria-pressed={on} onClick={pick(() => onAthlete(a.id))}>
              <AthleteAvatar name={a.name ?? ''} colour={a.colour} size="lg" />
              <span><b>{t('shell.athleteTab', { name: a.name, age: a.age })}</b>{a.plays.length > 0 && <small>{playsLine(a.plays)}</small>}</span>
              {on ? <VhIcon name="check" /> : <span />}
            </button>
          );
        })}
      </div>
      <div className="vh-sheet__foot">
        <Button startIcon={<VhIcon name="family" />} onClick={pick(onFamily)}>{t('shell.sheet.family')}</Button>
      </div>
      <p className="shell-sheet-note">{t('shell.sheet.note')}</p>
    </BottomSheet>
  );
}
