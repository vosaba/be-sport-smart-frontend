import { type Day, DAYS } from './types';

export interface DayChipsProps {
  value: readonly Day[];
  onChange: (days: Day[]) => void;
  /** Accessible name of the group. */
  label: string;
  describedBy?: string;
  invalid?: boolean;
}

/** Seven day chips (design `dchips`): toggle buttons, 44 px tall. */
export function DayChips({ value, onChange, label, describedBy, invalid }: DayChipsProps) {
  const toggle = (day: Day) => onChange(value.includes(day) ? value.filter((d) => d !== day) : [...value, day]);
  return (
    <div className={invalid ? 'cd-chips cd-chips--bad' : 'cd-chips'} role="group" aria-label={label} aria-describedby={describedBy}>
      {DAYS.map((day) => (
        <button key={day} type="button" className="cd-chip" aria-pressed={value.includes(day)} onClick={() => toggle(day)}>{day}</button>
      ))}
    </div>
  );
}
