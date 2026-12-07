import Drawer from '@mui/material/Drawer';
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Link as RouterLink, useLocation, useNavigate } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import type { CatalogueEntry } from '../../domain/sports/catalogue';
import { useSportName } from '../../hooks/useSportName';
import { routes } from '../../routes';
import { VhThemeProvider } from '../../theme/vh/VhThemeProvider';
import type { StandingsPanelContext } from '../standings/StandingsPage';
import type { StandingsData } from '../standings/useStandingsData';

import type { SportActionsProps } from './SportActions';
import { SportDetail } from './SportDetail';
import { regionLabelText, sdText } from './sportDetailCopy';
import { useT } from './useSportDetail';

import './sportDetail.css';

/** C3's row link for a sport ("[data-slug] .st-nm"): where focus goes back when the panel or the full page closes. */
function focusRow(slug: string): void {
  const row = document.querySelector(`[data-slug="${slug.replace(/["\\]/g, '')}"]`);
  row?.querySelector<HTMLElement>('.st-nm')?.focus();
}

/** A full page (phones) that just closed: the list that replaces it gives its row the focus. */
let closedPage: { slug: string; at: number } | null = null;
const RETURN_WINDOW_MS = 2000;

/**
 * True when the entry before this one is in the app, so Back stays in it. A pasted or shared /standings/<slug> (the
 * first entry of the tab) answers false. BrowserRouter keeps the entry's index in history.state; in-memory routers
 * (tests) fall back to the location key ("default" for the first entry).
 */
function hasInAppEntryBefore(locationKey: string): boolean {
  const idx = (window.history.state as { idx?: unknown } | null)?.idx;
  return typeof idx === 'number' ? idx > 0 : locationKey !== 'default';
}

/** Leaves the sport: Back when the previous entry is in the app, else /standings in place of this entry. */
function useCloseSport() {
  const navigate = useNavigate();
  const location = useLocation();
  return useCallback(() => {
    if (hasInAppEntryBefore(location.key)) navigate(-1);
    else navigate(routes.standings, { replace: true });
  }, [navigate, location.key]);
}

export interface SportDetailSlotProps extends StandingsPanelContext {
  /** Tests fill C5's and C6's action slots here. */
  slots?: SportActionsProps['slots'];
}

/**
 * The sport detail by width (G2-C4, README architect decision 3), drawn in C3's panel slot:
 * - 1360 px and wider: beside the list, a named region; the list stays usable (no dimming, no close). On /standings it
 *   shows the No. 1 sport.
 * - 600 to 1359 px: over the dimmed list, a modal dialog with the same name; ✕ and Escape close it, focus stays in it and
 *   goes back to the row. Back closes it (the address was pushed); a deep link closes to /standings.
 * - under 600 px: a full page in place of the list, with a back row "← Standings"; the bottom tabs stay.
 */
export function SportDetailSlot({ data, entry, mode, slots }: SportDetailSlotProps) {
  if (mode === 'beside') return <BesidePanel data={data} entry={entry} slots={slots} />;
  if (mode === 'over') return <OverPanel data={data} entry={entry} slots={slots} />;
  return <FullPage data={data} entry={entry} slots={slots} />;
}

interface ModeProps {
  data: StandingsData;
  entry: CatalogueEntry | null;
  slots?: SportActionsProps['slots'];
}

function useRegionLabel(entry: CatalogueEntry | null, data: StandingsData): string {
  const t = useT();
  const { sportName } = useSportName();
  return entry ? regionLabelText(sportName(entry.sport.key), data.athlete?.name ?? null, t) : '';
}

function BesidePanel({ data, entry, slots }: ModeProps) {
  // On /standings: the No. 1 sport (nothing while nothing is ranked).
  const first = data.ranking === 'ranked' ? data.rows[0] ?? null : null;
  const shown = entry ?? (first ? data.bySlug(first.slug) : null);
  const label = useRegionLabel(shown, data);
  useReturnFocusAfterPage(shown);
  if (!shown) return null;
  return (
    <div className="sd sd--beside" role="region" aria-label={label}>
      <SportDetail data={data} entry={shown} mode="beside" slots={slots} />
    </div>
  );
}

function OverPanel({ data, entry, slots }: ModeProps) {
  const t = useT();
  const close = useCloseSport();
  // The last sport stays drawn while the panel slides out.
  const [last, setLast] = useState<CatalogueEntry | null>(entry);
  if (entry && entry !== last) setLast(entry);
  const shown = entry ?? last;
  const label = useRegionLabel(shown, data);
  const headingId = useId();
  useReturnFocusAfterPage(entry);

  const closeButton = (
    <button type="button" className="vh-iconbtn vh-iconbtn--inv sd-x" aria-label={sdText('close', t)} onClick={close}>
      <VhIcon name="close" />
    </button>
  );
  return (
    <Drawer
      anchor="right"
      open={entry !== null}
      onClose={close}
      disableRestoreFocus
      ModalProps={{ keepMounted: false }}
      SlideProps={{ onExited: () => { if (last) focusRow(last.sport.slug); setLast(null); } }}
      PaperProps={{ className: 'sd-over', role: 'dialog', 'aria-modal': true, 'aria-label': label } as object}
    >
      {shown && (
        <VhThemeProvider>
          <div className="sd sd--over">
            <SportDetail data={data} entry={shown} mode="over" close={closeButton} headingId={headingId} slots={slots} />
          </div>
        </VhThemeProvider>
      )}
    </Drawer>
  );
}

function FullPage({ data, entry, slots }: ModeProps) {
  const t = useT();
  const close = useCloseSport();
  const label = useRegionLabel(entry, data);
  const headingId = useId();
  const slug = entry?.sport.slug ?? null;
  const ref = useRef<HTMLDivElement>(null);
  useReturnFocusAfterPage(entry);

  // A new sport page starts at the top, with the focus on its name; leaving it hands the row back to the list.
  useEffect(() => {
    if (!slug) return undefined;
    window.scrollTo?.(0, 0);
    ref.current?.querySelector<HTMLElement>('h2')?.focus({ preventScroll: true });
    return () => { closedPage = { slug, at: Date.now() }; };
  }, [slug]);

  if (!entry) return null;
  return (
    <div ref={ref} className="sd-page">
      <RouterLink to={routes.standings} className="sd-back" onClick={(e) => { e.preventDefault(); close(); }}>
        <VhIcon name="chevron-left" />{sdText('back', t)}
      </RouterLink>
      <div className="sd sd--page" role="region" aria-label={label}>
        <SportDetail data={data} entry={entry} mode="page" headingId={headingId} slots={slots} />
      </div>
    </div>
  );
}

/** Back on the list after a full page (phones): its row gets the focus (and so scrolls into view). */
function useReturnFocusAfterPage(entry: CatalogueEntry | null) {
  useEffect(() => {
    if (entry || !closedPage) return;
    const { slug, at } = closedPage;
    closedPage = null;
    if (Date.now() - at <= RETURN_WINDOW_MS) focusRow(slug);
  }, [entry]);
}
