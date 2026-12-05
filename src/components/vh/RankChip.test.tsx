import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';
import type { RankTier } from '../../theme/vh/tokens';

import { Pips } from './Pips';
import { RankChip } from './RankChip';

const tiers: [RankTier, string][] = [
  ['top1', 'The Best Choice'], ['top2', 'Excellent Choice'], ['top3', 'Highly Recommended'], ['top4', 'Recommended'],
  ['top5', 'Good Option'], ['top6', 'Considerable Choice'], ['top7', 'Not Recommended'], ['unknown', 'Unknown'],
];

describe('RankChip', () => {
  it.each(tiers)('%s: glyph and label "%s"', (tier, label) => {
    const { container } = renderVh(<RankChip tier={tier} />);
    const chip = container.querySelector('.vh-chip') as HTMLElement;
    expect(chip).toHaveClass(`vh-chip--${tier}`);
    expect(chip).toHaveTextContent(label);
    expect(chip.querySelector('svg')).toHaveAttribute('aria-hidden', 'true');
  });

  it.each(tiers)('%s, glyph only: still named', (tier, label) => {
    renderVh(<RankChip tier={tier} short />);
    const chip = screen.getByRole('img', { name: label });
    expect(chip).toHaveClass('vh-chip--glyph');
    expect(chip).toHaveTextContent('');
  });

  it('a translated label', () => {
    renderVh(<RankChip tier="top1" label="La mejor opción" />);
    expect(screen.getByText('La mejor opción')).toBeInTheDocument();
  });
});

describe('Pips (how much a measure counts)', () => {
  it.each([[3, 'uses it a lot'], [2, 'uses it some'], [1, 'uses it a little']] as const)('%i of 3', (level, label) => {
    const { container } = renderVh(<Pips level={level} />);
    expect(screen.getByRole('img', { name: label })).toBeInTheDocument();
    expect(container.querySelectorAll('.vh-pips i')).toHaveLength(3);
    expect(container.querySelectorAll('.vh-pips i.on')).toHaveLength(level);
  });

  it('0: not used, a dash', () => {
    const { container } = renderVh(<Pips level={0} />);
    expect(screen.getByRole('img', { name: 'not used' })).toHaveTextContent('—');
    expect(container.querySelectorAll('.vh-pips i')).toHaveLength(0);
  });
});
