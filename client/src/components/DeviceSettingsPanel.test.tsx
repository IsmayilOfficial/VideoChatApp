import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { DeviceSettingsPanel } from './DeviceSettingsPanel';

describe('DeviceSettingsPanel', () => {
  const baseProps = {
    open: true,
    onClose: vi.fn(),
    audioInputs: [],
    videoInputs: [],
    audioOutputs: [],
    selectedAudioInput: '',
    selectedVideoInput: '',
    selectedAudioOutput: '',
    onSelectAudioInput: vi.fn(),
    onSelectVideoInput: vi.fn(),
    onSelectAudioOutput: vi.fn(),
  };

  it('renders Web Audio noise suppression options and updates selection', () => {
    const onSelectMode = vi.fn();
    render(
      <DeviceSettingsPanel
        {...baseProps}
        noiseSuppressionMode="balanced"
        noiseSuppressionActive
        noiseGateOpen={false}
        onSelectNoiseSuppressionMode={onSelectMode}
      />
    );

    expect(screen.getByText('Noise Suppression')).toBeInTheDocument();
    expect(screen.getByText('Filtering')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Strong' }));
    expect(onSelectMode).toHaveBeenCalledWith('aggressive');

    fireEvent.click(screen.getByRole('button', { name: 'Off' }));
    expect(onSelectMode).toHaveBeenCalledWith('off');
  });

  it('closes when pressing Escape', () => {
    const onClose = vi.fn();
    render(<DeviceSettingsPanel {...baseProps} onClose={onClose} />);
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
