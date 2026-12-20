import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { KeyboardShortcutsModal } from './KeyboardShortcutsModal';

describe('KeyboardShortcutsModal', () => {
  const shortcuts = [
    { keys: 'M', label: 'Mute / unmute microphone' },
    { keys: 'H', label: 'Raise / lower hand' },
  ];

  it('does not render when closed', () => {
    render(<KeyboardShortcutsModal open={false} onClose={vi.fn()} shortcuts={shortcuts} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders shortcut entries and closes on Escape', () => {
    const onClose = vi.fn();
    render(<KeyboardShortcutsModal open onClose={onClose} shortcuts={shortcuts} />);

    expect(screen.getByText('Mute / unmute microphone')).toBeInTheDocument();
    expect(screen.getByText('M')).toBeInTheDocument();
    expect(screen.getByText('H')).toBeInTheDocument();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
