import Button from '@mui/material/Button';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useLayoutEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

import { SportPatch, VhIcon } from '../../components/vh';
import { MAX_PICKS, MIN_PICKS } from '../../domain/compare';
import { useSportName } from '../../hooks/useSportName';
import { paths } from '../../routes';
import { useCompareStore } from '../../stores/CompareStore';
import { useSportCatalog } from '../../stores/SportCatalogStore';
import { PHONE_QUERY } from '../shell/useShell';
import { useT } from '../sport/useSportDetail';

import { cmpText, goLabel, limitText } from './compareCopy';

import './compare.css';

/** The bar's height, so the list can leave that much room at its foot (the bar never covers the last rows). */
function useHeight(ref: React.RefObject<HTMLElement>, active: boolean, fallback: number): number {
  const [height, setHeight] = useState(fallback);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!active || !el) return undefined;
    const measure = () => setHeight(Math.ceil(el.getBoundingClientRect().height) || fallback);
    measure();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, [ref, active, fallback]);
  return height;
}

/**
 * The compare bar (p05 A desktop 3 and phone 3), after the list: fixed at the window foot on desktop, above the tab bar on
 * phones. Desktop: icon, "Compare", a removable chip per pick, "Tick 2 or 3 sports" or "Pick one more (optional)", "Clear",
 * "Compare" (disabled under 2) or "Compare 3 sports". Phone: "Clear" and "Compare 3 sports" ("Pick 1 more" under 2), only in
 * compare mode. A spacer in the page gives the list room under it. It comes after the list in the tab order.
 */
export function CompareBar() {
  const t = useT();
  const navigate = useNavigate();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  const { catalogue } = useSportCatalog(false);
  const { sportName } = useSportName();
  const picked = useCompareStore((s) => s.picked);
  const picking = useCompareStore((s) => s.picking);
  const bar = useRef<HTMLDivElement>(null);
  const shown = phone ? picking : picked.length > 0;
  const height = useHeight(bar, shown, phone ? 60 : 66);
  if (!shown) return null;

  const store = useCompareStore.getState();
  const count = picked.length;
  const ready = count >= MIN_PICKS;
  const full = count >= MAX_PICKS;
  const key = (slug: string) => catalogue?.sports.find((s) => s.slug === slug)?.key ?? slug;
  const go = () => navigate(paths.compare(picked));
  const clear = <button type="button" className="cmp-clear" onClick={() => store.clear()}>{cmpText('clear', t)}</button>;
  const status = <span className="cmp-sr" role="status">{cmpText('picked', t, { count, max: MAX_PICKS })}</span>;

  return (
    <>
      <div className="cmp-spacer" style={{ height }} aria-hidden="true" />
      <div ref={bar} className={phone ? 'cmp-bar cmp-bar--m' : 'cmp-bar'} role="region" aria-label={cmpText('bar', t)}>
        {status}
        {phone ? (
          <>
            {full && <span className="cmp-limit">{limitText(t)}</span>}
            {clear}
            <Button variant="contained" color="gold" size="small" disabled={!ready} onClick={go} endIcon={<VhIcon name="arrow-right" />}>
              {ready ? goLabel(count, t) : cmpText('pickMore', t)}
            </Button>
          </>
        ) : (
          <>
            <VhIcon name="compare" />
            <b className="cmp-bar__lab">{cmpText('bar', t)}</b>
            {picked.map((slug) => {
              const name = sportName(key(slug));
              return (
                <span key={slug} className="cmp-chip">
                  <SportPatch sport={key(slug)} size="md" />
                  {name}
                  <button type="button" aria-label={cmpText('remove', t, { sport: name })} onClick={() => store.remove(slug)}><VhIcon name="close" /></button>
                </span>
              );
            })}
            {full ? <span className="cmp-limit">{limitText(t)}</span>
              : <span className="cmp-empty">{cmpText(count === 2 ? 'slotOptional' : 'slotTick', t)}</span>}
            <span className="cmp-bar__sp" />
            {clear}
            <Button variant="contained" color="gold" size="small" disabled={!ready} onClick={go} endIcon={ready ? <VhIcon name="arrow-right" /> : undefined}>
              {ready ? goLabel(count, t) : cmpText('go', t)}
            </Button>
          </>
        )}
      </div>
    </>
  );
}
