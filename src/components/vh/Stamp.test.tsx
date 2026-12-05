import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { CheckMark, LockMark } from './Marks';
import { Stamp } from './Stamp';

describe('Stamp', () => {
  it('NS: "not sure" notation', () => {
    renderVh(<Stamp kind="ns" />);
    const s = screen.getByRole('img', { name: 'Not sure' });
    expect(s).toHaveClass('vh-notation');
    expect(s).toHaveTextContent('NSnot sure');
  });

  it('DNT: "didn\'t test" notation', () => {
    renderVh(<Stamp kind="dnt" />);
    const s = screen.getByRole('img', { name: 'Didn’t test' });
    expect(s).toHaveTextContent('DNTdidn’t test');
  });

  it('coach: "measured by a coach" stamp', () => {
    renderVh(<Stamp kind="coach" />);
    const s = screen.getByRole('img', { name: 'Measured by a coach' });
    expect(s).toHaveClass('vh-stamp', 'vh-stamp--coach');
    expect(s).toHaveTextContent('COACH');
  });

  it('notation without the note, for tight boxes', () => {
    renderVh(<Stamp kind="ns" short />);
    expect(screen.getByRole('img', { name: 'Not sure' })).toHaveTextContent(/^NS$/);
  });
});

describe('check and lock marks', () => {
  it('check: stamped', () => {
    renderVh(<CheckMark />);
    const m = screen.getByRole('img', { name: 'Stamped' });
    expect(m).toHaveClass('vh-stamp', 'vh-stamp--check');
    expect(m.querySelector('svg')).not.toBeNull();
  });

  it('lock: from the profile', () => {
    renderVh(<LockMark />);
    expect(screen.getByRole('img', { name: 'From the profile' })).toHaveClass('vh-stamp--lock');
  });

  it('decorative when the box already says it', () => {
    const { container } = renderVh(<CheckMark decorative />);
    expect(screen.queryByRole('img')).toBeNull();
    expect(container.querySelector('.vh-stamp')).toHaveAttribute('aria-hidden', 'true');
  });

  it('a custom label', () => {
    renderVh(<LockMark label="From Mia’s profile" />);
    expect(screen.getByRole('img', { name: 'From Mia’s profile' })).toBeInTheDocument();
  });
});
