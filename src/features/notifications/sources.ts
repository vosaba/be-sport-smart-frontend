// The sources the notifications store loads from. One list, one place to change it (README decision 10): G5-C4's
// serverSource replaced G1's measureAgainSource here, since the server makes the same "time to measure again" items
// (same ids) and can email them. measureAgainSource stays in the code, unregistered; the panel and the store are G1's.
import { serverSource } from './serverSource';
import type { NotificationSource } from './types';

export const DEFAULT_NOTIFICATION_SOURCES: readonly NotificationSource[] = [serverSource];

/**
 * The last sentence of the panel's footer ("Email and in-app settings are in Family.") and its link to
 * /family#notifications, and the Family Notifications card (README decision 9: no dead settings). On since G5-C4.
 */
export const NOTIFICATION_SETTINGS_READY = true;
