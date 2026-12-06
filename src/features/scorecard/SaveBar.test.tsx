import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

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

  it.each([
    ['offline', 2, 'Couldn’t save. You look offline. The last 2 stamps are kept on this device and nothing is lost.', ['Retry']],
    ['offline', 1, 'Couldn’t save. You look offline. The last stamp is kept on this device and nothing is lost.', ['Retry']],
    ['server', 3, 'Couldn’t save. The server didn’t answer. The last 3 stamps are kept on this device.', ['Retry']],
    ['server', 1, 'Couldn’t save. The server didn’t answer. The last stamp is kept on this device.', ['Retry']],
    ['rateLimited', 2, 'Saving is paused for a moment. The last 2 stamps are kept on this device and save by themselves.', []],
    ['unauthorized', 2, 'Couldn’t save. Please sign in again. The last 2 stamps are kept on this device.', ['Sign in']],
  ] as const)('kept on this device, %s (%i): a red alert with its words and button', (kind, count, text, buttons) => {
    const onRetry = vi.fn();
    const onSignIn = vi.fn();
    render(<SaveBar name="Mia" athleteId="mia-id" t={t} onRetry={onRetry} onSignIn={onSignIn} state={{ athleteId: 'mia-id', status: 'kept', kind, count }} />);
    const bar = screen.getByRole('alert');
    expect(bar).toHaveClass('sc-savebar--off');
    expect(bar).toHaveTextContent(text);
    expect(within(bar).queryAllByRole('button').map((b) => b.textContent)).toEqual(buttons);
    within(bar).queryAllByRole('button').forEach((b) => b.click());
    expect(onRetry).toHaveBeenCalledTimes(buttons[0] === 'Retry' ? 1 : 0);
    expect(onSignIn).toHaveBeenCalledTimes(buttons[0] === 'Sign in' ? 1 : 0);
  });
});
