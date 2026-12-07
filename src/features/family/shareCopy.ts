// The read-only link's words on Family (G6-C6), static i18n `family.share.*`. Pure: pass the static `t`. Copy from
// p02 option A and p11 B ("The parent's side"); lines the designs didn't draw are marked "proposed" (README decision 13).
import type { AthleteView } from '../../domain/athlete';
import { shortDate } from '../../domain/dates';
import { pronounsFor } from '../../domain/pronouns';
import { defaultsOnly, type Translate } from '../../domain/translate';

/** The card action is offered from this age (a teen with a phone of their own). */
export const SHARE_FROM_AGE = 13;

export const canShare = (a: Pick<AthleteView, 'age'>): boolean => a.age !== null && a.age >= SHARE_FROM_AGE;

/** "5 Dec" from the link's UTC date-time, in the parent's local day. */
export function createdOn(createdAt: string | null): string {
  const d = createdAt ? new Date(createdAt) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  return shortDate(d);
}

export const shareCopy = {
  offer: (t: Translate = defaultsOnly) => t('family.share.offer', { defaultValue: 'Share read-only link' }),
  offerAria: (name: string, t: Translate = defaultsOnly) => t('family.share.offerAria', { defaultValue: 'Share a read-only link for {{name}}', name }),
  on: (t: Translate = defaultsOnly) => t('family.share.on', { defaultValue: 'Read-only link is on' }),
  manage: (t: Translate = defaultsOnly) => t('family.share.manage', { defaultValue: 'Manage' }),
  manageAria: (name: string, t: Translate = defaultsOnly) => t('family.share.manageAria', { defaultValue: 'Manage {{name}}’s read-only link', name }),
  close: (t: Translate = defaultsOnly) => t('family.share.close', { defaultValue: 'Close' }),

  beforeTitle: (name: string, t: Translate = defaultsOnly) => t('family.share.beforeTitle', { defaultValue: 'A read-only link for {{name}}', name }),
  beforeText: (name: string, gender: AthleteView['gender'], t: Translate = defaultsOnly) => t('family.share.beforeText', {
    defaultValue: '{{name}} opens {{possessive}} scorecard and standings on {{possessive}} own phone. {{Subject}} can look, not change: no account, no password, nothing to stamp.',
    name, possessive: pronounsFor(gender).possessive, Subject: cap(pronounsFor(gender).subject),
  }),
  beforeNote: (gender: AthleteView['gender'], t: Translate = defaultsOnly) => t('family.share.beforeNote', {
    defaultValue: 'The link is a random code. It never contains {{possessive}} name.', possessive: pronounsFor(gender).possessive,
  }),
  create: (t: Translate = defaultsOnly) => t('family.share.create', { defaultValue: 'Create link' }),
  creating: (t: Translate = defaultsOnly) => t('family.share.creating', { defaultValue: 'Creating…' }),
  notNow: (t: Translate = defaultsOnly) => t('family.share.notNow', { defaultValue: 'Not now' }),

  onTitle: (name: string, t: Translate = defaultsOnly) => t('family.share.onTitle', { defaultValue: '{{name}}’s read-only link', name }),
  address: (t: Translate = defaultsOnly) => t('family.share.address', { defaultValue: 'The read-only link address' }),
  copy: (t: Translate = defaultsOnly) => t('family.share.copy', { defaultValue: 'Copy' }),
  copied: (t: Translate = defaultsOnly) => t('family.share.copied', { defaultValue: 'Link copied' }),
  copiedText: (name: string, t: Translate = defaultsOnly) => t('family.share.copiedText', { defaultValue: 'Paste it in a message to {{name}}.', name }),
  copyBlocked: (t: Translate = defaultsOnly) => t('family.share.copyBlocked', {
    defaultValue: 'Copying is blocked here, so the address is selected. Copy it by hand.',
  }),
  createdLine: (name: string, date: string, t: Translate = defaultsOnly) => t(date ? 'family.share.createdLine' : 'family.share.createdLineNoDate', {
    defaultValue: date
      ? 'Created {{date}}. Anyone with this link can view {{name}}’s card. Turn it off and the link stops working at once.'
      : 'Anyone with this link can view {{name}}’s card. Turn it off and the link stops working at once.',
    date, name,
  }),
  turnOff: (t: Translate = defaultsOnly) => t('family.share.turnOff', { defaultValue: 'Turn link off' }),
  preview: (name: string, t: Translate = defaultsOnly) => t('family.share.preview', { defaultValue: 'Preview what {{name}} sees', name }),
  previewAria: (name: string, t: Translate = defaultsOnly) => t('family.share.previewAria', { defaultValue: 'Preview what {{name}} sees (opens a new tab)', name }),

  // proposed: the address can't be shown again (README decision 18)
  hiddenText: (name: string, date: string, t: Translate = defaultsOnly) => t(date ? 'family.share.hiddenText' : 'family.share.hiddenTextNoDate', {
    defaultValue: date
      ? 'The link has been on since {{date}}. For safety the address is shown only when it is made, so it can’t be shown again. Copy a new link and {{name}} gets the new address; the old one stops working at once.'
      : 'The link is on. For safety the address is shown only when it is made, so it can’t be shown again. Copy a new link and {{name}} gets the new address; the old one stops working at once.',
    date, name,
  }),
  copyNew: (t: Translate = defaultsOnly) => t('family.share.copyNew', { defaultValue: 'Copy a new link' }),

  offTitle: (name: string, t: Translate = defaultsOnly) => t('family.share.offTitle', { defaultValue: 'Turn off {{name}}’s link?', name }),
  offText: (t: Translate = defaultsOnly) => t('family.share.offText', {
    defaultValue: 'The link stops working at once. Anyone who opens it sees “This link is off.” You can create a new link later; it will have a new address.',
  }),
  keepOn: (t: Translate = defaultsOnly) => t('family.share.keepOn', { defaultValue: 'Keep it on' }),
  working: (t: Translate = defaultsOnly) => t('family.share.working', { defaultValue: 'One moment…' }),
  loading: (t: Translate = defaultsOnly) => t('family.share.loading', { defaultValue: 'Checking the link' }),
  loadFailed: (t: Translate = defaultsOnly) => t('family.share.loadFailed', { defaultValue: 'Couldn’t check the link just now.' }),
  retry: (t: Translate = defaultsOnly) => t('family.share.retry', { defaultValue: 'Try again' }),
};

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}
