import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_USER_AVATAR } from '../constants/avatars';
import { AvatarCustomizerPanel } from './AvatarCustomizerPanel';

describe('AvatarCustomizerPanel', () => {
  it('updates avatar style, gradient, frame halo, and status badge via callbacks', () => {
    const onChangeAvatar = vi.fn();
    const onChangeStatusBadge = vi.fn();
    const onClose = vi.fn();

    render(
      <AvatarCustomizerPanel
        open
        displayName="Alex Rivera"
        avatar={DEFAULT_USER_AVATAR}
        statusBadge="active"
        onChangeAvatar={onChangeAvatar}
        onChangeStatusBadge={onChangeStatusBadge}
        onClose={onClose}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: 'Icon Emblem' }));
    expect(onChangeAvatar).toHaveBeenCalledWith(
      expect.objectContaining({ style: 'badge-icon' })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Select Emerald Studio gradient' }));
    expect(onChangeAvatar).toHaveBeenCalledWith(
      expect.objectContaining({ gradientId: 'emerald-mint' })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Orbital Accent' }));
    expect(onChangeAvatar).toHaveBeenCalledWith(
      expect.objectContaining({ frameRing: 'prism' })
    );

    fireEvent.click(screen.getByRole('button', { name: /Deep Focus/i }));
    expect(onChangeStatusBadge).toHaveBeenCalledWith('focus');

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
