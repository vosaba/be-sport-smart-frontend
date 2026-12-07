// The share dialog's words (G2-C6), static i18n `sportDetail.share.*`. Same pattern as sportDetailCopy.
import { defaultsOnly, type Translate } from '../../domain/translate';

const TEXT = {
  button: 'Share sport page',
  // The note under the button (p06 A): the host is the page's own.
  note: 'The shared page is {{host}}/sports/{{slug}}: about the sport only. It never shows a child, a card or a ranking.',
  title: 'Share the {{sport}} page',
  text: 'A public page about the sport: what it asks for and how to measure it at home.',
  addressLabel: 'Page address',
  copy: 'Copy link',
  copied: 'Link copied',
  copyFailed: 'The link couldn’t be copied. Select it and copy it by hand.',
  privacy: 'No names, no card, no ranking. Anyone with the link can read it without an account.',
  close: 'Close',
  // The system share sheet's title.
  shareTitle: '{{sport}} · {{brand}}',
} as const;

export type ShareTextKey = keyof typeof TEXT;

/** The English defaults (`sportDetail.share.*` in public/locales/en). */
export const SHARE_TEXT: Readonly<Record<ShareTextKey, string>> = TEXT;

export const shText = (key: ShareTextKey, t: Translate = defaultsOnly, options: Record<string, unknown> = {}): string =>
  t(`sportDetail.share.${key}`, { defaultValue: TEXT[key], ...options });
