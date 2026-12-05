import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { renderVh } from '../../test/renderVh';

import { ToastCard, type ToastKind } from './Toast';

const kinds: [ToastKind, string, string][] = [
  ['ok', 'status', 'vh-toast--ok'],
  ['top', 'status', 'vh-toast--top'],
  ['info', 'status', 'vh-toast--info'],
  ['switch', 'status', 'vh-toast--switch'],
  ['err', 'alert', 'vh-toast--err'],
];

describe('ToastCard', () => {
  it.each(kinds)('%s: role %s, title, text and its icon', (kind, role, cls) => {
    const { container } = renderVh(<ToastCard kind={kind} title="Stamped" text="Height is on the card." />);
    const toast = screen.getByRole(role);
    expect(toast).toHaveClass('vh-toast', cls);
    expect(toast).toHaveTextContent('Stamped');
    expect(toast).toHaveTextContent('Height is on the card.');
    expect(container.querySelector('.vh-toast__st svg')).not.toBeNull();
  });

  it('a close button when it can be dismissed', async () => {
    const onClose = vi.fn();
    renderVh(<ToastCard kind="switch" title="Now showing Leo" onClose={onClose} />);
    const close = screen.getByRole('button', { name: 'Dismiss' });
    expect(close).toHaveClass('vh-iconbtn');
    await userEvent.click(close);
    expect(onClose).toHaveBeenCalled();
  });

  it('no close button otherwise', () => {
    renderVh(<ToastCard kind="ok" title="Saved" />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
