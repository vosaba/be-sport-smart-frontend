import { THEME_ID, ThemeProvider } from '@mui/material/styles';
import type { ReactNode } from 'react';

import { vhTheme } from './vhTheme';

import './fonts';
import './tokens.css';

// Scoped under MUI's theme id, so it wins over the app's outer CssVarsProvider (which is scoped the same way).
const scopedTheme = { [THEME_ID]: vhTheme };

export interface VhThemeProviderProps {
  children: ReactNode;
  /** Extra class names for the scope element. */
  className?: string;
}

/**
 * The Varsity Heritage scope: the MUI theme, the brand fonts and the .vh-root base styles. Wrap a page (or, from
 * G1 on, the whole app) in it. Today's pages are left outside it, so their look does not change.
 */
export function VhThemeProvider({ children, className }: VhThemeProviderProps) {
  return (
    <ThemeProvider theme={scopedTheme}>
      <div className={className ? `vh-root ${className}` : 'vh-root'}>{children}</div>
    </ThemeProvider>
  );
}
