import { render, type RenderOptions } from '@testing-library/react';
import type { ReactElement } from 'react';

import { VhThemeProvider } from '../theme/vh/VhThemeProvider';

/** Renders inside the Varsity Heritage scope (MUI theme and .vh-root), as the pages built on it will. */
export function renderVh(ui: ReactElement, options?: RenderOptions) {
  return render(ui, { wrapper: ({ children }) => <VhThemeProvider>{children}</VhThemeProvider>, ...options });
}
