import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { BottomSheet, BottomSheetPanel } from './BottomSheet';

describe('BottomSheet', () => {
  it('open: a named dialog with the grab handle, body and footer', () => {
    renderVh(
      <BottomSheet open onClose={() => {}} title="Height" footer={<button type="button">Stamp it</button>}>
        Stand tall against the wall.
      </BottomSheet>);
    const dialog = screen.getByRole('dialog', { name: 'Height' });
    expect(dialog).toHaveTextContent('Stand tall against the wall.');
    expect(dialog.querySelector('.vh-sheet__grab')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Stamp it' })).toBeInTheDocument();
  });

  it('closed: nothing on screen', () => {
    renderVh(<BottomSheet open={false} onClose={() => {}} title="Height">x</BottomSheet>);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('closes with its close button (44 px hit area) and with Escape', async () => {
    const onClose = vi.fn();
    renderVh(<BottomSheet open onClose={onClose} title="Height">x</BottomSheet>);
    const close = screen.getByRole('button', { name: 'Close' });
    expect(close).toHaveClass('vh-iconbtn');
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalledTimes(1);
    await userEvent.keyboard('{Escape}');
    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(2));
  });

  it('moves focus into the sheet', async () => {
    renderVh(<BottomSheet open onClose={() => {}} title="Height">x</BottomSheet>);
    await waitFor(() => expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true));
  });

  it('the panel alone (no modal), for inline use', () => {
    renderVh(<BottomSheetPanel title="Switch athlete">list</BottomSheetPanel>);
    expect(screen.getByRole('region', { name: 'Switch athlete' })).toHaveClass('vh-sheet');
    expect(screen.queryByRole('dialog')).toBeNull();
  });
  it('bare: the caller draws the sheet; the title names the dialog', () => {
    renderVh(<BottomSheet open bare onClose={() => {}} title="Entry slip: Mia, Height" paperClassName="x-slip"><p>slip</p></BottomSheet>);
    const dialog = screen.getByRole('dialog', { name: 'Entry slip: Mia, Height' });
    expect(dialog).toHaveClass('vh-sheet-paper', 'x-slip');
    expect(dialog.querySelector('.vh-sheet__head')).toBeNull();
    expect(dialog).toHaveTextContent('slip');
  });
});
