// The entry slip's state and openEntrySlip({ athleteId, measure, measuredOn }), the cross-group contract (01-base;
// G1-C5). One slip at a time. EntrySlipHost (mounted in AppShell) draws whatever is open here: the tray under the card
// on /scorecard (600 px and wider), else B3a's bottom sheet. The save bar's state and the last saved outcome live here
// too, so the Scorecard page (save bar, redraw) and the host (which saves) share them.
//
// G1-C6: a switch of the selected athlete closes an open slip of another athlete, whoever called selectAthlete
// (openEntrySlip switches first, then opens), and records it for the shell's toast ("Mia’s open slip was closed.
// Nothing was stamped."). Stamps that couldn't save are kept by pendingStampsStore.ts.
import { create } from 'zustand';

import type { AthleteResults, LastSwitch, LatestValue } from '../../domain/athlete';
import { now } from '../../domain/clock';
import { isIsoDate, isoDate } from '../../domain/dates';
import { useAthleteStore } from '../../stores/AthleteStore';

import type { QueueKind } from './pendingStampsStore';

export interface EntrySlipRequest {
  athleteId: string;
  measure: string;
  /** YYYY-MM-DD; the parent's local today when left out. Never later than local today. */
  measuredOn?: string;
}

/**
 * What the promise from openEntrySlip resolves with when the slip closes. `queued`: the stamp couldn't save and is
 * kept on this device until it does (G1-C6); `saved` is then false.
 */
export type EntrySlipResult = { saved: boolean; queued?: boolean };

/** The open slip. */
export interface OpenSlip {
  /** Unique per opening: a new id resets the slip (opening another box drops unsaved input). */
  id: number;
  athleteId: string;
  measure: string;
  /** The date the stamp is saved with (YYYY-MM-DD). */
  measuredOn: string;
  /** The parent's local today when the slip opened. */
  today: string;
  /** Where focus goes back when the slip closes (the box, or the button that opened it). */
  returnFocus: HTMLElement | null;
  /** The page the slip belongs to; the host stamps it when it first draws the slip, and closes it on a page change. */
  path: string | null;
}

/**
 * The save bar (desktop and phone): resting (null or another athlete's), saving, saved; and (G1-C6) kept: stamps
 * waiting on this device, worded by why the last save failed. The store holds saving and saved; the bar works out
 * "kept" from pendingStampsStore (it survives a reload). Tests and the demo pass any of them as SaveBar's `state`.
 */
export type SaveBarState =
  | { athleteId: string; status: 'saving' }
  | { athleteId: string; status: 'saved'; at: number }
  | { athleteId: string; status: 'kept'; kind: QueueKind; count: number };

/** A switch that closed an open slip (the toast's second line). */
export interface ClosedBySwitch {
  /** The switch that closed it (AthleteStore.lastSwitch). */
  lastSwitch: LastSwitch;
  /** Whose slip it was. */
  athleteId: string;
  measure: string;
}

/**
 * The values a save returned. The page draws from them until the source moves on (`base` is what the source held when
 * the save started), so a source that refreshes late still shows the stamp at once.
 */
export interface SavedOutcome {
  athleteId: string;
  latest: Record<string, LatestValue>;
  results: AthleteResults;
  base: { latest: Record<string, LatestValue>; results: AthleteResults | null };
}

type EntrySlipState = {
  /** The open slip, or null. */
  open: OpenSlip | null;
  saveBar: SaveBarState | null;
  outcome: SavedOutcome | null;
  /** The Scorecard's tray slot under the card (desktop layout only); null elsewhere. */
  traySlot: HTMLElement | null;
  /** The last switch that closed an open slip. */
  closedBySwitch: ClosedBySwitch | null;
};

export const useEntrySlipStore = create<EntrySlipState>()(() => ({ open: null, saveBar: null, outcome: null, traySlot: null, closedBySwitch: null }));

const resolvers = new Map<number, (result: EntrySlipResult) => void>();
let nextId = 1;

function settle(id: number, result: EntrySlipResult): void {
  const resolve = resolvers.get(id);
  resolvers.delete(id);
  resolve?.(result);
}

function focusTarget(slip: OpenSlip): HTMLElement | null {
  const el = slip.returnFocus;
  if (el && el.isConnected && el !== document.body) return el;
  const measure = slip.measure.replace(/["\\]/g, '');
  return document.querySelector<HTMLElement>(`button[data-measure="${measure}"]`);
}

/** The element that has focus now, unless it is the page itself. */
function activeElement(): HTMLElement | null {
  if (typeof document === 'undefined') return null;
  const el = document.activeElement;
  return el instanceof HTMLElement && el !== document.body ? el : null;
}

/**
 * Opens the entry slip for one athlete's measure (01-base cross-group contract; callers: G2 "fill to sharpen",
 * G3 "Add today's height", C7 "measure again").
 * - `measuredOn` defaults to the parent's local today; a date after today, or not a YYYY-MM-DD day, is refused: nothing
 *   opens and the promise resolves `{ saved: false }`.
 * - When `athleteId` is another of the parent's athletes, it first switches with `selectAthlete(athleteId, 'link')`
 *   (the shell's "Now showing" toast).
 * - A slip already open is replaced (its promise resolves `{ saved: false }`; unsaved input is dropped).
 * - Resolves `{ saved: true }` after a stamp saved, `{ saved: false }` when the slip closed without one (✕, Escape, a
 *   page change, a read-only source, an unknown athlete or measure).
 */
export function openEntrySlip(request: EntrySlipRequest): Promise<EntrySlipResult> {
  const today = isoDate(now());
  const { athleteId, measure } = request;
  const measuredOn = request.measuredOn ?? today;
  if (!athleteId || !measure || !isIsoDate(measuredOn) || measuredOn > today) {
    if (import.meta.env.DEV) console.warn('openEntrySlip refused', { measure, measuredOn });
    return Promise.resolve({ saved: false });
  }

  // Switch first, then open (G1-C6 closes an open slip on every switch; this order keeps the new one).
  const athletes = useAthleteStore.getState();
  if (athletes.selectedAthleteId !== athleteId && athletes.athletes.some((a) => a.id === athleteId)) {
    athletes.selectAthlete(athleteId, 'link');
  }

  const previous = useEntrySlipStore.getState().open;
  const id = nextId++;
  const slip: OpenSlip = {
    id, athleteId, measure, measuredOn, today, path: null,
    // Opening another box from a slip: focus goes back to that box, not into the old slip.
    returnFocus: activeElement(),
  };
  const promise = new Promise<EntrySlipResult>((resolve) => resolvers.set(id, resolve));
  useEntrySlipStore.setState({ open: slip });
  if (previous) settle(previous.id, { saved: false });
  return promise;
}

/**
 * Closes the open slip (if any; with `id`, only that slip) and resolves its promise. Focus returns to the box (or
 * whatever opened the slip) unless `restoreFocus` is false (the page is gone).
 */
export function closeEntrySlip(result: EntrySlipResult = { saved: false }, options: { restoreFocus?: boolean; id?: number } = {}): void {
  const slip = useEntrySlipStore.getState().open;
  if (!slip || (options.id !== undefined && options.id !== slip.id)) return;
  useEntrySlipStore.setState({ open: null });
  settle(slip.id, result);
  if (options.restoreFocus === false) return;
  // After React has drawn the page without the slip (and with the new stamp).
  setTimeout(() => focusTarget(slip)?.focus(), 0);
}

/** The host stamps the page the slip opened on (see OpenSlip.path). */
export function stampSlipPath(id: number, path: string): void {
  const open = useEntrySlipStore.getState().open;
  if (open?.id === id && open.path === null) useEntrySlipStore.setState({ open: { ...open, path } });
}

export function setTraySlot(el: HTMLElement | null): void {
  if (useEntrySlipStore.getState().traySlot !== el) useEntrySlipStore.setState({ traySlot: el });
}

export function markSaving(athleteId: string): void {
  useEntrySlipStore.setState({ saveBar: { athleteId, status: 'saving' } });
}

export function markSaved(outcome: SavedOutcome, at: number = now().getTime()): void {
  useEntrySlipStore.setState({ saveBar: { athleteId: outcome.athleteId, status: 'saved', at }, outcome });
}

/** A failed save puts the bar back where it was before (C6 adds the error bars). */
export function markSaveFailed(athleteId: string, before: SaveBarState | null): void {
  const bar = useEntrySlipStore.getState().saveBar;
  if (bar?.athleteId === athleteId && bar.status === 'saving') useEntrySlipStore.setState({ saveBar: before });
}

/** Waiting stamps saved by a flush (G1-C6): "Saved to {Name}’s card · a moment ago". */
export function markFlushed(athleteId: string, at: number = now().getTime()): void {
  useEntrySlipStore.setState({ saveBar: { athleteId, status: 'saved', at } });
}

/** Back to nothing open, nothing saved (tests; sign out). Open promises resolve `{ saved: false }`. */
export function resetEntrySlip(): void {
  const open = useEntrySlipStore.getState().open;
  useEntrySlipStore.setState({ open: null, saveBar: null, outcome: null, traySlot: null, closedBySwitch: null });
  if (open) settle(open.id, { saved: false });
}

/** The measure whose slip is open for this athlete, or null. */
export function useOpenSlipMeasure(athleteId: string | null): string | null {
  return useEntrySlipStore((s) => (athleteId && s.open?.athleteId === athleteId ? s.open.measure : null));
}

/** The save bar's state for this athlete (null: resting). */
export function useSaveBarState(athleteId: string | null): SaveBarState | null {
  return useEntrySlipStore((s) => (athleteId && s.saveBar?.athleteId === athleteId ? s.saveBar : null));
}

/**
 * Switching athlete closes an open slip of another athlete (G1-C6), whoever switched: a tab, an avatar, a link, a
 * notification or openEntrySlip itself (which switches first, then opens). Nothing is stamped; focus stays where the
 * switch put it. The switch is recorded for the toast's second line.
 */
function closeOnSwitch(lastSwitch: LastSwitch | null, selectedAthleteId: string | null): void {
  const slip = useEntrySlipStore.getState().open;
  if (!slip || slip.athleteId === selectedAthleteId) return;
  if (lastSwitch?.changed && lastSwitch.athleteId === selectedAthleteId) {
    useEntrySlipStore.setState({ closedBySwitch: { lastSwitch, athleteId: slip.athleteId, measure: slip.measure } });
  }
  closeEntrySlip({ saved: false }, { id: slip.id, restoreFocus: false });
}

useAthleteStore.subscribe((state, previous) => {
  if (state.selectedAthleteId !== previous.selectedAthleteId) closeOnSwitch(state.lastSwitch, state.selectedAthleteId);
});
