import Button from '@mui/material/Button';
import { forwardRef } from 'react';

import { VhIcon } from '../../components/vh';

import { type RightChildFlag, rightChildText } from './rightChild';
import type { Translate } from './translate';

const RIGHT_CHILD_COPY = {
  title: 'Right child?',
  yes: 'Yes, stamp it for {{name}}',
  // proposed: a guest card without a name
  yesNoName: 'Yes, stamp it',
  noName: 'this child',
  switch: 'No, switch athlete',
  close: 'No, close the slip',
} as const;

const copy = (key: keyof typeof RIGHT_CHILD_COPY, t: Translate, options: Record<string, unknown> = {}) =>
  t(`scorecard.rightChild.ui.${key}`, { defaultValue: RIGHT_CHILD_COPY[key], ...options });

export interface RightChildCheckProps {
  flag: RightChildFlag;
  name: string | null;
  /** Another athlete to switch to: "No, switch athlete"; else (one athlete, a guest) "No, close the slip". */
  canSwitch: boolean;
  t: Translate;
  onYes: () => void;
  onNo: () => void;
}

/**
 * "Right child?" (G1-C6; design: scorecard C detail "“Right child?” in the tray"): C2's sentence, "Yes, stamp it for
 * Mia" (saves) and "No, switch athlete" / "No, close the slip". Announced as an alert; takes focus when it appears.
 */
export const RightChildCheck = forwardRef<HTMLDivElement, RightChildCheckProps>(function RightChildCheck({ flag, name, canSwitch, t, onYes, onNo }, ref) {
  const who = name ?? copy('noName', t);
  const text = rightChildText(flag, who, t);
  return (
    <div ref={ref} className="es-rchild" role="alert" tabIndex={-1}>
      <b className="es-rchild__t"><VhIcon name="unknown" />{copy('title', t)}</b>
      <p>{text.charAt(0).toLocaleUpperCase('en') + text.slice(1)}</p>
      <div className="es-rchild__acts">
        <Button size="small" variant="contained" color="primary" onClick={onYes}>
          {name ? copy('yes', t, { name }) : copy('yesNoName', t)}
        </Button>
        <Button size="small" startIcon={<VhIcon name={canSwitch ? 'switch' : 'close'} />} onClick={onNo}>
          {copy(canSwitch ? 'switch' : 'close', t)}
        </Button>
      </div>
    </div>
  );
});
