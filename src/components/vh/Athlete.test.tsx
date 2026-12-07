import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderVh } from '../../test/renderVh';
import { athleteColourNames } from '../../theme/vh/tokens';

import { AthleteAvatar, AthleteAvatarButton, AthleteDot, AthleteTab } from './Athlete';

describe('AthleteDot', () => {
  it.each(athleteColourNames.map((c) => [c]))('%s: takes the athlete colour token', (c) => {
    const { container } = renderVh(<AthleteDot colour={c} />);
    const dot = container.querySelector('.vh-kdot') as HTMLElement;
    expect(dot.style.getPropertyValue('--kc')).toBe(`var(--athlete-${c})`);
    expect(dot).toHaveAttribute('aria-hidden', 'true');
  });

  it('can carry a label when no name is beside it', () => {
    renderVh(<AthleteDot colour="red" label="Mia" />);
    expect(screen.getByRole('img', { name: 'Mia' })).toBeInTheDocument();
  });
});

describe('AthleteAvatar', () => {
  it('shows the initial on the athlete colour, hidden from screen readers (the name is beside it)', () => {
    const { container } = renderVh(<AthleteAvatar name="mia" colour="red" />);
    const av = container.querySelector('.vh-av') as HTMLElement;
    expect(av).toHaveTextContent(/^M$/);
    expect(av).toHaveAttribute('aria-hidden', 'true');
    expect(av.style.getPropertyValue('--kc')).toBe('var(--athlete-red)');
  });

  it.each([['sm'], ['md'], ['lg'], ['xl']] as const)('size %s', (size) => {
    const { container } = renderVh(<AthleteAvatar name="Leo" colour="blue" size={size} />);
    expect(container.querySelector('.vh-av')).toHaveClass(`vh-av--${size}`);
  });

  it('uses the first letter, even for an accented or emoji-led name', () => {
    const { container, rerender } = renderVh(<AthleteAvatar name="Éva" colour="teal" />);
    expect(container.querySelector('.vh-av')).toHaveTextContent('É');
    rerender(<AthleteAvatar name="  zoë" colour="teal" />);
    expect(container.querySelector('.vh-av')).toHaveTextContent('Z');
  });

  it('labelled when it stands alone', () => {
    renderVh(<AthleteAvatar name="Ava" colour="green" label="Ava" />);
    expect(screen.getByRole('img', { name: 'Ava' })).toHaveTextContent('A');
  });
});

describe('AthleteAvatarButton', () => {
  it('switches to the athlete, with a 44 px hit area around the drawn avatar', async () => {
    const onClick = vi.fn();
    renderVh(<AthleteAvatarButton name="Leo" colour="blue" onClick={onClick} />);
    const b = screen.getByRole('button', { name: 'Switch to Leo' });
    expect(b).toHaveClass('vh-hit');
    await userEvent.click(b);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

describe('AthleteTab', () => {
  it('not raised: name and age, avatar, not current', () => {
    renderVh(<AthleteTab name="Leo" age={14} colour="blue" />);
    const tab = screen.getByRole('button', { name: 'Leo, 14' });
    expect(tab).toHaveClass('vh-atab');
    expect(tab).not.toHaveClass('vh-atab--on');
    expect(tab).not.toHaveAttribute('aria-current');
    expect(tab.style.getPropertyValue('--kc')).toBe('var(--athlete-blue)');
  });

  it('raised: filled with the athlete colour and marked current', () => {
    renderVh(<AthleteTab name="Mia" age={11} colour="red" active />);
    const tab = screen.getByRole('button', { name: 'Mia, 11' });
    expect(tab).toHaveClass('vh-atab--on');
    expect(tab).toHaveAttribute('aria-current', 'page');
  });

  it('a link when given an address', () => {
    renderVh(<AthleteTab name="Ava" colour="green" href="/scorecard?a=1" />);
    expect(screen.getByRole('link', { name: 'Ava' })).toHaveAttribute('href', '/scorecard?a=1');
  });

  it('clicks through', async () => {
    const onClick = vi.fn();
    renderVh(<AthleteTab name="Ava" age={9} colour="green" onClick={onClick} />);
    await userEvent.click(screen.getByRole('button', { name: 'Ava, 9' }));
    expect(onClick).toHaveBeenCalled();
  });
});
