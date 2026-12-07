import Button from '@mui/material/Button';
import { useNavigate } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { routes } from '../../routes';
import { useCompareStore } from '../../stores/CompareStore';
import type { SportActionsContext } from '../sport/SportActions';
import { useT } from '../sport/useSportDetail';

import { cmpText } from './compareCopy';

import './compare.css';

/**
 * "Compare with…" in a sport's actions row (C4's `compare` slot): picks this sport, then goes to the list with the bar.
 * Beside the list (1360 px and wider) the list is already there: it scrolls into view. Over the list (600 to 1359 px) the
 * panel closes onto `/standings`. On a phone it returns to `/standings` in compare mode, where the ticks appear.
 */
export function CompareWithButton({ entry, mode }: SportActionsContext) {
  const t = useT();
  const navigate = useNavigate();
  const slug = entry.sport.slug;
  const onClick = () => {
    const store = useCompareStore.getState();
    store.add(slug);
    if (mode === 'beside') {
      document.querySelector('.st-filters')?.scrollIntoView?.({ block: 'start' });
      return;
    }
    if (mode === 'page') store.setPicking(true);
    navigate(routes.standings);
  };
  return (
    <Button className="cmp-with" size="small" variant="outlined" startIcon={<VhIcon name="compare" />} onClick={onClick}>
      {cmpText('withButton', t)}
    </Button>
  );
}
