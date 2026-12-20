import { fireEvent, render } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { useCallKeyboardShortcuts } from './useCallKeyboardShortcuts';

function ShortcutHarness({
  enabled = true,
  handlers,
}: {
  enabled?: boolean;
  handlers: Parameters<typeof useCallKeyboardShortcuts>[1];
}) {
  useCallKeyboardShortcuts(enabled, handlers);
  return (
    <div>
      <input aria-label="chat input" />
      <textarea aria-label="notes" />
    </div>
  );
}

describe('useCallKeyboardShortcuts', () => {
  it('triggers mapped meeting shortcuts when enabled', () => {
    const handlers = {
      onToggleAudio: vi.fn(),
      onToggleVideo: vi.fn(),
      onToggleScreenShare: vi.fn(),
      onToggleHand: vi.fn(),
      onToggleChat: vi.fn(),
      onToggleParticipants: vi.fn(),
      onToggleLayout: vi.fn(),
      onToggleFullscreen: vi.fn(),
      onToggleHelp: vi.fn(),
    };

    render(<ShortcutHarness handlers={handlers} />);

    fireEvent.keyDown(window, { key: 'm' });
    fireEvent.keyDown(window, { key: 'v' });
    fireEvent.keyDown(window, { key: 's' });
    fireEvent.keyDown(window, { key: 'h' });
    fireEvent.keyDown(window, { key: 'c' });
    fireEvent.keyDown(window, { key: 'p' });
    fireEvent.keyDown(window, { key: 'l' });
    fireEvent.keyDown(window, { key: 'f' });
    fireEvent.keyDown(window, { key: '?' });

    expect(handlers.onToggleAudio).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleVideo).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleScreenShare).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleHand).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleChat).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleParticipants).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleLayout).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleFullscreen).toHaveBeenCalledTimes(1);
    expect(handlers.onToggleHelp).toHaveBeenCalledTimes(1);
  });

  it('ignores shortcuts while typing in inputs or holding modifier keys', () => {
    const handlers = {
      onToggleAudio: vi.fn(),
      onToggleChat: vi.fn(),
    };

    const { getByLabelText } = render(<ShortcutHarness handlers={handlers} />);
    const input = getByLabelText('chat input');
    const textarea = getByLabelText('notes');

    fireEvent.keyDown(input, { key: 'm' });
    fireEvent.keyDown(textarea, { key: 'c' });
    fireEvent.keyDown(window, { key: 'c', ctrlKey: true });
    fireEvent.keyDown(window, { key: 'm', metaKey: true });
    fireEvent.keyDown(window, { key: 'm', altKey: true });

    expect(handlers.onToggleAudio).not.toHaveBeenCalled();
    expect(handlers.onToggleChat).not.toHaveBeenCalled();
  });

  it('does not fire when disabled', () => {
    const onToggleAudio = vi.fn();
    render(<ShortcutHarness enabled={false} handlers={{ onToggleAudio }} />);
    fireEvent.keyDown(window, { key: 'm' });
    expect(onToggleAudio).not.toHaveBeenCalled();
  });
});
