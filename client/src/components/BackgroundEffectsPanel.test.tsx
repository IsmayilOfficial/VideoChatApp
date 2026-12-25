import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { BACKGROUND_PRESETS, DEFAULT_BACKGROUND_CONFIG } from '../constants/backgrounds';
import { BackgroundEffectsPanel } from './BackgroundEffectsPanel';

describe('BackgroundEffectsPanel', () => {
  const baseProps = {
    open: true,
    onClose: vi.fn(),
    config: DEFAULT_BACKGROUND_CONFIG,
    customImageUrl: null,
    hasActiveCamera: true,
    error: null,
    onSelectMode: vi.fn(),
    onChangeBlurIntensity: vi.fn(),
    onSelectPreset: vi.fn(),
    onUploadCustomImage: vi.fn(),
    onClearCustomImage: vi.fn(),
  };

  it('does not render when closed', () => {
    render(<BackgroundEffectsPanel {...baseProps} open={false} />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('renders mode selector buttons and switches modes', () => {
    const onSelectMode = vi.fn();
    render(<BackgroundEffectsPanel {...baseProps} onSelectMode={onSelectMode} />);

    fireEvent.click(screen.getByRole('button', { name: /blur/i }));
    expect(onSelectMode).toHaveBeenCalledWith('blur');

    fireEvent.click(screen.getByRole('button', { name: /image/i }));
    expect(onSelectMode).toHaveBeenCalledWith('image');
  });

  it('shows blur intensity slider and quick options in blur mode', () => {
    const onChangeBlurIntensity = vi.fn();
    render(
      <BackgroundEffectsPanel
        {...baseProps}
        config={{ ...DEFAULT_BACKGROUND_CONFIG, mode: 'blur', blurIntensity: 14 }}
        onChangeBlurIntensity={onChangeBlurIntensity}
      />
    );

    expect(screen.getByText('14px')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Strong' }));
    expect(onChangeBlurIntensity).toHaveBeenCalledWith(22);

    const slider = screen.getByLabelText('Blur intensity');
    fireEvent.change(slider, { target: { value: '20' } });
    expect(onChangeBlurIntensity).toHaveBeenCalledWith(20);
  });

  it('renders preset images and selects a studio backdrop in image mode', () => {
    const onSelectPreset = vi.fn();
    render(
      <BackgroundEffectsPanel
        {...baseProps}
        config={{
          ...DEFAULT_BACKGROUND_CONFIG,
          mode: 'image',
          presetId: BACKGROUND_PRESETS[0].id,
          imageUrl: BACKGROUND_PRESETS[0].url,
        }}
        onSelectPreset={onSelectPreset}
      />
    );

    const secondPreset = BACKGROUND_PRESETS[1];
    fireEvent.click(screen.getByRole('button', { name: new RegExp(secondPreset.label, 'i') }));
    expect(onSelectPreset).toHaveBeenCalledWith(secondPreset.id);
  });

  it('handles custom image upload selection and camera-off notice', () => {
    const onUploadCustomImage = vi.fn();
    render(
      <BackgroundEffectsPanel
        {...baseProps}
        hasActiveCamera={false}
        config={{ ...DEFAULT_BACKGROUND_CONFIG, mode: 'image' }}
        onUploadCustomImage={onUploadCustomImage}
      />
    );

    expect(screen.getByText(/camera is currently off or unavailable/i)).toBeInTheDocument();

    const file = new File(['abc'], 'office.png', { type: 'image/png' });
    const input = screen.getByLabelText('Upload custom background image');
    fireEvent.change(input, { target: { files: [file] } });
    expect(onUploadCustomImage).toHaveBeenCalledWith(file);
  });

  it('closes when pressing Escape', () => {
    const onClose = vi.fn();
    render(<BackgroundEffectsPanel {...baseProps} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('allows re-selecting and removing an uploaded custom image', () => {
    const onSelectCustomImage = vi.fn();
    const onClearCustomImage = vi.fn();
    render(
      <BackgroundEffectsPanel
        {...baseProps}
        customImageUrl="data:image/png;base64,iVBORw0KGgo="
        config={{
          ...DEFAULT_BACKGROUND_CONFIG,
          mode: 'image',
          presetId: BACKGROUND_PRESETS[0].id,
          imageUrl: BACKGROUND_PRESETS[0].url,
          customImageName: 'studio-wall.png',
        }}
        onSelectCustomImage={onSelectCustomImage}
        onClearCustomImage={onClearCustomImage}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /use custom background studio-wall\.png/i }));
    expect(onSelectCustomImage).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /remove custom background image/i }));
    expect(onClearCustomImage).toHaveBeenCalledTimes(1);
  });
});
