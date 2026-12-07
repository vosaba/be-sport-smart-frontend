import { useCallback, useEffect, useRef, useState } from 'react';

export type SubmitResult<T> = { ok: true; value: T } | { ok: false; error: unknown };

/** One dialog's send: `busy` while the call runs, the last failure as `error` (cleared by the next try). */
export function useStaffSubmit() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const run = useCallback(async <T,>(send: () => Promise<T>): Promise<SubmitResult<T>> => {
    setBusy(true);
    setError(null);
    try {
      const value = await send();
      return { ok: true, value };
    } catch (e) {
      if (alive.current) setError(e);
      return { ok: false, error: e };
    } finally {
      if (alive.current) setBusy(false);
    }
  }, []);

  return { busy, error, run, clearError: useCallback(() => setError(null), []) };
}
