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

  it('validates unsupported file types and renders safe attachment downloads', () => {
    const origCreateObjectUrl = URL.createObjectURL;
    const origRevokeObjectUrl = URL.revokeObjectURL;
    const createObjectUrlMock = vi.fn().mockReturnValue('blob:nexora-test');
    const revokeObjectUrlMock = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      configurable: true,
      writable: true,
      value: createObjectUrlMock,
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      configurable: true,
      writable: true,
      value: revokeObjectUrlMock,
    });

    try {
      render(
        <RoomChatPanel
          currentUserId="NX-SELF-0001"
          onSendMessage={vi.fn()}
          messages={[
            {
              id: 'att-1',
              roomId: 'abc-def-ghi',
              senderId: 'NX-PEER-0002',
              senderName: 'Taylor',
              text: 'Here is our slide PNG.',
              timestamp: Date.now(),
              attachment: {
                id: 'file-1',
                name: 'roadmap.png',
                mimeType: 'image/png',
                size: 2048,
                dataBase64: 'AQIDBA==',
              },
            },
          ]}
        />
      );

      const fileInput = screen.getByLabelText('Choose file to share');
      const badFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
      fireEvent.change(fileInput, { target: { files: [badFile] } });
      expect(
        screen.getByText(/Supported files: PNG, JPG, WebP, GIF, PDF, TXT, MD, CSV, or JSON\./i)
      ).toBeInTheDocument();

      expect(screen.getByAltText('roadmap.png')).toBeInTheDocument();
      fireEvent.click(screen.getByRole('button', { name: /download roadmap\.png/i }));
      expect(createObjectUrlMock).toHaveBeenCalledTimes(1);
      expect(revokeObjectUrlMock).toHaveBeenCalledWith('blob:nexora-test');
    } finally {
      Object.defineProperty(URL, 'createObjectURL', {
        configurable: true,
        writable: true,
        value: origCreateObjectUrl,
      });
      Object.defineProperty(URL, 'revokeObjectURL', {
        configurable: true,
        writable: true,
        value: origRevokeObjectUrl,
      });
    }
  });
});

