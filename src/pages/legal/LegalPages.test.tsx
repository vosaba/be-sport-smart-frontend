import { render, screen, within } from '@testing-library/react';
import { I18nextProvider } from 'react-i18next';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import publicEn from '../../../public/locales/en/translate.json';
import i18nForTests from '../../test/i18nForTests';
import { setAccount } from '../../test/sessions';

import { PrivacyPage } from './PrivacyPage';
import { TermsPage } from './TermsPage';

vi.mock('../../i18', () => import('../../test/i18nForTests'));

function open(page: React.ReactElement) {
  return render(<I18nextProvider i18n={i18nForTests}><MemoryRouter>{page}</MemoryRouter></I18nextProvider>);
}

beforeEach(() => setAccount('guest'));

describe('Terms and Privacy (placeholders)', () => {
  it.each([
    ['Terms', <TermsPage key="t" />, 'terms'],
    ['Privacy', <PrivacyPage key="p" />, 'privacy'],
  ])('%s renders its placeholder keys: a plain-words summary first, then the full text, the date and a contact line', (title, page, key) => {
    open(page);
    const legal = publicEn.legal as unknown as Record<string, { PLACEHOLDER_summary: string[]; PLACEHOLDER_body: string }>;
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
    const summary = screen.getByRole('region', { name: 'In plain words' });
    for (const line of legal[key].PLACEHOLDER_summary) expect(within(summary).getByText(line)).toBeInTheDocument();
    const full = screen.getByRole('region', { name: 'The full text' });
    expect(within(full).getByText(legal[key].PLACEHOLDER_body)).toBeInTheDocument();
    expect(screen.getByText(/Last updated 1 December 2026/)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'privacy@besportsmart.example' })).toHaveAttribute('href', 'mailto:privacy@besportsmart.example');
    // The summary comes before the full text.
    expect(summary.compareDocumentPosition(full) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('the placeholder keys carry PLACEHOLDER in their names, and nothing says "team"', () => {
    const legal = publicEn.legal as unknown as Record<string, Record<string, unknown>>;
    expect(Object.keys(legal.terms)).toEqual(expect.arrayContaining(['PLACEHOLDER_summary', 'PLACEHOLDER_body']));
    expect(Object.keys(legal.privacy)).toEqual(expect.arrayContaining(['PLACEHOLDER_summary', 'PLACEHOLDER_body']));
    expect(JSON.stringify(publicEn.legal)).not.toMatch(/\bteams?\b/i);
    expect(JSON.stringify(publicEn.auth)).not.toMatch(/\bteams?\b/i);
  });

  it('a slim bar with the logo to / and, for a signed-out visitor, Sign in', () => {
    open(<TermsPage />);
    const bar = screen.getByRole('banner');
    expect(within(bar).getByRole('link', { name: 'Be Sport Smart, Home' })).toHaveAttribute('href', '/');
    expect(within(bar).getByRole('link', { name: 'Sign in' })).toHaveAttribute('href', '/sign-in');
  });

  it('a signed-in parent gets the bar without Sign in', () => {
    setAccount('parent');
    open(<PrivacyPage />);
    expect(within(screen.getByRole('banner')).queryByRole('link', { name: 'Sign in' })).toBeNull();
  });

  it('says the text is a placeholder, so nobody takes it for the real terms', () => {
    open(<TermsPage />);
    expect(screen.getAllByText('placeholder text').length).toBeGreaterThan(0);
  });
});
