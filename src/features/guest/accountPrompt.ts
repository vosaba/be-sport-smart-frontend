// "You need an account" moments, one call for every page (G6-C4 draws the sheet: components/guest/AccountPromptSheet).
// Any page calls openAccountPrompt(intent); the sheet explains why, keeps the card, and offers Create free account,
// Sign in and Not now with `next` and `intent` (never a name).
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
