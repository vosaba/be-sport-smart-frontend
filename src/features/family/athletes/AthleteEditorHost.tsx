import { THEME_ID, ThemeProvider } from '@mui/material/styles';
import useMediaQuery from '@mui/material/useMediaQuery';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';

import { ToastCard } from '../../../components/vh';
import type { Athlete } from '../../../domain/athlete';
import { useStaticTranslation } from '../../../hooks/UseTranslation';
import { routes } from '../../../routes';
import { useAthleteStore } from '../../../stores/AthleteStore';
import { vhTheme } from '../../../theme/vh/vhTheme';
import { VhThemeProvider } from '../../../theme/vh/VhThemeProvider';
import { PHONE_QUERY } from '../../shell/useShell';

import { AthleteDialog } from './AthleteDialog';
import {
  closeEditor, dismissEditorToast, type EditorRequest, finishAdd, showEditorToast, useAthleteEditorStore,
} from './athleteEditorStore';

import './athletes.css';

const scopedTheme = { [THEME_ID]: vhTheme };

/** How long "Noah’s card was deleted." stays. */
export const EDITOR_TOAST_MS = 4000;

/**
 * Draws the open athlete editor (openAdd / openEdit, athleteEditorStore.ts), wherever it was opened from, and the
 * editor's toast. Mounted once in AppShell. An add served inline (C4's first-athlete page) draws nothing here.
 */
export function AthleteEditorHost() {
  const request = useAthleteEditorStore((s) => s.request);
  const toast = useAthleteEditorStore((s) => s.toast);
  const signedIn = useAthleteStore((s) => s.sessionKey !== null);

  // Signing out closes an open editor (its promise resolves null).
  const wasSignedIn = useRef(signedIn);
  useEffect(() => {
    if (wasSignedIn.current && !signedIn) closeEditor(null);
    wasSignedIn.current = signedIn;
  }, [signedIn]);

  return (
    <ThemeProvider theme={scopedTheme}>
      {request && !(request.kind === 'add' && request.served === 'inline') && <OpenEditor key={request.id} request={request} />}
      {toast && <EditorToast id={toast.id} title={toast.title} />}
    </ThemeProvider>
  );
}

function OpenEditor({ request }: { request: EditorRequest }) {
  const navigate = useNavigate();
  const { t } = useStaticTranslation();
  const athlete = useAthleteStore((s) => (request.kind === 'edit' ? s.athletes.find((a) => a.id === request.athleteId) ?? null : null));
  const missing = request.kind === 'edit' && !athlete;

  // The athlete went away while the editor was open (deleted elsewhere, signed out): nothing to edit.
  useEffect(() => {
    if (missing) closeEditor(null, request.id);
  }, [missing, request.id]);

  if (request.kind === 'add') {
    return (
      <AthleteDialog mode="add" initialValues={request.initialValues} onCancel={() => closeEditor(null, request.id)}
        onSaved={(saved) => finishAdd(request.id, saved, navigate, routes.scorecard)} />
    );
  }
  if (!athlete) return null;

  const onDeleted = (deleted: Athlete) => {
    closeEditor(null, request.id);
    const store = useAthleteStore.getState();
    const first = store.athletes[0];
    // The selection moves without "Now showing" (source 'tab'): the deletion toast is the only message.
    if (first) store.selectAthlete(first.id, 'tab');
    else navigate(routes.family);
    showEditorToast(t('family.athletes.delete.toast', { name: deleted.name }));
  };

  return (
    <AthleteDialog mode="edit" athlete={athlete} onCancel={() => closeEditor(null, request.id)}
      onSaved={(saved) => closeEditor(saved, request.id)} onDeleted={onDeleted} />
  );
}

function EditorToast({ id, title }: { id: number; title: string }) {
  const { t } = useStaticTranslation();
  const phone = useMediaQuery(PHONE_QUERY, { noSsr: true });
  useEffect(() => {
    const timer = setTimeout(() => dismissEditorToast(id), EDITOR_TOAST_MS);
    return () => clearTimeout(timer);
  }, [id]);
  return (
    <VhThemeProvider className={phone ? 'af-toast af-toast--phone' : 'af-toast'}>
      <ToastCard kind="ok" title={title} onClose={() => dismissEditorToast(id)} closeLabel={t('family.athletes.close')} />
    </VhThemeProvider>
  );
}
