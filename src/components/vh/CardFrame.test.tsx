import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { CardFrame } from './CardFrame';

describe('CardFrame', () => {
  it('a titled card: MUI Card with the header rule and a body', () => {
    const { container } = renderVh(
      <CardFrame title="Notifications" actions={<button type="button">Edit</button>}>Body text</CardFrame>);
    const card = container.querySelector('.vh-card') as HTMLElement;
    expect(card).toHaveClass('MuiCard-root');
    expect(screen.getByRole('heading', { level: 3, name: 'Notifications' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit' })).toBeInTheDocument();
    expect(card.querySelector('.vh-card__body')).toHaveTextContent('Body text');
  });

  it('a plain card: no header', () => {
    const { container } = renderVh(<CardFrame>Only body</CardFrame>);
    expect(container.querySelector('.vh-card__head')).toBeNull();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('an athlete card: the colour line along the top', () => {
    const { container } = renderVh(<CardFrame accent="purple" title="Ava" titleAs="h2">x</CardFrame>);
    const line = container.querySelector('.vh-card__kline') as HTMLElement;
    expect(line.style.getPropertyValue('--kc')).toBe('var(--athlete-purple)');
    expect(screen.getByRole('heading', { level: 2, name: 'Ava' })).toBeInTheDocument();
  });

  it('a flush body, for lists and tables', () => {
    const { container } = renderVh(<CardFrame flush>rows</CardFrame>);
    expect(container.querySelector('.vh-card__body')).toHaveClass('vh-card__body--flush');
  });
});
