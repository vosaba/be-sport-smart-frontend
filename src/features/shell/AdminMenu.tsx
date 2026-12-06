import Button from '@mui/material/Button';
import Menu from '@mui/material/Menu';
import MenuItem from '@mui/material/MenuItem';
import { useId, useRef, useState } from 'react';
import { Link as RouterLink } from 'react-router-dom';

import { VhIcon } from '../../components/vh';
import { useStaticTranslation } from '../../hooks/UseTranslation';
import { routes } from '../../routes';

import { COMBINE_DAY_ADMIN_READY } from './useShell';

/** The admin links of a parent who is also Admin (01-base B3b.6): "Sport score data", "Combine Day admin" (G5-C9). */
export function AdminMenu({ compact = false }: { compact?: boolean }) {
  const { t } = useStaticTranslation();
  const [open, setOpen] = useState(false);
  const anchor = useRef<HTMLButtonElement>(null);
  const menuId = useId();
  const label = t('shell.admin.menu');
  const close = () => setOpen(false);
  const toggle = {
    ref: anchor,
    'aria-haspopup': 'menu' as const,
    'aria-expanded': open,
    'aria-controls': open ? menuId : undefined,
    onClick: () => setOpen((o) => !o),
  };
  return (
    <>
      {compact ? (
        <button type="button" className="shell-iconlink" aria-label={label} {...toggle}><VhIcon name="shield" size={22} /></button>
      ) : (
        <Button variant="text" sx={{ textDecoration: 'none', '&:hover': { textDecoration: 'none' } }} startIcon={<VhIcon name="shield" size={18} />} endIcon={<VhIcon name="chevron-down" size={16} />} {...toggle}>
          {label}
        </Button>
      )}
      <Menu id={menuId} anchorEl={anchor.current} open={open} onClose={close} className="shell-menu shell-menu--admin"
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }} transformOrigin={{ vertical: 'top', horizontal: 'right' }}
        MenuListProps={{ 'aria-label': label }}>
        <MenuItem component={RouterLink} to={routes.sportScoreData} onClick={close} className="shell-mi">
          <span className="shell-mi__i"><VhIcon name="assessment" /></span><b>{t('shell.admin.sportScoreData')}</b>
        </MenuItem>
        {COMBINE_DAY_ADMIN_READY && (
          <MenuItem component={RouterLink} to={routes.adminCombineDay} onClick={close} className="shell-mi">
            <span className="shell-mi__i"><VhIcon name="ticket" /></span><b>{t('shell.admin.combineDayAdmin')}</b>
          </MenuItem>
        )}
      </Menu>
    </>
  );
}
