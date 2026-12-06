// The entry slip's state and openEntrySlip({ athleteId, measure, measuredOn }), the cross-group contract (01-base).
// ┌────────────────────────────────────────────────────────────────────────────────────────────────────────────┐
// │ PLACEHOLDER (G1-C4). G1-C5 builds the slip: it fills this store and replaces openEntrySlip's body. Boxes    │
// │ already call openEntrySlip; the box whose slip is open is read from `open` (active look, aria-pressed).      │
// └────────────────────────────────────────────────────────────────────────────────────────────────────────────┘
import { create } from 'zustand';

export interface EntrySlipRequest {
  athleteId: string;
  measure: string;
  /** YYYY-MM-DD; the parent's local today when left out. */
  measuredOn?: string;
}

export type EntrySlipResult = { saved: boolean };

type EntrySlipState = {
  /** The open slip, or null. */
  open: EntrySlipRequest | null;
};

export const useEntrySlipStore = create<EntrySlipState>()(() => ({ open: null }));

/** Opens the entry slip for one athlete's measure. Placeholder until G1-C5: opens nothing, resolves not saved. */
export function openEntrySlip(request: EntrySlipRequest): Promise<EntrySlipResult> {
  void request;
  return Promise.resolve({ saved: false });
}

/** The measure whose slip is open for this athlete, or null. */
export function useOpenSlipMeasure(athleteId: string | null): string | null {
  return useEntrySlipStore((s) => (athleteId && s.open?.athleteId === athleteId ? s.open.measure : null));
}
