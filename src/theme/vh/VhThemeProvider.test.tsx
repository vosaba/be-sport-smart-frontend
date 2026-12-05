import Button from '@mui/material/Button';
import { Experimental_CssVarsProvider as CssVarsProvider, useTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { createTheme } from '../../styles/theme/CreateTheme';

import { palette } from './tokens';
import { VhThemeProvider } from './VhThemeProvider';

function PrimaryMain() {
  return <span data-testid="primary">{useTheme().palette.primary.main}</span>;
}

describe('VhThemeProvider', () => {
  beforeEach(() => {
    // jsdom has no matchMedia; the outer CssVarsProvider asks it for the colour scheme.
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: false, media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {},
    }));
  });

  it('wins over the app’s outer theme (today’s CssVarsProvider), so gold buttons work inside it', () => {
    render(
      <CssVarsProvider theme={createTheme()}>
        <VhThemeProvider>
          <PrimaryMain />
          <Button variant="contained" color="gold">Stamp it</Button>
        </VhThemeProvider>
      </CssVarsProvider>);
    expect(screen.getByTestId('primary')).toHaveTextContent(palette['navy-800']);
    expect(screen.getByRole('button', { name: 'Stamp it' })).toBeInTheDocument();
  });

  it('adds the .vh-root scope around its children only', () => {
    const { container } = render(<VhThemeProvider className="page">x</VhThemeProvider>);
    expect(container.firstElementChild).toHaveClass('vh-root', 'page');
  });
});
