// Varsity Heritage tokens as values, for the MUI theme and for tests. tokens.css holds the same values as CSS
// variables; tokens.test.ts fails if the two drift apart.

export const palette = {
  'navy-950': '#0C1528', 'navy-900': '#14213D', 'navy-800': '#1C2E57', 'navy-700': '#27407A',
  'blue-600': '#2F5CA8', 'navy-300': '#9FB0D0', 'navy-200': '#C5D1E6', 'sky-200': '#CFE0F5', 'navy-50': '#E6EEF9',
  'red-700': '#8F231D', 'red-600': '#B8322A', 'red-100': '#F7DDD8',
  'gold-700': '#7A4E00', 'gold-600': '#D99A1B', 'gold-400': '#F2B632', 'gold-100': '#FCEFC9',
  'green-600': '#2C6E49', 'green-100': '#E3F1E5',
  'cream-50': '#FFFCF5', 'cream-100': '#FAF4E6', 'cream-200': '#F1E7D0', 'cream-300': '#E3D6B8', 'cream-400': '#CDBE9C',
  'stone-100': '#EFEBE4', 'slate-600': '#4B5670', 'slate-500': '#5E6883',
} as const;

export type PaletteName = keyof typeof palette;

/** Role colours, light scheme ("Home game"). */
export const roles = {
  page: palette['cream-100'],
  surface: palette['cream-50'],
  surfaceSunken: palette['cream-200'],
  ink: palette['navy-900'],
  ink2: palette['slate-600'],
  line: palette['cream-300'],
  lineStrong: palette['cream-400'],
  fieldBorder: palette['slate-500'],
  primary: palette['navy-800'],
  onPrimary: palette['cream-50'],
  accent: palette['red-600'],
  onAccent: '#FFFFFF',
  highlight: palette['gold-400'],
  onHighlight: palette['navy-900'],
  link: palette['blue-600'],
  focus: palette['blue-600'],
  success: palette['green-600'], successBg: palette['green-100'],
  warning: palette['gold-700'], warningBg: palette['gold-100'],
  error: palette['red-700'], errorBg: palette['red-100'],
  info: palette['blue-600'], infoBg: palette['navy-50'],
  disabledText: '#6B7388',
  errorFieldBg: '#FFF6F3',
} as const;

/** Night scheme ("Night game"), used by inverse panels (the strip, the standings head). */
export const nightRoles = {
  page: palette['navy-950'],
  surface: palette['navy-900'],
  ink: palette['cream-50'],
  ink2: '#B9C3D9',
  link: '#9CC0F5',
  focus: '#9CC0F5',
} as const;

export type RankTier = 'top1' | 'top2' | 'top3' | 'top4' | 'top5' | 'top6' | 'top7' | 'unknown';

/** Ranking scale: chip background and text. The glyph carries the order too, so colour is never alone. */
export const rankColours: Record<RankTier, { bg: string; fg: string }> = {
  top1: { bg: '#F2B632', fg: '#14213D' },
  top2: { bg: '#1C2E57', fg: '#FFFCF5' },
  top3: { bg: '#2F5CA8', fg: '#FFFFFF' },
  top4: { bg: '#CFE0F5', fg: '#14213D' },
  top5: { bg: '#E6EEF9', fg: '#1C2E57' },
  top6: { bg: '#F1E7D0', fg: '#4B4634' },
  top7: { bg: '#EFEBE4', fg: '#55524C' },
  unknown: { bg: '#FFFCF5', fg: '#4B5670' },
};

export type BoxStatus = 'home' | 'facility' | 'booked' | 'measured' | 'skipped';

/** Status of a scorecard box (badges). */
export const statusColours: Record<BoxStatus, { bg: string; fg: string }> = {
  home: { bg: '#F1E7D0', fg: '#14213D' },
  facility: { bg: '#E6EEF9', fg: '#1C2E57' },
  booked: { bg: '#FCEFC9', fg: '#7A4E00' },
  measured: { bg: '#E3F1E5', fg: '#2C6E49' },
  skipped: { bg: '#EFEBE4', fg: '#4B5670' },
};

export const athleteColourNames = ['blue', 'red', 'green', 'purple', 'orange', 'teal'] as const;

/** The athlete colour keys stored on an athlete (01-base B2 `Colour`). */
export type AthleteColour = (typeof athleteColourNames)[number];

/**
 * Athlete colours. White text sits on each, so each passes AA (4.5:1) against white. Orange is darkened from the
 * design's #B5630A (4.42:1) to #AD5F0A; the rest are the design's values (redesign/.../_src/d_g4.py COLORS).
 */
export const athleteColours: Record<AthleteColour, string> = {
  blue: '#2F5CA8',
  red: '#B8322A',
  green: '#2C6E49',
  purple: '#7A3E9D',
  orange: '#AD5F0A',
  teal: '#0E7C86',
};

export const athleteColourLabels: Record<AthleteColour, string> = {
  blue: 'Blue', red: 'Red', green: 'Green', purple: 'Purple', orange: 'Orange', teal: 'Teal',
};

export const fonts = {
  display: "'Graduate', 'Rockwell', 'Roboto Slab', Georgia, serif",
  script: "'Yellowtail', 'Brush Script MT', cursive",
  body: "'Barlow', 'Helvetica Neue', Arial, sans-serif",
  label: "'Barlow Condensed', 'Arial Narrow', 'Helvetica Neue', Arial, sans-serif",
  num: "'Courier Prime', 'Courier New', Courier, monospace",
} as const;

export const radii = { xs: 4, sm: 6, md: 10, lg: 16, pill: 999 } as const;
export const space = [0, 4, 8, 12, 16, 24, 32, 48, 64, 96] as const;
