import Button from '@mui/material/Button';
import MenuItem from '@mui/material/MenuItem';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import css from './tokens.css?raw';
import { VhThemeProvider } from './VhThemeProvider';

// B3a's ".vh-root a" rule colours text links. MUI controls rendered as links (<Button component={Link}>, e.g. the
// 404's gold button, the facility slip's "Request Combine Day") must keep their own text colour.

const linkRule = () => /^(\.vh-root a[^{]*)\{([^}]*)\}/m.exec(css);

describe('the link colour rule in tokens.css', () => {
  it('leaves MUI ButtonBase controls out, without raising its specificity', () => {
    const rule = linkRule();
    expect(rule?.[2]).toContain('color: var(--link)');
    expect(rule?.[1].trim()).toBe('.vh-root a:where(:not(.MuiButtonBase-root))');
  });

  it('colours a text link, not a MUI button or menu item rendered as a link', () => {
    render(
      <VhThemeProvider>
        <a href="/terms">Terms</a>
        <Button component="a" href="/" variant="contained" color="gold">Back to the scorecard</Button>
        <MenuItem component="a" href="/sport-score-data">Sport score data</MenuItem>
      </VhThemeProvider>,
    );
    expect(getComputedStyle(screen.getByText('Terms')).color).toBe('var(--link)');
    const button = getComputedStyle(screen.getByRole('link', { name: 'Back to the scorecard' })).color;
    expect(button).not.toBe('var(--link)');
    expect(button.toLowerCase()).toMatch(/^(#14213d|rgb\(20, 33, 61\))$/); // navy-900, gold's contrast text
    expect(getComputedStyle(screen.getByRole('menuitem', { name: 'Sport score data' })).color).not.toBe('var(--link)');
  });
});
