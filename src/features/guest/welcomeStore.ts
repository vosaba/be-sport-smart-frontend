// Whether the welcome sheet ("Who are you measuring?") is open, outside the first-visit rule: "Edit" on Event S, the
// Growth page's "Tell us who" button and G6-C4's landing open it with openWelcomeSheet().
import { create } from 'zustand';

export const useWelcomeStore = create<{ open: boolean }>()(() => ({ open: false }));

/** Opens the sheet over whatever page is showing: the card's answers can be edited from there. */
export function openWelcomeSheet(): void {
  useWelcomeStore.setState({ open: true });
}

export function closeWelcomeSheet(): void {
  useWelcomeStore.setState({ open: false });
}
