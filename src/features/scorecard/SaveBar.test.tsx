import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { SaveBar } from './SaveBar';
import { savedAgo } from './slipCopy';
import type { Translate } from './translate';

const t: Translate = (_key, options) => String(options?.defaultValue ?? '').replace(/{{(\w+)}}/g, (_, k: string) => String(options?.[k] ?? ''));
const MIN = 60_000;

describe('the save bar', () => {
  it('relative time: a moment ago under a minute, then minutes, then hours', () => {
    expect(savedAgo(0, 59_000, t)).toBe('a moment ago');
    expect(savedAgo(0, MIN, t)).toBe('1 minute ago');
    expect(savedAgo(0, 59 * MIN, t)).toBe('59 minutes ago');
    expect(savedAgo(0, 60 * MIN, t)).toBe('1 hour ago');
    expect(savedAgo(0, 5 * 60 * MIN, t)).toBe('5 hours ago');
    expect(savedAgo(1000, 0, t)).toBe('a moment ago');
  });

  it('resting, saving, saved (desktop adds "Stamps save by themselves.")', () => {
    const { rerender } = render(<SaveBar name="Mia" athleteId="mia-id" t={t} state={null} />);
    expect(screen.getByRole('status')).toHaveTextContent('Stamps save to Mia’s card by themselves.');
    rerender(<SaveBar name="Mia" athleteId="mia-id" t={t} state={{ athleteId: 'mia-id', status: 'saving' }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saving to Mia’s card…');
    rerender(<SaveBar name="Mia" athleteId="mia-id" t={t} state={{ athleteId: 'mia-id', status: 'saved', at: Date.now() }} />);
    expect(screen.getByRole('status')).toHaveTextContent('Saved to Mia’s card · a moment agoStamps save by themselves.');
    rerender(<SaveBar name="Mia" athleteId="mia-id" t={t} phone state={{ athleteId: 'mia-id', status: 'saved', at: Date.now() }} />);
    expect(screen.getByRole('status')).toHaveTextContent(/^Saved to Mia’s card · a moment ago$/);
  });
});
