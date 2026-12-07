import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { LetterPatch, LetterPatches, type PatchState } from './LetterPatch';

const cases: [PatchState, string, string][] = [
  ['earned', 'Letter patch S, earned', 'vh-lp--earned'],
  ['inProgress', 'Letter patch S, in progress', 'vh-lp--part'],
  ['notStarted', 'Letter patch S, not earned yet', 'vh-lp--todo'],
  ['requested', 'Letter patch S, requested, waiting for Combine Day', 'vh-lp--req'],
];

describe('LetterPatch', () => {
  it.each(cases)('%s: names the state for screen readers and draws it', (state, label, cls) => {
    renderVh(<LetterPatch letter="S" state={state} />);
    const patch = screen.getByRole('img', { name: label });
    expect(patch).toHaveTextContent('S');
    expect(patch).toHaveClass('vh-lp', cls);
  });

  it.each([['sm'], ['md'], ['lg']] as const)('size %s', (size) => {
    renderVh(<LetterPatch letter="M" state="earned" size={size} />);
    expect(screen.getByRole('img')).toHaveClass(`vh-lp--${size}`);
  });
});

describe('LetterPatches', () => {
  it('draws S M A R T in order with each state', () => {
    renderVh(<LetterPatches states={{ S: 'earned', M: 'earned', A: 'inProgress', R: 'notStarted', T: 'requested' }} />);
    const group = screen.getByRole('group', { name: 'Letter patches' });
    const patches = screen.getAllByRole('img');
    expect(group).toContainElement(patches[0]);
    expect(patches.map((p) => p.textContent)).toEqual(['S', 'M', 'A', 'R', 'T']);
    expect(patches.map((p) => p.getAttribute('aria-label'))).toEqual([
      'Letter patch S, earned',
      'Letter patch M, earned',
      'Letter patch A, in progress',
      'Letter patch R, not earned yet',
      'Letter patch T, requested, waiting for Combine Day',
    ]);
  });

  it('missing letters are not started', () => {
    renderVh(<LetterPatches states={{ S: 'earned' }} />);
    expect(screen.getByRole('img', { name: 'Letter patch T, not earned yet' })).toBeInTheDocument();
  });
});
