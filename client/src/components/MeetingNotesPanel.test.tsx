import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { GeneratedMeetingNotes } from '../types/nexora';
import { MeetingNotesPanel } from './MeetingNotesPanel';

const sampleNotes: GeneratedMeetingNotes = {
  overview: 'Team finalized the Q2 launch checklist and assigned release owners.',
  keyDecisions: [
    {
      decision: 'Ship v2.1 release on Thursday morning',
      context: 'Allows full QA cycle on Wednesday afternoon.',
    },
  ],
  actionItems: [
    {
      id: 'act-1',
      task: 'Run WebRTC TURN failover verification',
      owner: 'Jordan',
      priority: 'high',
      dueHint: 'Wednesday',
      completed: false,
    },
    {
      id: 'act-2',
      task: 'Update changelog documentation',
      owner: 'Maya',
      priority: 'low',
      completed: true,
    },
  ],
  topics: ['Release Timing', 'WebRTC Reliability'],
  followUpQuestions: ['Do we need additional TURN capacity for EU region?'],
  generatedAt: 1_700_000_010_000,
  model: 'gemini-helium',
};

describe('MeetingNotesPanel', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', {
      writable: true,
      value: vi.fn(() => 'blob:mock-notes-url'),
    });
    Object.defineProperty(URL, 'revokeObjectURL', {
      writable: true,
      value: vi.fn(),
    });
  });

  it('disables generation when there is no transcript or chat source content', () => {
    render(
      <MeetingNotesPanel
        notes={null}
        loading={false}
        error={null}
        transcriptCount={0}
        chatCount={0}
        sessionTitle="Weekly Sync"
        onGenerate={vi.fn()}
        onToggleActionItem={vi.fn()}
      />
    );

    expect(screen.getByRole('button', { name: /Generate AI Notes/i })).toBeDisabled();
    expect(screen.getByText(/No AI notes generated yet/i)).toBeInTheDocument();
  });

  it('renders executive summary, decisions, action items, and handles toggles & exports', () => {
    const onToggleActionItem = vi.fn();
    const onExported = vi.fn();
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    render(
      <MeetingNotesPanel
        notes={sampleNotes}
        loading={false}
        error={null}
        transcriptCount={6}
        chatCount={2}
        sessionTitle="Release Sync"
        participants={['Jordan', 'Maya']}
        onGenerate={vi.fn()}
        onToggleActionItem={onToggleActionItem}
        onExported={onExported}
      />
    );

    expect(screen.getByText(/Team finalized the Q2 launch checklist/i)).toBeInTheDocument();
    expect(screen.getByText(/Ship v2.1 release on Thursday morning/i)).toBeInTheDocument();
    expect(screen.getByText(/1\/2/)).toBeInTheDocument();

    const firstTaskButton = screen.getByRole('button', {
      name: /Run WebRTC TURN failover verification/i,
    });
    fireEvent.click(firstTaskButton);
    expect(onToggleActionItem).toHaveBeenCalledWith('act-1');

    fireEvent.click(screen.getByRole('button', { name: 'Download meeting notes as MD' }));
    expect(onExported).toHaveBeenCalledWith('md');
    expect(clickSpy).toHaveBeenCalledTimes(1);

    clickSpy.mockRestore();
  });
});
