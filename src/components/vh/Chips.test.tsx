import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { Badge, type BadgeKind, FilterChip, Tag, type TagVariant } from './Chips';

describe('FilterChip', () => {
  it.each([[false], [true]])('pressed=%s', (pressed) => {
    renderVh(<FilterChip pressed={pressed} icon="star" onClick={() => {}}>Highlight Mia’s sports</FilterChip>);
    const chip = screen.getByRole('button', { name: 'Highlight Mia’s sports' });
    expect(chip).toHaveAttribute('aria-pressed', String(pressed));
    expect(chip).toHaveClass('vh-fchip', 'vh-hit');
    if (pressed) expect(chip).toHaveClass('vh-fchip--on');
    else expect(chip).not.toHaveClass('vh-fchip--on');
  });

  it('toggles', async () => {
    const onClick = vi.fn();
    renderVh(<FilterChip pressed={false} onClick={onClick}>Show positions</FilterChip>);
    await userEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalled();
  });
});

const badges: [BadgeKind, string, string][] = [
  ['home', 'Home', 'vh-badge--home'],
  ['facility', 'At a facility', 'vh-badge--facility'],
  ['booked', 'Requested', 'vh-badge--booked'],
  ['measured', 'Measured', 'vh-badge--measured'],
  ['skipped', 'Not sure', 'vh-badge--skipped'],
  ['dnt', 'Didn’t test', 'vh-badge--skipped'],
];

describe('Badge', () => {
  it.each(badges)('%s: "%s" with its icon', (kind, text, cls) => {
    const { container } = renderVh(<Badge kind={kind} />);
    const b = container.querySelector('.vh-badge') as HTMLElement;
    expect(b).toHaveClass(cls);
    expect(b).toHaveTextContent(text);
    expect(b.querySelector('svg')).not.toBeNull();
  });

  it('custom text', () => {
    renderVh(<Badge kind="booked">Requested 5 Dec</Badge>);
    expect(screen.getByText('Requested 5 Dec')).toBeInTheDocument();
  });
});

const tags: [TagVariant, string][] = [
  ['default', 'Placeholder text'], ['est', 'Estimate'], ['new', 'New'], ['gold', 'Combine Day'], ['green', 'Saved'],
];

describe('Tag', () => {
  it.each(tags)('%s', (variant, text) => {
    const { container } = renderVh(<Tag variant={variant}>{text}</Tag>);
    const t = container.querySelector('.vh-tag') as HTMLElement;
    expect(t).toHaveTextContent(text);
    if (variant !== 'default') expect(t).toHaveClass(`vh-tag--${variant}`);
  });

  it('plays: with the athlete colour dot', () => {
    const { container } = renderVh(<Tag variant="plays" colour="red">Plays volleyball</Tag>);
    const t = container.querySelector('.vh-tag--plays') as HTMLElement;
    expect(t).toHaveTextContent('Plays volleyball');
    expect(t.style.getPropertyValue('--kc')).toBe('var(--athlete-red)');
    expect(t.querySelector('i')).toHaveAttribute('aria-hidden', 'true');
  });
});
