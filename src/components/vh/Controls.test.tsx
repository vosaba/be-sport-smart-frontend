import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { SegmentedControl } from './SegmentedControl';
import { Switch } from './Switch';

const genders = [{ value: 'Female', label: 'Girl' }, { value: 'Male', label: 'Boy' }];

describe('SegmentedControl (MUI ToggleButtonGroup)', () => {
  it('marks the chosen option', () => {
    renderVh(<SegmentedControl label="Gender" options={genders} value="Male" onChange={() => {}} />);
    expect(screen.getByRole('group', { name: 'Gender' })).toHaveClass('vh-seg');
    expect(screen.getByRole('button', { name: 'Boy' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('button', { name: 'Girl' })).toHaveAttribute('aria-pressed', 'false');
  });

  it('nothing chosen yet', () => {
    renderVh(<SegmentedControl label="Gender" options={genders} value={null} onChange={() => {}} />);
    for (const b of screen.getAllByRole('button')) expect(b).toHaveAttribute('aria-pressed', 'false');
  });

  it('changes; picking the chosen one again keeps it', async () => {
    const onChange = vi.fn();
    renderVh(<SegmentedControl label="Gender" options={genders} value="Male" onChange={onChange} />);
    await userEvent.click(screen.getByRole('button', { name: 'Girl' }));
    expect(onChange).toHaveBeenCalledWith('Female');
    await userEvent.click(screen.getByRole('button', { name: 'Boy' }));
    expect(onChange).toHaveBeenCalledTimes(1);
  });

  it('disabled', () => {
    renderVh(<SegmentedControl label="Gender" options={genders} value="Male" onChange={() => {}} disabled />);
    for (const b of screen.getAllByRole('button')) expect(b).toBeDisabled();
  });
});

function Controlled() {
  const [on, setOn] = useState(false);
  return <Switch label="Combine Day email" checked={on} onChange={setOn} />;
}

describe('Switch', () => {
  it.each([[false], [true]])('checked=%s', (checked) => {
    renderVh(<Switch label="Time to measure again, in app" checked={checked} onChange={() => {}} />);
    const sw = screen.getByRole('switch', { name: 'Time to measure again, in app' });
    expect(sw).toHaveAttribute('aria-checked', String(checked));
    expect(sw).toHaveClass('vh-tog');
  });

  it('toggles with a click, Space and Enter', async () => {
    renderVh(<Controlled />);
    const sw = screen.getByRole('switch');
    await userEvent.click(sw);
    expect(sw).toHaveAttribute('aria-checked', 'true');
    sw.focus();
    await userEvent.keyboard(' ');
    expect(sw).toHaveAttribute('aria-checked', 'false');
    await userEvent.keyboard('{Enter}');
    expect(sw).toHaveAttribute('aria-checked', 'true');
  });

  it('disabled', async () => {
    const onChange = vi.fn();
    renderVh(<Switch label="x" checked onChange={onChange} disabled />);
    await userEvent.click(screen.getByRole('switch'));
    expect(onChange).not.toHaveBeenCalled();
    expect(screen.getByRole('switch')).toBeDisabled();
  });
});
