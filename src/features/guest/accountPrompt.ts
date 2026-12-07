// "You need an account" moments, one call for every page (G6-C4 owns the sheet itself). G6-C3 ships the seam: any
// page calls openAccountPrompt(intent); until C4 draws the prompt, the host takes the guest straight to "Create a free
// account" with `next` and `intent`, so the link works today and C4 only replaces what the host draws.
import { create } from 'zustand';

import type { AccountIntent } from './guestLinks';

export type { AccountIntent } from './guestLinks';

/** Where each intent comes back to after sign-up (G6-C4: add-athlete → /family, combine-day → /combine-day, growth → /growth). */
export const INTENT_NEXT: Record<AccountIntent, string> = { 'add-athlete': '/family', 'combine-day': '/combine-day', growth: '/growth' };

export const useAccountPromptStore = create<{ intent: AccountIntent | null }>()(() => ({ intent: null }));

/** Asks a guest to create an account for this reason ("Add another child", the Combine Day request, a Growth sample). */
export function openAccountPrompt(intent: AccountIntent): void {
  useAccountPromptStore.setState({ intent });
}

export function closeAccountPrompt(): void {
  useAccountPromptStore.setState({ intent: null });
}
