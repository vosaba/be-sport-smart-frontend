// What the guest-card import shows while it runs (G6-C4): the "Save Mia's card?" dialog, the "Couldn't save" banner
// with Retry and the "Mia's card is saved" toast. GuestCardImport (components/guest) draws them; guestImport.ts asks.
import { create } from 'zustand';

export type ExistingChoice = 'save' | 'discard' | 'later';
export type LimitChoice = 'keep' | 'discard';

/** What the dialog says about the card. Strings are not stored here: the dialog words them from these facts. */
export interface CardFacts {
  name: string | null;
  gender: string | null;
  /** Labels of the filled boxes, in scorecard order. */
  boxes: string[];
}

export type ImportDialog =
  | ({ kind: 'existing'; answer: (choice: ExistingChoice) => void } & CardFacts)
  | ({ kind: 'limit'; count: number; answer: (choice: LimitChoice) => void } & CardFacts);

export interface ImportBanner extends Pick<CardFacts, 'name'> {
  /** A retry is running. */
  retrying: boolean;
}

export interface ImportToast extends CardFacts {
  id: number;
}

type State = { dialog: ImportDialog | null; banner: ImportBanner | null; toast: ImportToast | null };

export const useImportUi = create<State>()(() => ({ dialog: null, banner: null, toast: null }));

export const resetImportUi = (): void => useImportUi.setState({ dialog: null, banner: null, toast: null });

/** Asks about a card when the account already has athletes. Resolves with the parent's choice. */
export function askExisting(facts: CardFacts): Promise<ExistingChoice> {
  return new Promise((resolve) => {
    useImportUi.setState({
      dialog: { kind: 'existing', ...facts, answer: (choice) => { useImportUi.setState({ dialog: null }); resolve(choice); } },
    });
  });
}

/** Says the account is full (10 athletes). */
export function askLimit(facts: CardFacts, count: number): Promise<LimitChoice> {
  return new Promise((resolve) => {
    useImportUi.setState({
      dialog: { kind: 'limit', count, ...facts, answer: (choice) => { useImportUi.setState({ dialog: null }); resolve(choice); } },
    });
  });
}

let toastId = 1;

export function showSavedToast(facts: CardFacts): void {
  useImportUi.setState({ toast: { id: toastId++, ...facts } });
}

export const dismissSavedToast = (): void => useImportUi.setState({ toast: null });

export const showFailedBanner = (name: string | null): void => useImportUi.setState({ banner: { name, retrying: false } });
export const setRetrying = (retrying: boolean): void =>
  useImportUi.setState((s) => (s.banner ? { banner: { ...s.banner, retrying } } : s));
export const hideFailedBanner = (): void => useImportUi.setState({ banner: null });
