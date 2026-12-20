import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VideoTile } from './VideoTile';

describe('VideoTile', () => {
  it('renders camera-off placeholder and participant label when stream is null', () => {
    render(
      <VideoTile
        stream={null}
        name="Jordan Lee"
        isLocal
        audioEnabled={false}
        videoEnabled={false}
      />
    );

    expect(screen.getByText('JL')).toBeInTheDocument();
    expect(screen.getByText('Jordan Lee')).toBeInTheDocument();
    expect(screen.getByText('· You')).toBeInTheDocument();
    expect(screen.getByText('Camera off')).toBeInTheDocument();
  });

  it('shows host indicator when participant is host', () => {
    render(<VideoTile stream={null} name="Morgan Chen" isHost />);
    expect(screen.getByText('· Host')).toBeInTheDocument();
  });

  it('renders raised hand badge and triggers pin toggle', () => {
    const onTogglePin = vi.fn();
    render(
      <VideoTile
        stream={null}
        name="Taylor Kim"
        handRaised
        pinned={false}
        onTogglePin={onTogglePin}
      />
    );

    expect(screen.getByLabelText('Taylor Kim raised hand')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Pin Taylor Kim' }));
    expect(onTogglePin).toHaveBeenCalledTimes(1);
  });

  it('renders Speaking indicator when activeSpeaker is true and audio is enabled', () => {
    const { container, rerender } = render(
      <VideoTile stream={null} name="Riley Park" activeSpeaker audioEnabled />
    );

    expect(screen.getByText('Speaking')).toBeInTheDocument();
    expect(container.querySelector('[data-active-speaker="true"]')).toBeInTheDocument();

    rerender(<VideoTile stream={null} name="Riley Park" activeSpeaker audioEnabled={false} />);
    expect(screen.queryByText('Speaking')).not.toBeInTheDocument();
    expect(container.querySelector('[data-active-speaker="true"]')).not.toBeInTheDocument();
  });

  it('renders custom avatar gradient, icon emblem, and animated status badge when video is off', () => {
    const { container } = render(
      <VideoTile
        stream={null}
        name="Devon Brooks"
        videoEnabled={false}
        audioEnabled
        statusBadge="brb"
        avatar={{
          style: 'badge-icon',
          gradientId: 'amber-solar',
          iconId: 'flame',
          frameRing: 'pulse',
          customImageUrl: null,
        }}
      />
    );

    expect(screen.getByText('Be Right Back')).toBeInTheDocument();
    expect(container.querySelector('[data-status-badge="brb"]')).toBeInTheDocument();
    const avatarEl = container.querySelector('[data-avatar-style]');
    expect(avatarEl).toHaveAttribute('data-avatar-style', 'badge-icon');
    expect(avatarEl).toHaveAttribute('data-avatar-gradient', 'amber-solar');
  });
});
