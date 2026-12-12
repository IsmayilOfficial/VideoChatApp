import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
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
});
