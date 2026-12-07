import useMediaQuery from '@mui/material/useMediaQuery';

import { VhIcon } from '../../components/vh';
import { PHONE_QUERY } from '../shell/useShell';
import { useT } from '../sport/useSportDetail';

import { cmpText } from './compareCopy';

import './compare.css';

/** The note at the end of the chip row, desktop only: compare icon and "Tick 2 or 3 sports to compare them." */
export function CompareNote() {
  const t = useT();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  if (phone) return null;
  return <span className="cmp-note"><VhIcon name="compare" />{cmpText('note', t)}</span>;
}
