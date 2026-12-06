// The sources the notifications store loads from. One list, one place to change it:
// G5-C4 replaces measureAgainSource with its serverSource here (README decision 10); the panel and the store stay.
import { measureAgainSource } from './measureAgainSource';
import type { NotificationSource } from './types';

export const DEFAULT_NOTIFICATION_SOURCES: readonly NotificationSource[] = [measureAgainSource];

/**
 * The last sentence of the panel's footer ("Email and in-app settings are in Family.") and its link to
 * /family#notifications appear only once G5-C4 shows the settings card (README decision 9: no dead settings).
 */
export const NOTIFICATION_SETTINGS_READY = false;
