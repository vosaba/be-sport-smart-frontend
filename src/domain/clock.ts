// The app's clock (01-base conventions: time-dependent frontend code takes a clock). Stores and hooks read now()
// from here; tests set a fixed clock with setClock() and restore it with resetClock().
export type Clock = () => Date;

const systemClock: Clock = () => new Date();
let current: Clock = systemClock;

export const now = (): Date => current();

export function setClock(clock: Clock): void {
  current = clock;
}

export function resetClock(): void {
  current = systemClock;
}
