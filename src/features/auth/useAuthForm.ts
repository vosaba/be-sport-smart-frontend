import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * Moves focus to an element when it appears (the notice after a failed call, the first field with an error): the
 * pending button was disabled, which drops focus, so a keyboard parent would otherwise start again from the top.
 */
export function useFocusOnAppear<T extends HTMLElement>(active: boolean) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (active) ref.current?.focus();
  }, [active]);
  return ref;
}

/** A one-shot "this call is running" flag that also blocks a double submit before React re-renders. */
export function usePending() {
  const [pending, setPending] = useState(false);
  const running = useRef(false);
  const run = useCallback(async (work: () => Promise<void>) => {
    if (running.current) return;
    running.current = true;
    setPending(true);
    try {
      await work();
    } finally {
      running.current = false;
      setPending(false);
    }
  }, []);
  return { pending, run };
}
