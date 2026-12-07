// "Keep Mia's card" (G6-C4): the card on the guest Scorecard that asks for a free account after the third stamped box.
// A guest who dismisses it isn't asked again on this device.
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

/** Stamped boxes before the card appears (page map, journey 1). */
export const KEEP_AFTER_BOXES = 3;

export const KEEP_CARD_KEY = 'bss.guestKeep.v1';

export const useKeepCardStore = create<{ dismissed: boolean; dismiss: () => void; reset: () => void }>()(
  persist(
    (set) => ({ dismissed: false, dismiss: () => set({ dismissed: true }), reset: () => set({ dismissed: false }) }),
    { name: KEEP_CARD_KEY, version: 1, storage: createJSONStorage(() => localStorage), partialize: (s) => ({ dismissed: s.dismissed }) },
  ),
);
