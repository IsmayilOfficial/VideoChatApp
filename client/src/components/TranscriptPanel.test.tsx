import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { TranscriptEntry } from '../types/nexora';
import { TranscriptPanel } from './TranscriptPanel';

const mockEntries: TranscriptEntry[] = [
  {
    id: 't1',
    roomId: 'room-1',
    senderId: 'NX-SELF-0001',
    senderName: 'Jordan',
    text: 'Can everyone hear my microphone clearly?',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_000_000,
  },
  {
    id: 't2',
    roomId: 'room-1',
    senderId: 'NX-PEER-0002',
    senderName: 'Maya',
    text: 'Loud and clear. Let us deploy the release.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_004_000,
  },
];

describe('TranscriptPanel', () => {
  beforeEach(() => {
    // jsdom lacks scrollIntoView and createObjectURL
    Element.prototype.scrollIntoView = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', {
      writable: true,
      value: vi.fn(() => 'blob:mock-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      writable: true,
      value: vi.fn(),
    });
  });

  it('shows unsupported browser notice while still displaying remote captions', () => {
    render(
      <TranscriptPanel
        entries={mockEntries}
        currentUserId="NX-SELF-0001"
        sessionTitle="Design Review"
        supported={false}
        enabled={false}
        listening={false}
        audioEnabled
        language="en-US"
        onToggleTranscription={vi.fn()}
        onChangeLanguage={vi.fn()}
        onClearEntries={vi.fn()}
      />
    );

    expect(
      screen.getByText(/Speech recognition requires Chrome, Edge, or Safari/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Start Captions/i })).toBeDisabled();
    expect(screen.getByText(/Loud and clear/i)).toBeInTheDocument();
  });

  it('filters transcript by search query and highlights matches', () => {
    render(
      <TranscriptPanel
        entries={mockEntries}
        currentUserId="NX-SELF-0001"
        sessionTitle="Design Review"
        supported
        enabled
        listening
        audioEnabled
        language="en-US"
        onToggleTranscription={vi.fn()}
        onChangeLanguage={vi.fn()}
        onClearEntries={vi.fn()}
      />
    );

    const search = screen.getByRole('searchbox', { name: 'Search transcript' });
    fireEvent.change(search, { target: { value: 'deploy' } });

    expect(screen.getByText('1 match')).toBeInTheDocument();
    expect(screen.queryByText(/microphone clearly/i)).not.toBeInTheDocument();
    expect(screen.getByText('deploy').tagName).toBe('MARK');
  });

  it('filters by speaker and triggers export callbacks', () => {
    const onExported = vi.fn();
    const onClearEntries = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <TranscriptPanel
        entries={mockEntries}
        currentUserId="NX-SELF-0001"
        sessionTitle="Design Review"
        supported
        enabled={false}
        listening={false}
        audioEnabled
        language="en-US"
        onToggleTranscription={vi.fn()}
        onChangeLanguage={vi.fn()}
        onClearEntries={onClearEntries}
        onExported={onExported}
      />
    );

    fireEvent.change(screen.getByRole('combobox', { name: 'Filter by speaker' }), {
      target: { value: 'NX-PEER-0002' },
    });
    expect(screen.getByText('1 match')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Export transcript as MD' }));
    expect(onExported).toHaveBeenCalledWith('md');
    expect(clickSpy).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: 'Clear transcript view' }));
    expect(onClearEntries).toHaveBeenCalledTimes(1);

    clickSpy.mockRestore();
  });

  it('shows empty state and disables exports when log is empty', () => {
    render(
      <TranscriptPanel
        entries={[]}
        currentUserId="NX-SELF-0001"
        sessionTitle="Design Review"
        supported
        enabled={false}
        listening={false}
        audioEnabled
        language="en-US"
        onToggleTranscription={vi.fn()}
        onChangeLanguage={vi.fn()}
        onClearEntries={vi.fn()}
      />
    );

    expect(screen.getByText('No transcript entries yet')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Export transcript as TXT' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Export transcript as SRT' })).toBeDisabled();
  });
});
