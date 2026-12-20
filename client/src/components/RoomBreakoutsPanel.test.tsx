import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RoomBreakoutsPanel } from './RoomBreakoutsPanel';
import { BreakoutRoom, RoomParticipant } from '../types/nexora';

const participants: RoomParticipant[] = [
  {
    userId: 'host-1',
    displayName: 'Host Maya',
    socketId: 'sock-host-1',
    joinedAt: 1000,
    isHost: true,
    mediaState: { audioEnabled: true, videoEnabled: true, screenSharing: false },
    breakoutRoomId: null,
  },
  {
    userId: 'guest-1',
    displayName: 'Guest Liam',
    socketId: 'sock-guest-1',
    joinedAt: 1001,
    isHost: false,
    mediaState: { audioEnabled: true, videoEnabled: true, screenSharing: false },
    breakoutRoomId: 'br-1',
  },
  {
    userId: 'guest-2',
    displayName: 'Guest Noah',
    socketId: 'sock-guest-2',
    joinedAt: 1002,
    isHost: false,
    mediaState: { audioEnabled: true, videoEnabled: true, screenSharing: false },
    breakoutRoomId: 'br-2',
  },
];

const breakoutRooms: BreakoutRoom[] = [
  { id: 'br-1', name: 'Alpha Pod', assignedUserIds: ['guest-1'] },
  { id: 'br-2', name: 'Beta Pod', assignedUserIds: ['guest-2'] },
];

describe('RoomBreakoutsPanel', () => {
  it('supports host auto-assign, adding rooms, opening breakouts, manual move, and broadcast', () => {
    const onConfigureRooms = vi.fn();
    const onToggleBreakouts = vi.fn();
    const onMoveParticipant = vi.fn();
    const onBroadcast = vi.fn();
    const onClose = vi.fn();

    render(
      <RoomBreakoutsPanel
        open
        isHost
        currentUserId="host-1"
        breakoutOpen={false}
        breakoutRooms={breakoutRooms}
        participants={participants}
        onConfigureRooms={onConfigureRooms}
        onToggleBreakouts={onToggleBreakouts}
        onMoveParticipant={onMoveParticipant}
        onBroadcast={onBroadcast}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Auto-Assign' }));
    expect(onConfigureRooms).toHaveBeenCalledWith(
      [
        { id: 'br-1', name: 'Alpha Pod', assignedUserIds: [] },
        { id: 'br-2', name: 'Beta Pod', assignedUserIds: [] },
      ],
      true
    );

    fireEvent.click(screen.getByRole('button', { name: /Add Room/i }));
    expect(onConfigureRooms).toHaveBeenCalledTimes(2);
    expect(onConfigureRooms.mock.calls[1][0]).toHaveLength(3);

    fireEvent.change(screen.getByLabelText('Move Guest Liam to room'), {
      target: { value: 'br-2' },
    });
    expect(onMoveParticipant).toHaveBeenCalledWith('guest-1', 'br-2');

    fireEvent.click(screen.getByRole('button', { name: 'Open Breakouts' }));
    expect(onToggleBreakouts).toHaveBeenCalledWith(true);

    fireEvent.change(screen.getByLabelText('Broadcast Message to All Rooms'), {
      target: { value: '1 minute remaining!' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Broadcast' }));
    expect(onBroadcast).toHaveBeenCalledWith('1 minute remaining!');
  });

  it('shows active breakout assignment and Return to Main Stage action for participants', () => {
    const onMoveParticipant = vi.fn();

    render(
      <RoomBreakoutsPanel
        open
        isHost={false}
        currentUserId="guest-1"
        breakoutOpen
        breakoutRooms={breakoutRooms}
        participants={participants}
        onConfigureRooms={vi.fn()}
        onToggleBreakouts={vi.fn()}
        onMoveParticipant={onMoveParticipant}
        onBroadcast={vi.fn()}
        onClose={vi.fn()}
      />
    );

    expect(screen.getByText(/Currently in: Alpha Pod/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Return to Main Stage' }));
    expect(onMoveParticipant).toHaveBeenCalledWith('guest-1', null);
  });
});
