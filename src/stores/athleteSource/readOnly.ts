import { saveError } from '../../api/errors';
import type { SaveOutcome } from '../../domain/athlete';

/** The save of a read-only source (the shared link, G6-C6): always rejects with kind 'readOnly'. */
export const readOnlySave = (): Promise<SaveOutcome> => Promise.reject(saveError('readOnly'));
