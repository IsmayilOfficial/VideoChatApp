import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RoomChatPanel } from './RoomChatPanel';

describe('RoomChatPanel', () => {
  it('renders empty state and submits trimmed messages', () => {
    const onSend = vi.fn();
    render(<RoomChatPanel messages={[]} currentUserId="NX-AAA1-BBB2" onSendMessage={onSend} />);

    expect(screen.getByText('No messages yet')).toBeInTheDocument();

    const input = screen.getByPlaceholderText('Message everyone...');
    fireEvent.change(input, { target: { value: '  Hello team!  ' } });
    fireEvent.submit(input.closest('form')!);

    expect(onSend).toHaveBeenCalledWith('Hello team!');
    expect((input as HTMLInputElement).value).toBe('');
  });

  it('renders incoming and self messages with sender identification', () => {
    render(
      <RoomChatPanel
        currentUserId="NX-SELF-0001"
        onSendMessage={vi.fn()}
        messages={[
          {
            id: '1',
            roomId: 'abc-def-ghi',
            senderId: 'NX-PEER-0002',
            senderName: 'Taylor',
            text: 'Audio is crystal clear.',
            timestamp: Date.now(),
          },
          {
            id: '2',
            roomId: 'abc-def-ghi',
            senderId: 'NX-SELF-0001',
            senderName: 'Alex',
            text: 'Great, starting screen share.',
            timestamp: Date.now(),
          },
        ]}
      />
    );

    expect(screen.getByText('Taylor')).toBeInTheDocument();
    expect(screen.getByText('You')).toBeInTheDocument();
    expect(screen.getByText('Audio is crystal clear.')).toBeInTheDocument();
    expect(screen.getByText('Great, starting screen share.')).toBeInTheDocument();
  });
});
