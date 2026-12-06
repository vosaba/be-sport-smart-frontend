// Add, edit and delete an athlete from any page (G4-C3; 01-base cross-group contract `openAdd`). One editor at a
// time. AthleteEditorHost (mounted once in AppShell) draws what is open here: the dialog on desktop, a full-screen
// sheet on phones. Who serves an add:
// - the parent has athletes, or no inline page is mounted: the dialog;
// - no athlete yet and C4's FirstAthletePage is mounted on /family (it calls registerInlineAdd()): the page itself.
//   The request is then `served: 'inline'`; the page reads `initialValues` from the request, and its save calls
//   finishAdd(), which resolves the same promise. Leaving the page unsaved (its unregister) resolves null.
import { create } from 'zustand';

import type { Athlete } from '../../../domain/athlete';
import { useAthleteStore } from '../../../stores/AthleteStore';

import type { AthleteInitialValues } from './athleteFormSchema';

export interface OpenAddOptions {
  /**
   * true (default): after the save the new athlete is selected (`selectAthlete(id, 'link')`, "Now showing {Name}")
   * and the parent lands on its /scorecard. false: nothing is selected, nothing navigates, no toast; the caller
   * decides (G6's guest-card import).
   */
  navigate?: boolean;
}

export type EditorRequest =
  | { id: number; kind: 'add'; initialValues: AthleteInitialValues; navigate: boolean; served: 'dialog' | 'inline' }
  | { id: number; kind: 'edit'; athleteId: string };

/** A short message after an editor action ("Noah’s card was deleted."). */
export interface EditorToast {
  id: number;
  title: string;
}

type EditorState = {
  request: EditorRequest | null;
  /** Inline add pages mounted now (C4's FirstAthletePage). */
  inlineAdd: number;
  toast: EditorToast | null;
};

export const useAthleteEditorStore = create<EditorState>()(() => ({ request: null, inlineAdd: 0, toast: null }));

const resolvers = new Map<number, (athlete: Athlete | null) => void>();
let nextId = 1;

function settle(id: number, athlete: Athlete | null): void {
  const resolve = resolvers.get(id);
  resolvers.delete(id);
  resolve?.(athlete);
}

function open(request: EditorRequest): Promise<Athlete | null> {
  const previous = useAthleteEditorStore.getState().request;
  const promise = new Promise<Athlete | null>((resolve) => resolvers.set(request.id, resolve));
  useAthleteEditorStore.setState({ request });
  // A newer call replaces the open one: its promise resolves null.
  if (previous) settle(previous.id, null);
  return promise;
}

/**
 * Opens "Add athlete" (01-base cross-group contract). Resolves with the created athlete, or null when the parent
 * cancels (Cancel, ✕, Escape), a newer openAdd/openEdit replaces it, or an inline page is left unsaved.
 */
export function openAdd(initialValues: AthleteInitialValues = {}, { navigate = true }: OpenAddOptions = {}): Promise<Athlete | null> {
  const { status, athletes } = useAthleteStore.getState();
  const inline = useAthleteEditorStore.getState().inlineAdd > 0 && status === 'ready' && athletes.length === 0;
  return open({ id: nextId++, kind: 'add', initialValues, navigate, served: inline ? 'inline' : 'dialog' });
}

/** Opens "Edit {Name}". Resolves with the saved athlete, or null when cancelled or deleted. An unknown id resolves null. */
export function openEdit(athleteId: string): Promise<Athlete | null> {
  if (!useAthleteStore.getState().athletes.some((a) => a.id === athleteId)) return Promise.resolve(null);
  return open({ id: nextId++, kind: 'edit', athleteId });
}

/** Closes the open editor (with `id`, only that one) and resolves its promise. */
export function closeEditor(athlete: Athlete | null = null, id?: number): void {
  const request = useAthleteEditorStore.getState().request;
  if (!request || (id !== undefined && id !== request.id)) return;
  useAthleteEditorStore.setState({ request: null });
  settle(request.id, athlete);
}

/** The parts of the router finishAdd needs (the host passes react-router's navigate). */
export type Navigate = (to: string) => void;

/**
 * After a CreateAthlete saved: applies the request's `navigate` rule, closes the editor and resolves its promise
 * with the athlete. Used by the dialog (through the host) and by C4's inline page.
 */
export function finishAdd(id: number, athlete: Athlete, go: Navigate, scorecardPath: string): void {
  const request = useAthleteEditorStore.getState().request;
  if (!request || request.id !== id || request.kind !== 'add') return;
  closeEditor(athlete, id);
  if (request.navigate) {
    useAthleteStore.getState().selectAthlete(athlete.id, 'link');
    go(scorecardPath);
  }
}

/** C4's FirstAthletePage: "an inline add page is mounted". Returns the unregister (resolves an inline request null). */
export function registerInlineAdd(): () => void {
  useAthleteEditorStore.setState((s) => ({ inlineAdd: s.inlineAdd + 1 }));
  let done = false;
  return () => {
    if (done) return;
    done = true;
    useAthleteEditorStore.setState((s) => ({ inlineAdd: Math.max(0, s.inlineAdd - 1) }));
    const request = useAthleteEditorStore.getState().request;
    if (request?.kind === 'add' && request.served === 'inline') closeEditor(null, request.id);
  };
}

let toastId = 1;

export function showEditorToast(title: string): void {
  useAthleteEditorStore.setState({ toast: { id: toastId++, title } });
}

export function dismissEditorToast(id?: number): void {
  const toast = useAthleteEditorStore.getState().toast;
  if (toast && (id === undefined || toast.id === id)) useAthleteEditorStore.setState({ toast: null });
}

/** Back to nothing open (tests; sign out). An open promise resolves null. */
export function resetAthleteEditor(): void {
  const request = useAthleteEditorStore.getState().request;
  useAthleteEditorStore.setState({ request: null, toast: null, inlineAdd: 0 });
  if (request) settle(request.id, null);
}
