// The Varsity Heritage MUI theme (MUI stays the component base; this restyles it). Values come from tokens.ts;
// the shapes follow the brand book's UI kit (redesign/03-varsity-heritage, _src/mui-theme.txt and style.css).
// Used inside VhThemeProvider only, so today's pages keep their current theme until the group chunks move them.
import { alpha, createTheme, type Theme } from '@mui/material/styles';

import { fonts, palette, roles } from './tokens';

declare module '@mui/material/styles' {
  interface Palette {
    gold: Palette['primary'];
  }
  interface PaletteOptions {
    gold?: PaletteOptions['primary'];
  }
}

declare module '@mui/material/Button' {
  interface ButtonPropsColorOverrides {
    gold: true;
  }
}

const focusRing = { outline: `3px solid ${roles.focus}`, outlineOffset: 2 };
const label = {
  fontFamily: fonts.label,
  fontWeight: 700,
  letterSpacing: '0.07em',
  textTransform: 'uppercase' as const,
};

export function createVhTheme(): Theme {
  return createTheme({
    breakpoints: { values: { xs: 0, sm: 600, md: 900, lg: 1200, xl: 1440 } },
    shape: { borderRadius: 8 },
    palette: {
      mode: 'light',
      primary: { light: palette['navy-700'], main: palette['navy-800'], dark: palette['navy-900'], contrastText: palette['cream-50'] },
      secondary: { light: '#D0564D', main: palette['red-600'], dark: palette['red-700'], contrastText: '#FFFFFF' },
      gold: { light: '#F7CE6B', main: palette['gold-400'], dark: palette['gold-600'], contrastText: palette['navy-900'] },
      success: { main: palette['green-600'], light: palette['green-100'], dark: '#1F5237', contrastText: '#FFFFFF' },
      warning: { main: palette['gold-600'], light: palette['gold-100'], dark: palette['gold-700'], contrastText: palette['navy-900'] },
      error: { main: palette['red-600'], light: palette['red-100'], dark: palette['red-700'], contrastText: '#FFFFFF' },
      info: { main: palette['blue-600'], light: palette['navy-50'], dark: palette['navy-800'], contrastText: '#FFFFFF' },
      background: { default: roles.page, paper: roles.surface },
      text: { primary: roles.ink, secondary: roles.ink2, disabled: roles.disabledText },
      divider: roles.line,
    },
    typography: {
      fontFamily: fonts.body,
      h1: { fontFamily: fonts.display, fontSize: '3rem', fontWeight: 400, lineHeight: 1.05 },
      h2: { fontFamily: fonts.display, fontSize: '2.25rem', fontWeight: 400, lineHeight: 1.1 },
      h3: { fontFamily: fonts.display, fontSize: '1.75rem', fontWeight: 400, lineHeight: 1.15 },
      h4: { fontFamily: fonts.display, fontSize: '1.375rem', fontWeight: 400, lineHeight: 1.2 },
      h5: { fontSize: '1.125rem', fontWeight: 700, lineHeight: 1.25 },
      h6: { fontSize: '1rem', fontWeight: 700, lineHeight: 1.3 },
      body1: { fontSize: '1rem', lineHeight: 1.55 },
      body2: { fontSize: '0.875rem', lineHeight: 1.5 },
      button: label,
      overline: { ...label, fontSize: '0.8125rem', letterSpacing: '0.09em', lineHeight: 1.6 },
      caption: { fontSize: '0.8125rem', lineHeight: 1.4 },
    },
    components: {
      MuiButtonBase: {
        defaultProps: { disableRipple: true },
        styleOverrides: { root: { '&.Mui-focusVisible': focusRing } },
      },
      // .btn: a flat felt face, firm navy edge and a hard "second layer" shadow. Height 44 (the design's 42 plus
      // the 44 px tap rule); small buttons draw 34 and keep a 44 px hit area.
      MuiButton: {
        defaultProps: { disableElevation: true, variant: 'outlined', color: 'inherit' },
        styleOverrides: {
          root: {
            ...label,
            position: 'relative',
            minHeight: 44,
            padding: '0 18px',
            gap: 8,
            fontSize: 16,
            borderRadius: 8,
            border: `2px solid ${roles.ink}`,
            backgroundColor: roles.surface,
            color: roles.ink,
            boxShadow: `0 3px 0 ${palette['navy-950']}`,
            whiteSpace: 'nowrap',
            transition: 'transform .08s, box-shadow .08s',
            '&:hover': { transform: 'translateY(-1px)', boxShadow: `0 4px 0 ${palette['navy-950']}`, backgroundColor: roles.surface, border: `2px solid ${roles.ink}` },
            '&:active': { transform: 'translateY(2px)', boxShadow: `0 1px 0 ${palette['navy-950']}` },
            '&.Mui-disabled': {
              backgroundColor: roles.surfaceSunken, color: roles.disabledText, border: `2px solid ${roles.lineStrong}`, boxShadow: 'none',
            },
            '& .MuiButton-startIcon, & .MuiButton-endIcon': { margin: 0 },
            '& .MuiButton-startIcon svg, & .MuiButton-endIcon svg': { width: 18, height: 18 },
          },
          containedPrimary: {
            backgroundColor: roles.primary, color: roles.onPrimary, borderColor: palette['navy-950'],
            '&:hover': { backgroundColor: roles.primary, borderColor: palette['navy-950'] },
          },
          containedSecondary: {
            backgroundColor: roles.accent, color: roles.onAccent, borderColor: palette['red-700'], boxShadow: `0 3px 0 ${palette['red-700']}`,
            '&:hover': { backgroundColor: roles.accent, borderColor: palette['red-700'], boxShadow: `0 4px 0 ${palette['red-700']}` },
          },
          text: {
            backgroundColor: 'transparent', border: '2px solid transparent', boxShadow: 'none', padding: '0 8px',
            textDecoration: 'underline', textUnderlineOffset: 4,
            '&:hover': { transform: 'none', boxShadow: 'none', backgroundColor: roles.surfaceSunken, border: '2px solid transparent', textDecoration: 'underline' },
          },
          sizeSmall: {
            minHeight: 34, height: 34, fontSize: 14, padding: '0 12px', boxShadow: `0 2px 0 ${palette['navy-950']}`,
            // Drawn at 34 px; the hit area still reaches 44 px.
            '&::before': { content: '""', position: 'absolute', left: 0, right: 0, top: '50%', height: 44, transform: 'translateY(-50%)' },
          },
          sizeLarge: { minHeight: 52, fontSize: 18, padding: '0 24px' },
        },
        variants: [
          {
            props: { variant: 'contained', color: 'gold' },
            style: {
              backgroundColor: palette['gold-400'], color: palette['navy-900'], borderColor: palette['navy-900'],
              '&:hover': { backgroundColor: palette['gold-400'], borderColor: palette['navy-900'] },
            },
          },
        ],
      },
      MuiIconButton: {
        styleOverrides: { root: { width: 44, height: 44, color: roles.ink, '&:hover': { backgroundColor: alpha(palette['navy-900'], 0.06) } } },
      },
      // .card: the card frame.
      MuiPaper: { styleOverrides: { root: { backgroundImage: 'none', color: roles.ink } } },
      MuiCard: {
        defaultProps: { elevation: 0 },
        styleOverrides: {
          root: {
            backgroundColor: roles.surface, border: `2px solid ${roles.ink}`, borderRadius: 12,
            boxShadow: '0 4px 0 rgba(20, 33, 61, .14)', minWidth: 0, overflow: 'visible',
          },
        },
      },
      MuiCardContent: { styleOverrides: { root: { padding: 18, '&:last-child': { paddingBottom: 18 } } } },
      MuiChip: {
        styleOverrides: { root: { borderRadius: 6, fontFamily: fonts.label, fontWeight: 700, letterSpacing: '0.04em' } },
      },
      // .seg: the segmented control.
      MuiToggleButtonGroup: {
        styleOverrides: {
          root: { display: 'flex', border: `2px solid ${roles.fieldBorder}`, borderRadius: 8, overflow: 'hidden', backgroundColor: roles.surface },
          grouped: {
            margin: 0, border: 0, borderRadius: 0,
            '&:not(:first-of-type)': { borderLeft: `2px solid ${roles.fieldBorder}`, marginLeft: 0 },
          },
        },
      },
      MuiToggleButton: {
        styleOverrides: {
          root: {
            flex: 1, minHeight: 44, padding: '0 10px', fontFamily: fonts.body, fontWeight: 600, fontSize: 16, textTransform: 'none',
            letterSpacing: 0, color: roles.ink, lineHeight: 1.2,
            '&.Mui-selected, &.Mui-selected:hover': { backgroundColor: roles.primary, color: roles.onPrimary },
            '&.Mui-focusVisible': { ...focusRing, outlineOffset: -5, zIndex: 1 },
          },
        },
      },
      MuiCheckbox: {
        styleOverrides: { root: { width: 44, height: 44, color: roles.fieldBorder, '&.Mui-checked': { color: roles.primary } } },
      },
      // The bottom sheet's paper (.msheet): drawn edge, rounded top, cast shadow upwards.
      MuiDrawer: {
        styleOverrides: {
          paperAnchorBottom: {
            backgroundColor: roles.surface, border: `2px solid ${roles.ink}`, borderBottom: 0, borderRadius: '18px 18px 0 0',
            boxShadow: '0 -8px 30px rgba(12, 21, 40, .3)', maxHeight: '92vh', marginInline: 'auto', width: '100%', maxWidth: 720,
          },
        },
      },
      // Dims behind dialogs and sheets only; menus and popovers keep their invisible backdrop.
      MuiBackdrop: { styleOverrides: { root: { '&:not(.MuiBackdrop-invisible)': { backgroundColor: 'rgba(12, 21, 40, .45)' } } } },
      MuiSnackbar: { defaultProps: { anchorOrigin: { vertical: 'bottom', horizontal: 'center' } } },
      MuiLink: { styleOverrides: { root: { color: roles.link, textUnderlineOffset: 3, fontWeight: 600 } } },
      MuiOutlinedInput: {
        styleOverrides: {
          root: {
            backgroundColor: roles.surface, borderRadius: 8, fontWeight: 500, fontSize: 17,
            '& .MuiOutlinedInput-notchedOutline': { border: `2px solid ${roles.fieldBorder}` },
            '&.Mui-focused .MuiOutlinedInput-notchedOutline': { borderColor: roles.primary, boxShadow: '0 0 0 4px rgba(47, 92, 168, .3)' },
            '&.Mui-error': { backgroundColor: roles.errorFieldBg },
            '&.Mui-error .MuiOutlinedInput-notchedOutline': { borderColor: palette['red-600'] },
          },
          input: { height: 42, padding: '0 12px', boxSizing: 'border-box' },
        },
      },
      MuiTableCell: {
        styleOverrides: {
          head: { ...label, fontSize: 12.5, letterSpacing: '0.09em', color: roles.ink2, backgroundColor: roles.surfaceSunken, borderBottom: `2px solid ${roles.ink}` },
          body: { borderBottom: `1px solid ${roles.line}` },
        },
      },
      MuiTooltip: {
        styleOverrides: { tooltip: { backgroundColor: palette['navy-900'], color: palette['cream-50'], fontSize: 14, borderRadius: 6 } },
      },
    },
  });
}

export const vhTheme = createVhTheme();
