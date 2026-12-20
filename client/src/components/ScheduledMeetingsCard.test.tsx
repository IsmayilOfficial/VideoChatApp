import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { ScheduledMeeting } from '../types/nexora';
import { ScheduledMeetingsCard } from './ScheduledMeetingsCard';

const sampleMeetings: ScheduledMeeting[] = [
  {
    id: 'sched-1',
    roomCode: 'eng-sync-901',
    title: 'Weekly Engineering Review',
    scheduledFor: Date.now() + 20 * 60_000,
    waitingRoomEnabled: true,
    passcode: '4242',
    createdAt: Date.now(),
  },
];

describe('ScheduledMeetingsCard', () => {
  it('renders scheduled meeting details and triggers launch and delete callbacks', () => {
    const onLaunch = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn();

    render(
      <ScheduledMeetingsCard
        meetings={sampleMeetings}
        onCreate={vi.fn()}
        onLaunch={onLaunch}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText('Weekly Engineering Review')).toBeInTheDocument();
    expect(screen.getByText('eng-sync-901')).toBeInTheDocument();
    expect(screen.getByText('Waiting room')).toBeInTheDocument();
    expect(screen.getByText('Passcode')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(onLaunch).toHaveBeenCalledWith(sampleMeetings[0]);

    fireEvent.click(
      screen.getByRole('button', { name: 'Delete scheduled meeting Weekly Engineering Review' })
    );
    expect(onDelete).toHaveBeenCalledWith('sched-1');
  });

  it('creates a new scheduled meeting from the form', () => {
    const onCreate = vi.fn();

    render(
      <ScheduledMeetingsCard
        meetings={[]}
        onCreate={onCreate}
        onLaunch={vi.fn().mockResolvedValue(undefined)}
        onDelete={vi.fn()}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Schedule Meeting/i }));
    fireEvent.change(screen.getByLabelText('Meeting Title'), {
      target: { value: 'Design Critique' },
    });
    fireEvent.change(screen.getByLabelText(/Date & Time/i), {
      target: { value: '2026-12-25T10:30' },
    });
    fireEvent.click(screen.getByLabelText('Enable Waiting Room'));
    fireEvent.click(screen.getByRole('button', { name: /Save Schedule/i }));

    expect(onCreate).toHaveBeenCalledTimes(1);
    expect(onCreate).toHaveBeenCalledWith(
      expect.objectContaining({
        title: 'Design Critique',
        waitingRoomEnabled: true,
      })
    );
  });
});
