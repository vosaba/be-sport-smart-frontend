// Device storage keys of the notifications feature (no store imports, so sources can use them without a cycle).

const READ_KEY = 'bss.notifications.read.';

/** The per-parent localStorage key of G1's device-kept read ids. G5-C4's server source hands these over once. */
export const notificationReadStorageKey = (parentUserId: string): string => `${READ_KEY}${parentUserId}`;
