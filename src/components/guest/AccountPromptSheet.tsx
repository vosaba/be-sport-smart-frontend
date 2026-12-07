import Button from '@mui/material/Button';
import { useNavigate } from 'react-router-dom';

import { pronounsFor } from '../../domain/pronouns';
import { closeAccountPrompt, INTENT_NEXT, useAccountPromptStore } from '../../features/guest/accountPrompt';
import { signInPath, signUpPath } from '../../features/guest/guestLinks';
import { filledBoxNames } from '../../features/guest/guestSummary';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { useGuestCardStore } from '../../stores/GuestCardStore';
import { VhIcon } from '../vh/VhIcon';

import { GuestDialog } from './GuestDialog';

/**
 * The "you need an account" prompt (G6-C4; design p12 A): one component, the copy follows the reason. "Add another
 * child", the Combine Day request and a Growth sample open it through `openAccountPrompt(intent)`. It keeps the card:
 * Create free account and Sign in go to the way-in pages with `next` and `intent` (never a name); Not now stays where
 * the guest is. A bottom sheet on phones, a dialog on desktop.
 */
export function AccountPromptSheet({ phone }: { phone: boolean }) {
  const { t } = useStaticTranslation();
  const intent = useAccountPromptStore((s) => s.intent);
  const navigate = useNavigate();
  const name = useGuestCardStore((s) => s.name);
  const gender = useGuestCardStore((s) => s.gender);
  const values = useGuestCardStore((s) => s.values);
  if (!intent) return null;

  const next = INTENT_NEXT[intent];
  const boxes = filledBoxNames({ values }).length;
  const hasCard = name !== null || gender !== null || Object.keys(values).length > 0;
  const go = (path: string) => {
    closeAccountPrompt();
    navigate(path);
  };
  const who = name ?? undefined;
  const text = who
    ? t(`guest.prompt.text.${intent}`, { name: who, possessive: pronounsFor(gender).possessive })
    : t(`guest.prompt.text.${intent}NoName`);

  return (
    <GuestDialog title={t(`guest.prompt.title.${intent}`)} icon="user" phone={phone} closeLabel={t('guest.prompt.close')}
      onClose={closeAccountPrompt} testId="account-prompt"
      actions={(
        <>
          <Button variant="contained" color="primary" onClick={() => go(signUpPath(next, intent))}>{t('guest.prompt.create')}</Button>
          <Button onClick={() => go(signInPath(next, intent))}>{t('guest.prompt.signIn')}</Button>
          <Button variant="text" onClick={closeAccountPrompt}>{t('guest.prompt.notNow')}</Button>
        </>
      )}>
      <p>{text}</p>
      {hasCard && (
        <p className="gd-note"><VhIcon name="saved" /><span>{t('guest.prompt.stays', { count: boxes })}</span></p>
      )}
    </GuestDialog>
  );
}
