// Every colour pair the Varsity Heritage components use for text (WCAG AA: 4.5:1, large text 3:1) and for the
// edges of controls and marks (non-text: 3:1). tokens.test.ts checks each; the B3a report prints the table.
import { athleteColourNames, athleteColours, nightRoles, palette, rankColours, roles, statusColours } from './tokens';

export type ContrastPair = { fg: string; bg: string; use: string; min: 4.5 | 3 };

const text = (fg: string, bg: string, use: string): ContrastPair => ({ fg, bg, use, min: 4.5 });
const ui = (fg: string, bg: string, use: string): ContrastPair => ({ fg, bg, use, min: 3 });

export const contrastPairs: ContrastPair[] = [
  text(roles.ink, roles.page, 'Body text on the page'),
  text(roles.ink, roles.surface, 'Body text on cards'),
  text(roles.ink, roles.surfaceSunken, 'Text on sunken panels, sheet footers'),
  text(roles.ink2, roles.page, 'Secondary text on the page'),
  text(roles.ink2, roles.surface, 'Secondary text on cards, ruler legend, empty state'),
  text(roles.ink2, roles.surfaceSunken, 'Default tag'),
  text(palette['slate-600'], palette['stone-100'], 'NS / DNT notation'),
  text(roles.ink2, palette['stone-100'], 'NS / DNT note ("not sure")'),
  text(roles.link, roles.surface, 'Links on cards'),
  text(roles.link, roles.page, 'Links on the page'),
  text(roles.error, roles.surface, 'Error text'),
  text(roles.error, roles.errorFieldBg, 'Error toast title'),
  text(roles.ink, roles.errorFieldBg, 'Error toast text'),
  text(roles.onPrimary, roles.primary, 'Primary button, segmented and filter chip (on)'),
  text(roles.onAccent, roles.accent, 'Accent button, "New" tag'),
  text(roles.onHighlight, roles.highlight, 'Gold button'),
  text(palette['gold-400'], palette['navy-800'], 'Letter patch, earned'),
  text(palette['navy-800'], palette['cream-200'], 'Letter patch, in progress'),
  text(palette['slate-500'], roles.surface, 'Letter patch, not started (on a card)'),
  text(palette['slate-500'], roles.page, 'Letter patch, not started (on the page)'),
  text(palette['gold-700'], palette['gold-100'], 'Letter patch, requested; booked box'),
  text(palette['cream-50'], palette['navy-800'], 'Sport monogram, filter chip (on)'),
  text(palette['green-600'], roles.surface, 'Coach stamp'),
  text(palette['navy-800'], roles.surface, 'Profile (lock) stamp'),
  text(nightRoles.ink, nightRoles.surface, 'Inverse ruler label, toast text'),
  text(nightRoles.ink2, nightRoles.surface, 'Inverse ruler legend'),
  text(palette['navy-800'], palette['navy-50'], 'Estimate tag'),
  text(palette['gold-700'], palette['gold-100'], 'Gold tag'),
  text(palette['green-600'], palette['green-100'], 'Green tag'),
  text(roles.ink2, palette['cream-100'], 'Athlete tab age (not raised)'),
  ...(Object.keys(rankColours) as (keyof typeof rankColours)[]).map((k) =>
    text(rankColours[k].fg, rankColours[k].bg, `Rank chip ${k}`)),
  ...(Object.keys(statusColours) as (keyof typeof statusColours)[]).map((k) =>
    text(statusColours[k].fg, statusColours[k].bg, `Status badge ${k}`)),
  ...athleteColourNames.map((c) => text('#FFFFFF', athleteColours[c], `White on athlete colour ${c}`)),

  ui(roles.fieldBorder, roles.surface, 'Switch (off), segmented control and field edges'),
  ui(roles.focus, roles.page, 'Focus ring on the page'),
  ui(roles.focus, roles.surface, 'Focus ring on cards'),
  ui(nightRoles.focus, nightRoles.surface, 'Focus ring on navy'),
  ui(palette['navy-800'], roles.surface, 'Switch (on), pips'),
  ui(palette['gold-400'], palette['navy-800'], 'Switch knob (on)'),
  ui(palette['green-600'], roles.surface, 'Check mark'),
  ui(palette['slate-500'], roles.page, 'Not-started patch edge'),
];
