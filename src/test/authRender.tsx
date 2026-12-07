/* eslint-disable react-refresh/only-export-components -- test helpers, never hot-reloaded */
// Renders a way-in page at an address, with a probe that shows where the app ended up.
import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';

import i18nForTests from './i18nForTests';

function Probe() {
  const location = useLocation();
  return <div data-testid="location" data-path={location.pathname} data-search={location.search} hidden />;
}

export function renderAuthAt(page: ReactElement, path: string, pagePath = path.split('?')[0]) {
  return render(
    <I18nextProvider i18n={i18nForTests}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path={pagePath} element={page} />
          <Route path="*" element={<div data-testid="elsewhere" />} />
        </Routes>
        <Probe />
      </MemoryRouter>
    </I18nextProvider>,
  );
}

export const whereAmI = () => {
  const el = document.querySelector('[data-testid="location"]') as HTMLElement;
  return { path: el.dataset.path, search: el.dataset.search };
};
