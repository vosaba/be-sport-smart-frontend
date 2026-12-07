import { useState } from 'react';

import { combineDayStaffApi } from '../../../api/combineDayStaff';
import type { StaffRequest } from '../../../domain/combineDayStaff';
import { apiErrorMessage, apiErrorParts } from '../../../helpers/apiErrors';
import { useStaticTranslation } from '../../../hooks/UseTranslation';

import { StaffDialog, StaffField } from './StaffDialog';
import { useStaffSubmit } from './useStaffSubmit';

export const NOTE_MAX = 500;

export interface ContactedDialogProps {
  request: StaffRequest;
  onClose: () => void;
  onDone: (message: string) => void;
  onStale: () => void;
}

/** Mark contacted, with a staff-only note (p10 A). The parent hears nothing. */
export function ContactedDialog({ request, onClose, onDone, onStale }: ContactedDialogProps) {
  const { t } = useStaticTranslation();
  const k = (key: string, options?: Record<string, unknown>) => t(`combineDayStaff.contacted.${key}`, options);
  const [note, setNote] = useState(request.staffNote ?? '');
  const [banner, setBanner] = useState<string | null>(null);
  const { busy, run } = useStaffSubmit();
  const tooLong = note.trim().length > NOTE_MAX;

  const submit = async () => {
    setBanner(null);
    if (tooLong) return;
    // "" clears a note; null keeps it, so an untouched empty box doesn't send one.
    const text = note.trim();
    const result = await run(() => combineDayStaffApi.markContacted(request.id, text === '' && !request.staffNote ? null : text));
    if (result.ok) {
      onDone(k('done'));
      return;
    }
    setBanner(apiErrorMessage(result.error, (key, o) => t(key, o)));
    if (apiErrorParts(result.error).kind === 'notFound') onStale();
  };

  return (
    <StaffDialog title={k('title')} onClose={onClose} onSubmit={() => void submit()} busy={busy} submitLabel={k('submit')} error={banner}
      submitDisabled={tooLong}>
      <p className="cda-who">{request.parentEmail ?? k('noEmail')} · {request.phone}</p>
      <StaffField label={k('note')} optional hint={k('hint', { max: NOTE_MAX })}
        error={tooLong ? t('apiErrors.staffNoteInvalidMax', { max: NOTE_MAX }) : null}>
        {({ inputId, describedBy, invalid }) => (
          <textarea id={inputId} className={`af-input cda-ta${invalid ? ' af-input--err' : ''}`} value={note} aria-describedby={describedBy}
            aria-invalid={invalid || undefined} onChange={(e) => setNote(e.target.value)} />
        )}
      </StaffField>
    </StaffDialog>
  );
}
