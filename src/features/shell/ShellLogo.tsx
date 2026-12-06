import { Link as RouterLink } from 'react-router-dom';

import { useStaticTranslation } from '../../hooks/UseTranslation';

export interface ShellLogoProps {
  to: string;
  title: string;
  /** The crest (phone top bar) instead of the full logo. */
  mark?: boolean;
}

/** The logo: to the current athlete's scorecard (README decision 1), Family with no athlete yet. */
export function ShellLogo({ to, title, mark = false }: ShellLogoProps) {
  const { t } = useStaticTranslation();
  return (
    <RouterLink className="shell-logo" to={to} title={title}>
      <img src={mark ? '/assets/vh/logo-mark.svg' : '/assets/vh/logo-primary.svg'} alt={t('shell.brand')} />
    </RouterLink>
  );
}
