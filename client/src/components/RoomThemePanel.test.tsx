import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_ROOM_THEME } from '../constants/roomThemes';
import { RoomThemePanel } from './RoomThemePanel';

describe('RoomThemePanel', () => {
  it('allows selecting accent gradients, custom colors, wallpaper presets, dimmer, and blur', () => {
    const onChangeTheme = vi.fn();
    const onClose = vi.fn();

    render(
      <RoomThemePanel
        open
        theme={DEFAULT_ROOM_THEME}
        onChangeTheme={onChangeTheme}
        onClose={onClose}
      />
    );

    expect(screen.getByText('Room Theme Customizer')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /emerald studio/i }));
    expect(onChangeTheme).toHaveBeenLastCalledWith(
      expect.objectContaining({
        accentId: 'emerald-studio',
        customStartColor: '#059669',
        customEndColor: '#10B981',
      })
    );

    fireEvent.change(screen.getByLabelText('Custom gradient start color'), {
      target: { value: '#ff3366' },
    });
    expect(onChangeTheme).toHaveBeenLastCalledWith(
      expect.objectContaining({
        accentId: 'custom',
        customStartColor: '#FF3366',
      })
    );

    fireEvent.click(screen.getByRole('button', { name: /aurora horizon/i }));
    expect(onChangeTheme).toHaveBeenLastCalledWith(
      expect.objectContaining({
        wallpaperId: 'aurora-horizon',
      })
    );

    fireEvent.change(screen.getByLabelText('Backdrop dimmer'), {
      target: { value: '50' },
    });
    expect(onChangeTheme).toHaveBeenLastCalledWith(
      expect.objectContaining({
        backdropDimPct: 50,
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Frosted' }));
    expect(onChangeTheme).toHaveBeenLastCalledWith(
      expect.objectContaining({
        backdropBlurPx: 18,
      })
    );

    fireEvent.click(screen.getByRole('button', { name: 'Done' }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('rejects unsupported wallpaper uploads and resets theme to defaults', () => {
    const onChangeTheme = vi.fn();

    render(
      <RoomThemePanel
        open
        theme={{
          ...DEFAULT_ROOM_THEME,
          accentId: 'amber-ember',
          wallpaperId: 'obsidian-mesh',
          backdropDimPct: 48,
          backdropBlurPx: 8,
        }}
        onChangeTheme={onChangeTheme}
        onClose={vi.fn()}
      />
    );

    const fileInput = screen.getByLabelText('Upload custom wallpaper image');
    const badFile = new File(['<svg></svg>'], 'evil.svg', { type: 'image/svg+xml' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });

    expect(
      screen.getByText('Please upload a JPG, PNG, or WebP wallpaper image.')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /reset default/i }));
    expect(onChangeTheme).toHaveBeenLastCalledWith(DEFAULT_ROOM_THEME);
  });
});
