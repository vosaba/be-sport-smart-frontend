// Whether a guest-card import is running, and whether the last one failed (the banner offers Retry): one import at a
// time, and no new one after a failure until the parent presses Retry. Module state, so a remount of the root
// component never starts a second import.
export const importRun = { running: false, failed: false };

/** Back to nothing running (tests; sign-out). */
export function resetImportRun(): void {
  importRun.running = false;
  importRun.failed = false;
}
