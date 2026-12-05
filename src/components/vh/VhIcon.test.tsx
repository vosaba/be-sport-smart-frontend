import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { vhIconNames } from './icons/iconData';
import { VhIcon } from './VhIcon';

describe('VhIcon', () => {
  it('holds every icon the designs use (brand book 49 + page designs 21)', () => {
    expect(vhIconNames).toHaveLength(70);
    for (const n of ['check', 'lock', 'family', 'bell', 'ticket', 'facility', 'home', 'close', 'switch', 'offline', 'saved', 'sharpen', 'video'])
      expect(vhIconNames).toContain(n);
  });

  it.each(vhIconNames.map((n) => [n]))('%s draws on the 24 px grid in the text colour', (name) => {
    const { container } = renderVh(<VhIcon name={name} />);
    const svg = container.querySelector('svg') as SVGElement;
    expect(svg).toHaveAttribute('viewBox', '0 0 24 24');
    expect(svg).toHaveAttribute('stroke', 'currentColor');
    expect(svg).toHaveAttribute('aria-hidden', 'true');
    expect(svg.innerHTML.length).toBeGreaterThan(10);
  });

  it('labelled when it carries meaning alone', () => {
    renderVh(<VhIcon name="bell" label="Notifications" />);
    expect(screen.getByRole('img', { name: 'Notifications' })).toBeInTheDocument();
  });

  it('size', () => {
    const { container } = renderVh(<VhIcon name="bell" size={16} />);
    expect(container.querySelector('svg')).toHaveAttribute('width', '16');
  });
});
