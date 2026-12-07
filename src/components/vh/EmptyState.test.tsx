import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { EmptyState } from './EmptyState';

describe('EmptyState', () => {
  it('illustration, title, text and one action', () => {
    const { container } = renderVh(
      <EmptyState title="No marks on the card yet" text="Stamp your first box and the sports line up here."
        action={<button type="button">Start with Age</button>} />);
    expect(screen.getByRole('heading', { name: 'No marks on the card yet' })).toBeInTheDocument();
    expect(screen.getByText('Stamp your first box and the sports line up here.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Start with Age' })).toBeInTheDocument();
    const img = container.querySelector('.vh-empty img') as HTMLImageElement;
    expect(img.getAttribute('src')).toContain('empty-scorecard');
    expect(img).toHaveAttribute('alt', '');
  });

  it('without illustration or action', () => {
    const { container } = renderVh(<EmptyState title="Nothing here yet" illustration={null} />);
    expect(container.querySelector('.vh-empty img')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('a compact variant for side panels', () => {
    const { container } = renderVh(<EmptyState title="x" compact />);
    expect(container.querySelector('.vh-empty')).toHaveClass('vh-empty--compact');
  });
});
