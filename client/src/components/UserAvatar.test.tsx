import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AnimatedStatusBadge, UserAvatar } from './UserAvatar';

describe('UserAvatar', () => {
  it('renders initials with configured gradient style', () => {
    const { container } = render(
      <UserAvatar
        name="Elena Vance"
        avatar={{
          style: 'initials',
          gradientId: 'cyan-ocean',
          iconId: 'sparkles',
          frameRing: 'aurora',
          customImageUrl: null,
        }}
      />
    );

    expect(screen.getByText('EV')).toBeInTheDocument();
    const root = container.querySelector('[data-avatar-style]');
    expect(root).toHaveAttribute('data-avatar-style', 'initials');
    expect(root).toHaveAttribute('data-avatar-gradient', 'cyan-ocean');
  });

  it('renders icon emblem when badge-icon style is selected', () => {
    const { container } = render(
      <UserAvatar
        name="Marcus Cole"
        avatar={{
          style: 'badge-icon',
          gradientId: 'emerald-mint',
          iconId: 'headphones',
          frameRing: 'pulse',
          customImageUrl: null,
        }}
      />
    );

    const root = container.querySelector('[data-avatar-style]');
    expect(root).toHaveAttribute('data-avatar-style', 'badge-icon');
    expect(screen.queryByText('MC')).not.toBeInTheDocument();
    expect(container.querySelector('svg')).toBeInTheDocument();
  });

  it('renders custom image and falls back to initials if image errors', () => {
    const samplePng =
      'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    render(
      <UserAvatar
        name="Aria Chen"
        avatar={{
          style: 'custom',
          gradientId: 'indigo-violet',
          iconId: 'sparkles',
          frameRing: 'prism',
          customImageUrl: samplePng,
        }}
      />
    );

    const img = screen.getByRole('img', { name: 'Aria Chen avatar' });
    expect(img).toHaveAttribute('referrerPolicy', 'no-referrer');
    fireEvent.error(img);
    expect(screen.getByText('AC')).toBeInTheDocument();
  });
});

describe('AnimatedStatusBadge', () => {
  it('prioritizes speaking, hand raised, and custom statuses cleanly', () => {
    const { container, rerender } = render(
      <AnimatedStatusBadge statusBadge="brb" audioEnabled />
    );

    expect(screen.getByText('Be Right Back')).toBeInTheDocument();
    expect(container.querySelector('[data-status-badge="brb"]')).toBeInTheDocument();

    rerender(<AnimatedStatusBadge statusBadge="focus" audioEnabled />);
    expect(screen.getByText('Deep Focus')).toBeInTheDocument();

    rerender(<AnimatedStatusBadge statusBadge="listening" audioEnabled />);
    expect(screen.getByText('Listen Only')).toBeInTheDocument();

    rerender(<AnimatedStatusBadge statusBadge="active" audioEnabled={false} />);
    expect(screen.getByText('Mic Muted')).toBeInTheDocument();

    rerender(<AnimatedStatusBadge statusBadge="focus" handRaised audioEnabled />);
    expect(screen.getByText('Hand Raised')).toBeInTheDocument();

    rerender(<AnimatedStatusBadge statusBadge="focus" activeSpeaker audioEnabled />);
    expect(screen.getByText('Speaking')).toBeInTheDocument();
  });
});
