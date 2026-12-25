import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { MeetingMoreDrawer, MeetingMoreDrawerProps } from './MeetingMoreDrawer';

function buildProps(overrides: Partial<MeetingMoreDrawerProps> = {}): MeetingMoreDrawerProps {
  return {
    open: true,
    onClose: vi.fn(),
    copilotOpen: false,
    notesOpen: false,
    whiteboardOpen: false,
    whiteboardCount: 0,
    unreadBoardUpdates: false,
    pollsOpen: false,
    pollsBadgeCount: 0,
    agendaOpen: false,
    recorderSupported: true,
    isRecording: false,
    recordingElapsedSec: 0,
    noiseSuppressionActive: true,
    noiseSuppressionMode: 'balanced',
    effectActive: false,
    hasCustomRoomTheme: false,
    pipOpen: false,
    breakoutOpen: false,
    layoutMode: 'gallery',
    isFullscreen: false,
    onToggleCopilot: vi.fn(),
    onToggleNotes: vi.fn(),
    onToggleWhiteboard: vi.fn(),
    onTogglePolls: vi.fn(),
    onToggleAgenda: vi.fn(),
    onToggleRecording: vi.fn(),
    onOpenCloudRecordings: vi.fn(),
    onToggleNoiseSuppression: vi.fn(),
    onOpenEffects: vi.fn(),
    onOpenTheme: vi.fn(),
    onOpenAvatar: vi.fn(),
    onOpenDevices: vi.fn(),
    onOpenBreakouts: vi.fn(),
    onTogglePipTile: vi.fn(),
    onToggleBrowserPip: vi.fn(),
    onToggleLayout: vi.fn(),
    onOpenShortcuts: vi.fn(),
    onToggleFullscreen: vi.fn(),
    ...overrides,
  };
}

describe('MeetingMoreDrawer', () => {
  it('renders nothing when closed', () => {
    const { container } = render(<MeetingMoreDrawer {...buildProps({ open: false })} />);
    expect(container.firstChild).toBeNull();
  });

  it('displays grouped secondary tools, active badges, and live recording timer', () => {
    render(
      <MeetingMoreDrawer
        {...buildProps({
          isRecording: true,
          recordingElapsedSec: 65,
          whiteboardCount: 4,
          pollsBadgeCount: 2,
          effectActive: true,
        })}
      />
    );

    expect(screen.getByRole('menu', { name: 'More meeting tools' })).toBeInTheDocument();
    expect(screen.getByRole('menuitem', { name: /Stop Recording/i })).toBeInTheDocument();
    expect(screen.getByText('01:05')).toBeInTheDocument();
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();
    expect(screen.getByText('On')).toBeInTheDocument();
  });

  it('triggers tool callbacks and closes drawer on selection or Escape', () => {
    const props = buildProps();
    render(<MeetingMoreDrawer {...props} />);

    fireEvent.click(screen.getByRole('menuitem', { name: /AI Co-Pilot/i }));
    expect(props.onToggleCopilot).toHaveBeenCalledTimes(1);
    expect(props.onClose).toHaveBeenCalledTimes(1);

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(props.onClose).toHaveBeenCalledTimes(2);
  });
});
