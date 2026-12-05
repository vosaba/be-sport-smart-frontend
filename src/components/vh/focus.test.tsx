// Keyboard: every interactive core component is reachable with Tab, in reading order. (That the focus ring is
// drawn is checked in the browser by e2e/vh-components.spec.ts, since jsdom does not apply CSS.)
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { AthleteAvatarButton, AthleteTab } from './Athlete';
import { BottomSheetPanel } from './BottomSheet';
import { FilterChip } from './Chips';
import { SegmentedControl } from './SegmentedControl';
import { Switch } from './Switch';
import { ToastCard } from './Toast';

describe('keyboard reach', () => {
  it('Tab visits each control once, in order', async () => {
    renderVh(
      <>
        <AthleteTab name="Leo" age={14} colour="blue" />
        <AthleteAvatarButton name="Mia" colour="red" onClick={() => {}} />
        <FilterChip pressed={false} onClick={() => {}}>Show positions</FilterChip>
        <SegmentedControl label="Gender" options={[{ value: 'F', label: 'Girl' }, { value: 'M', label: 'Boy' }]} value="F" onChange={() => {}} />
        <Switch label="Email" checked={false} onChange={() => {}} />
        <ToastCard kind="switch" title="Now showing Leo" onClose={() => {}} />
        <BottomSheetPanel title="Sheet" onClose={() => {}}>x</BottomSheetPanel>
      </>);
    const expected = [
      screen.getByRole('button', { name: 'Leo, 14' }),
      screen.getByRole('button', { name: 'Switch to Mia' }),
      screen.getByRole('button', { name: 'Show positions' }),
      screen.getByRole('button', { name: 'Girl' }),
      screen.getByRole('button', { name: 'Boy' }),
      screen.getByRole('switch', { name: 'Email' }),
      screen.getByRole('button', { name: 'Dismiss' }),
      screen.getByRole('button', { name: 'Close' }),
    ];
    for (const el of expected) {
      await userEvent.tab();
      expect(document.activeElement).toBe(el);
    }
  });
});
