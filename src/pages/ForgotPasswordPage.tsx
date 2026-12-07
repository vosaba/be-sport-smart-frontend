// /forgot-password (G6-C2): asks for the email, or, when it was opened from the emailed link
// (`#uid=…&token=…`), sets the new password. The fragment is taken out of the address first thing.
import * as React from 'react';
import { useEffect, useState } from 'react';

import { ForgotPasswordForm } from '../components/account/ForgotPasswordForm';
import { ResetPasswordForm } from '../components/account/ResetPasswordForm';
import { forgetResetLink, takeResetLink } from '../features/auth/resetLink';

import { SignPage } from './SignPage';

export function ForgotPasswordPage(): React.JSX.Element {
  // The initial state runs before anything renders: the address is clean before any effect (telemetry) runs.
  const [link, setLink] = useState(takeResetLink);

  // The emailed link opened while this page is already showing (same tab, only the fragment changes).
  useEffect(() => {
    const onHashChange = () => {
      const found = takeResetLink();
      if (found) setLink(found);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  // Leaving the page forgets the link: coming back to /forgot-password shows the request, not a stale token.
  useEffect(() => forgetResetLink, []);

  return (
    <SignPage kind="forgot">
      {link ? (
        <ResetPasswordForm link={link} onNeedNewLink={() => { forgetResetLink(); setLink(null); }} />
      ) : (
        <ForgotPasswordForm />
      )}
    </SignPage>
  );
}
