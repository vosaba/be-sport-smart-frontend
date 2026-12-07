import { useEffect, useState } from 'react';

/**
 * Seconds left of `seconds`, counted from `startedAt` (a Date.now() value; null = not running). Ticks once a second
 * while it runs and stops at 0.
 */
export function useCountdown(startedAt: number | null, seconds: number): number {
  const left = (from: number | null) => (from === null ? 0 : Math.max(0, seconds - Math.floor((Date.now() - from) / 1000)));
  const [remaining, setRemaining] = useState(() => left(startedAt));
  useEffect(() => {
    setRemaining(left(startedAt));
    if (startedAt === null) return undefined;
    const timer = setInterval(() => {
      const value = left(startedAt);
      setRemaining(value);
      if (value === 0) clearInterval(timer);
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `left` only reads startedAt and seconds
  }, [startedAt, seconds]);
  return remaining;
}

/** 42 → "0:42", 75 → "1:15". */
export const clock = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
