// The sports picked for Compare (G2-C5): slugs of sports (never positions), at most three. Kept in memory for the
// session, across athlete switches: sports carry no child data. The compare view itself lives in the address
// (`/standings?compare=a,b,c`); this store holds the picks while the parent ticks them, and `picking` is the phone's
// compare mode (ticks appear only then; entered from a sport's "Compare with…", left with "Clear").
import { create } from 'zustand';

import { MAX_PICKS } from '../domain/compare';

interface CompareState {
  picked: string[];
  /** Phones: the list shows tick boxes and the bar. */
  picking: boolean;
  /** Ticks or unticks; a fourth is refused. */
  toggle: (slug: string) => void;
  /** Picks one (nothing when it is picked already or three are). Returns whether it is picked afterwards. */
  add: (slug: string) => boolean;
  remove: (slug: string) => void;
  /** Takes the picks the address stands for (at most three, no repeats). */
  set: (slugs: readonly string[]) => void;
  setPicking: (on: boolean) => void;
  /** Drops every pick and leaves compare mode. */
  clear: () => void;
}

export const useCompareStore = create<CompareState>()((set, get) => ({
  picked: [],
  picking: false,
  toggle: (slug) => {
    const { picked } = get();
    if (picked.includes(slug)) set({ picked: picked.filter((s) => s !== slug) });
    else if (picked.length < MAX_PICKS) set({ picked: [...picked, slug] });
  },
  add: (slug) => {
    const { picked } = get();
    if (picked.includes(slug)) return true;
    if (picked.length >= MAX_PICKS) return false;
    set({ picked: [...picked, slug] });
    return true;
  },
  remove: (slug) => set({ picked: get().picked.filter((s) => s !== slug) }),
  set: (slugs) => {
    const next = [...new Set(slugs)].slice(0, MAX_PICKS);
    const { picked } = get();
    if (next.length === picked.length && next.every((s, i) => s === picked[i])) return;
    set({ picked: next });
  },
  setPicking: (picking) => set({ picking }),
  clear: () => set({ picked: [], picking: false }),
}));

/** Tests: back to nothing picked. */
export const resetCompareStore = (): void => useCompareStore.setState({ picked: [], picking: false });
