import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AudioLevelIndicator } from './AudioLevelIndicator';

describe('AudioLevelIndicator', () => {
  it('renders bars variant with accessible meter role and clamped value', () => {
    render(
      <AudioLevelIndicator
        level={0.64}
        active
        variant="bars"
        barCount={3}
        label="Mic level"
      />
    );

    const meter = screen.getByRole('meter', { name: 'Mic level' });
    expect(meter).toHaveAttribute('aria-valuenow', '64');
    expect(meter).toHaveAttribute('aria-valuemin', '0');
    expect(meter).toHaveAttribute('aria-valuemax', '100');
    expect(meter.children).toHaveLength(3);
  });

  it('shows muted readout and zero value when inactive', () => {
    render(
      <AudioLevelIndicator
        level={0.8}
        peakLevel={0.9}
        active={false}
        variant="meter"
        db={-12}
        label="Microphone Input Level"
      />
    );

    const meter = screen.getByRole('meter', { name: 'Microphone Input Level' });
    expect(meter).toHaveAttribute('aria-valuenow', '0');
    expect(screen.getByText('Muted')).toBeInTheDocument();
  });

  it('renders dBFS readout for active meter variant', () => {
    render(
      <AudioLevelIndicator
        level={0.42}
        peakLevel={0.65}
        active
        variant="meter"
        db={-18}
        label="Input Level"
      />
    );

    expect(screen.getByText('-18 dB')).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'Input Level' })).toHaveAttribute(
      'aria-valuenow',
      '42'
    );
  });
});
