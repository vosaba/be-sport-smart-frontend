import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { SharpnessRuler } from './SharpnessRuler';

describe('SharpnessRuler', () => {
  it('full: label, value, legend, filled share and the Combine Day zone', () => {
    const { container } = renderVh(<SharpnessRuler value={61} />);
    const ruler = screen.getByRole('img', {
      name: 'Ranking sharpness 61 out of 100. Home boxes add up to 65, Combine Day adds the rest.',
    });
    expect(ruler).toHaveClass('vh-sharp');
    expect(ruler).not.toHaveClass('vh-sharp--slim');
    expect(ruler).toHaveTextContent('Ranking sharpness');
    expect(ruler).toHaveTextContent('61/100');
    expect(ruler).toHaveTextContent('home boxes: up to 65');
    expect(ruler).toHaveTextContent('Combine Day adds the rest');
    expect(container.querySelector('.vh-sharp__fill')).toHaveStyle({ width: '61%' });
    expect(container.querySelector('.vh-sharp__zone')).toHaveStyle({ width: '35%' });
  });

  it('slim: short label, no legend, thinner bar', () => {
    renderVh(<SharpnessRuler value={58} variant="slim" />);
    const ruler = screen.getByRole('img', { name: /Sharpness 58 out of 100/ });
    expect(ruler).toHaveClass('vh-sharp--slim');
    expect(ruler).toHaveTextContent('Sharpness');
    expect(ruler).not.toHaveTextContent('Ranking');
    expect(ruler).not.toHaveTextContent('home boxes');
  });

  it('inverse (on navy)', () => {
    renderVh(<SharpnessRuler value={10} inverse />);
    expect(screen.getByRole('img')).toHaveClass('vh-sharp--inv');
  });

  it('clamps and rounds the value', () => {
    const { container, rerender } = renderVh(<SharpnessRuler value={140} />);
    expect(screen.getByRole('img')).toHaveTextContent('100/100');
    rerender(<SharpnessRuler value={-3} />);
    expect(screen.getByRole('img')).toHaveTextContent('0/100');
    rerender(<SharpnessRuler value={32.6} />);
    expect(screen.getByRole('img')).toHaveTextContent('33/100');
    expect(container.querySelector('.vh-sharp__fill')).toHaveStyle({ width: '33%' });
  });

  it('the home share sets the Combine Day zone', () => {
    const { container } = renderVh(<SharpnessRuler value={40} homeMax={70} />);
    expect(container.querySelector('.vh-sharp__zone')).toHaveStyle({ width: '30%' });
    expect(screen.getByRole('img', { name: /Home boxes add up to 70/ })).toHaveTextContent('home boxes: up to 70');
  });
});
