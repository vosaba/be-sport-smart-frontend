// The two places later chunks plug into the way-in pages, so they never edit this chunk's pages:
//
//  1. The guest card summary (G6-C3 registers it): the brand panel says "Your card is saved for Ava" and the sign-up
//     form lists the filled boxes. No card, or no name yet → null, and the pages show their plain brand line.
//  2. The "after sign-up" hook (G6-C4 registers it): runs once the account exists and the parent is signed in. G6-C4's
//     handler imports the guest card (G4's `openAdd(initialValues, { navigate: false })`, then the card's values
//     through the signed-in source) and returns true after it has navigated; without a handler (or when it returns
//     false) the page goes to `/`, where B3b's landing redirect sends the parent to Family's "Name your first athlete".
//     `registerAfterSignIn` is the same for an existing account.
import { useSyncExternalStore } from 'react';
import type { NavigateFunction } from 'react-router-dom';

import type { AccountIntent } from '../guest/guestLinks';

/** What the way-in pages say about the guest's card. Strings are final text (labels already translated). */
export interface GuestCardSummary {
  /** The athlete's name as the guest typed it. */
  name: string;
  /** From the card's gender, for "becomes her card" (pronounsFor() reads it). */
  gender?: string | null;
  /** The filled boxes' labels in scorecard order: "Height", "Weight"... */
  filledBoxes: readonly string[];
}

export interface GuestCardSummarySource {
  subscribe: (onChange: () => void) => () => void;
  /** Must return the same object until the card changes (React compares snapshots). */
  getSnapshot: () => GuestCardSummary | null;
}

let summarySource: GuestCardSummarySource | null = null;
let stopSummarySource: (() => void) | null = null;
const summaryListeners = new Set<() => void>();
const notifySummary = () => summaryListeners.forEach((listener) => listener());

/** G6-C3 calls this once with its store. Returns a function that removes it (tests). */
export function registerGuestCardSummary(source: GuestCardSummarySource | null): () => void {
  stopSummarySource?.();
  summarySource = source;
  stopSummarySource = source ? source.subscribe(notifySummary) : null;
  notifySummary();
  return () => {
    if (summarySource === source) registerGuestCardSummary(null);
  };
}

const subscribeSummary = (onChange: () => void) => {
  summaryListeners.add(onChange);
  return () => {
    summaryListeners.delete(onChange);
  };
};

/** The guest's card, or null. Re-renders when the card (or the registered source) changes. */
export function useGuestCardSummary(): GuestCardSummary | null {
  return useSyncExternalStore(subscribeSummary, () => summarySource?.getSnapshot() ?? null, () => null);
}

export interface AfterAuthContext {
  /** The valid `next` of the sign-in address, or null. */
  next: string | null;
  /** Why the guest came (the `intent` of the address: G6-C4's account prompt sets it), or null. */
  intent?: AccountIntent | null;
  navigate: NavigateFunction;
}

/** Return true when the handler has taken the parent somewhere itself; false or nothing → the page goes to `/`. */
export type AfterAuthHandler = (context: AfterAuthContext) => Promise<boolean | void> | boolean | void;

let afterSignUp: AfterAuthHandler | null = null;
let afterSignIn: AfterAuthHandler | null = null;

export function registerAfterSignUp(handler: AfterAuthHandler | null): () => void {
  afterSignUp = handler;
  return () => {
    if (afterSignUp === handler) afterSignUp = null;
  };
}

export function registerAfterSignIn(handler: AfterAuthHandler | null): () => void {
  afterSignIn = handler;
  return () => {
    if (afterSignIn === handler) afterSignIn = null;
  };
}

/** True when a handler took over the navigation. A failing handler never blocks the parent: it counts as not handled. */
export async function runAfterSignUp(context: AfterAuthContext): Promise<boolean> {
  return run(afterSignUp, context);
}

export async function runAfterSignIn(context: AfterAuthContext): Promise<boolean> {
  return run(afterSignIn, context);
}

async function run(handler: AfterAuthHandler | null, context: AfterAuthContext): Promise<boolean> {
  if (!handler) return false;
  try {
    return (await handler(context)) === true;
  } catch {
    return false;
  }
}
