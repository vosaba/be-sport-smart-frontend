import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  type GuestCardSummary, registerAfterSignIn, registerAfterSignUp, registerGuestCardSummary, runAfterSignIn, runAfterSignUp, useGuestCardSummary,
} from './authExtensions';

const context = { next: null, navigate: vi.fn() };

afterEach(() => {
  registerAfterSignUp(null);
  registerAfterSignIn(null);
  registerGuestCardSummary(null);
});

describe('the after-sign-up hook', () => {
  it('no handler: not handled', async () => {
    expect(await runAfterSignUp(context)).toBe(false);
    expect(await runAfterSignIn(context)).toBe(false);
  });

  it('a handler that returns true has taken over; anything else has not; a failure never blocks', async () => {
    registerAfterSignUp(() => true);
    expect(await runAfterSignUp(context)).toBe(true);
    registerAfterSignUp(async () => true);
    expect(await runAfterSignUp(context)).toBe(true);
    registerAfterSignUp(() => undefined);
    expect(await runAfterSignUp(context)).toBe(false);
    registerAfterSignUp(() => { throw new Error('no'); });
    expect(await runAfterSignUp(context)).toBe(false);
    registerAfterSignUp(async () => { throw new Error('no'); });
    expect(await runAfterSignUp(context)).toBe(false);
  });

  it('the returned function takes only its own handler away', async () => {
    const first = registerAfterSignUp(() => true);
    registerAfterSignUp(() => true);
    first();
    expect(await runAfterSignUp(context)).toBe(true);
  });
});

describe('the guest card summary', () => {
  function Show() {
    const card = useGuestCardSummary();
    return <p data-testid="card">{card ? `${card.name}:${card.filledBoxes.join('+')}` : 'none'}</p>;
  }

  it('is none until a source is registered, then follows it', () => {
    render(<Show />);
    expect(screen.getByTestId('card')).toHaveTextContent('none');
    let card: GuestCardSummary | null = { name: 'Ava', filledBoxes: ['Height'] };
    const listeners = new Set<() => void>();
    act(() => {
      registerGuestCardSummary({ subscribe: (l) => { listeners.add(l); return () => listeners.delete(l); }, getSnapshot: () => card });
    });
    expect(screen.getByTestId('card')).toHaveTextContent('Ava:Height');
    card = { name: 'Ava', filledBoxes: ['Height', 'Weight'] };
    act(() => listeners.forEach((l) => l()));
    expect(screen.getByTestId('card')).toHaveTextContent('Ava:Height+Weight');
    act(() => { registerGuestCardSummary(null); });
    expect(screen.getByTestId('card')).toHaveTextContent('none');
  });
});
