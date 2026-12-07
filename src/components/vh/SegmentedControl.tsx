import ToggleButton from '@mui/material/ToggleButton';
import ToggleButtonGroup from '@mui/material/ToggleButtonGroup';
import type { ReactNode } from 'react';

import './vh.css';

export interface SegmentedOption<T extends string> {
  value: T;
  label: ReactNode;
}

export interface SegmentedControlProps<T extends string> {
  /** Accessible name of the group ("Gender"). */
  label: string;
  options: SegmentedOption<T>[];
  value: T | null;
  onChange: (value: T) => void;
  disabled?: boolean;
  className?: string;
}

/** One choice of a few (.seg), on MUI's ToggleButtonGroup restyled by the theme. Each segment is 44 px tall. */
export function SegmentedControl<T extends string>({ label, options, value, onChange, disabled, className }: SegmentedControlProps<T>) {
  return (
    <ToggleButtonGroup
      className={className ? `vh-seg ${className}` : 'vh-seg'}
      aria-label={label}
      exclusive
      value={value}
      disabled={disabled}
      onChange={(_e, next: T | null) => {
        // Picking the chosen segment again keeps it: a segmented control always holds one answer once given.
        if (next !== null && next !== value) onChange(next);
      }}
    >
      {options.map((o) => (
        <ToggleButton key={o.value} value={o.value} disableRipple>{o.label}</ToggleButton>
      ))}
    </ToggleButtonGroup>
  );
}
