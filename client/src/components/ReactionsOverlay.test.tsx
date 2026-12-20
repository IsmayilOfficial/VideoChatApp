import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReactionsOverlay } from './ReactionsOverlay';

describe('ReactionsOverlay', () => {
  it('renders floating reactions with sender names', () => {
    render(
      <ReactionsOverlay
        reactions={[
          {
            id: 'r1',
            roomId: 'abc-def-ghi',
            senderId: 'NX-AAAA-1111',
            senderName: 'Alex Rivera',
            emoji: '👏',
            timestamp: Date.now(),
            xPercent: 45,
          },
        ]}
      />
    );

    expect(screen.getByText('👏')).toBeInTheDocument();
    expect(screen.getByText('Alex Rivera')).toBeInTheDocument();
  });
});
