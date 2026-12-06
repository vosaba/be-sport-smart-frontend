// TEMP until G4-C7: the avatar menu at the right end of a parent's bar is Sign out's only home until the Family
// page's account section replaces it. The admin link lives in the shell's Admin menu now (G1-C3).
import Button from '@mui/material/Button';
import React from 'react';
import { useNavigate } from 'react-router-dom';

import { usePopover } from '../../hooks/UsePopover';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';
import { useUserStore } from '../../stores/UserStore';
import { UserPopover } from '../common/UserPopover';

import { CuteAvatar } from './CuteAvatar';

const UserActionButton = (): React.JSX.Element => {
  const { t } = useStaticTranslation();
  const navigate = useNavigate();
  const userPopover = usePopover<HTMLButtonElement>();
  const { isSignedIn } = useUserStore();

  const handleLogin = () => {
    navigate(routes.signIn)
  };

  return (
    <>
      {isSignedIn ? (
        // A real button (44 x 44), so the menu opens from the keyboard too.
        <button type="button" className="shell-account" aria-label={t('shell.account')} aria-haspopup="true"
          aria-expanded={userPopover.open} onClick={userPopover.handleOpen} ref={userPopover.anchorRef}>
          <CuteAvatar size={2.5}/>
        </button>
      ) : (
        <Button variant="contained" size="small" color="primary" onClick={handleLogin}>
          {t('auth.actions.signIn')}
        </Button>
      )}
      <UserPopover anchorEl={userPopover.anchorRef.current} onClose={userPopover.handleClose} open={userPopover.open} >
        <CuteAvatar size={5}/>
      </UserPopover>
    </>
  );
};

export default UserActionButton;
