import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { RoomPollsPanel } from './RoomPollsPanel';

describe('RoomPollsPanel', () => {
  it('renders empty state and creates a new poll with question and choices', () => {
    const onCreatePoll = vi.fn();
    render(
      <RoomPollsPanel
        polls={[]}
        currentUserId="NX-HOST-0001"
        isHost
        onCreatePoll={onCreatePoll}
        onVote={vi.fn()}
        onClosePoll={vi.fn()}
      />
    );

    expect(screen.getByText('No polls yet')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /new poll/i }));
    fireEvent.change(screen.getByLabelText('Question'), {
      target: { value: 'Best standup slot?' },
    });
    fireEvent.change(screen.getByLabelText('Option 1'), {
      target: { value: '09:30 AM' },
    });
    fireEvent.change(screen.getByLabelText('Option 2'), {
      target: { value: '10:00 AM' },
    });

    fireEvent.click(screen.getByRole('button', { name: /launch poll/i }));

    expect(onCreatePoll).toHaveBeenCalledWith({
      question: 'Best standup slot?',
      options: ['09:30 AM', '10:00 AM'],
      allowMultiple: false,
    });
  });

  it('displays live vote percentages and allows voting and closing', () => {
    const onVote = vi.fn();
    const onClosePoll = vi.fn();
    render(
      <RoomPollsPanel
        currentUserId="NX-USER-0002"
        isHost={false}
        onCreatePoll={vi.fn()}
        onVote={onVote}
        onClosePoll={onClosePoll}
        polls={[
          {
            id: 'poll-1',
            roomId: 'abc-def-ghi',
            createdBy: 'NX-USER-0002',
            createdByName: 'Alex',
            question: 'Approve Q3 roadmap?',
            allowMultiple: false,
            closed: false,
            createdAt: Date.now(),
            options: [
              { id: 'opt-1', text: 'Approve', voterIds: ['NX-USER-0002', 'NX-PEER-0003'] },
              { id: 'opt-2', text: 'Revise', voterIds: ['NX-PEER-0004'] },
            ],
          },
        ]}
      />
    );

    expect(screen.getByText('Approve Q3 roadmap?')).toBeInTheDocument();
    expect(screen.getByText('3 votes')).toBeInTheDocument();
    expect(screen.getByText('2 (67%)')).toBeInTheDocument();
    expect(screen.getByText('1 (33%)')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /revise/i }));
    expect(onVote).toHaveBeenCalledWith('poll-1', 'opt-2');

    fireEvent.click(screen.getByRole('button', { name: /end poll/i }));
    expect(onClosePoll).toHaveBeenCalledWith('poll-1');
  });
});
