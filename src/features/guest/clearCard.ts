// "Clear card" with Undo (G6-C3): the card is emptied at once and a toast keeps the old one for a few seconds.
import { create } from 'zustand';

import { type GuestCard, useGuestCardStore } from '../../stores/GuestCardStore';

/** How long Undo stays on screen. */
export const UNDO_MS = 8000;

type State = { cleared: GuestCard | null; at: number };

export const useClearedCardStore = create<State>()(() => ({ cleared: null, at: 0 }));

/** Empties the card and offers Undo. The welcome sheet stays answered (the card is "Your card" again). */
export function clearGuestCard(): void {
  const before = useGuestCardStore.getState().clear();
  useClearedCardStore.setState({ cleared: before, at: Date.now() });
}

/** Puts the cleared card back. */
export function undoClearGuestCard(): void {
  const { cleared } = useClearedCardStore.getState();
  if (cleared) useGuestCardStore.getState().restore(cleared);
  useClearedCardStore.setState({ cleared: null });
}

export function dismissClearedCard(): void {
  useClearedCardStore.setState({ cleared: null });
}
