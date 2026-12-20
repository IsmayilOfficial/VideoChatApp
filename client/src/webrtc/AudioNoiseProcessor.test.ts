import { describe, expect, it } from 'vitest';
import {
  AudioNoiseProcessor,
  computeByteRmsLevel,
  computeGateTarget,
  computePeakDb,
  computeRmsLevel,
} from './AudioNoiseProcessor';

describe('AudioNoiseProcessor DSP helpers', () => {
  it('computes accurate RMS levels from float samples', () => {
    expect(computeRmsLevel(new Float32Array([]))).toBe(0);
    expect(computeRmsLevel(new Float32Array([0, 0, 0, 0]))).toBe(0);
    expect(computeRmsLevel(new Float32Array([0.5, -0.5, 0.5, -0.5]))).toBeCloseTo(0.5);
    expect(computeRmsLevel(new Float32Array([2, -2]))).toBe(1);
  });

  it('computes accurate RMS levels from 8-bit unsigned samples', () => {
    expect(computeByteRmsLevel(new Uint8Array([]))).toBe(0);
    expect(computeByteRmsLevel(new Uint8Array([128, 128, 128]))).toBeCloseTo(0);
    expect(computeByteRmsLevel(new Uint8Array([192, 64, 192, 64]))).toBeCloseTo(0.5);
  });

  it('converts RMS amplitude to clamped dBFS values', () => {
    expect(computePeakDb(0)).toBe(-60);
    expect(computePeakDb(0.0005)).toBe(-60);
    expect(computePeakDb(1)).toBe(0);
    expect(computePeakDb(0.5)).toBeCloseTo(-6, 0);
  });

  it('applies soft-knee attenuation across noise gate thresholds', () => {
    expect(computeGateTarget(0.001, 0.02, 0.1)).toBe(0.1);
    expect(computeGateTarget(0.05, 0.02, 0.1)).toBe(1);
    expect(computeGateTarget(0.01, 0, 0.1)).toBe(1);

    const mid = computeGateTarget(0.02, 0.02, 0.1);
    expect(mid).toBeGreaterThan(0.1);
    expect(mid).toBeLessThan(1);
  });
});

describe('AudioNoiseProcessor lifecycle', () => {
  it('returns null gracefully when AudioContext is unavailable or stream lacks audio', () => {
    const processor = new AudioNoiseProcessor({ mode: 'balanced' });
    const emptyStream = {
      getAudioTracks: () => [],
      getVideoTracks: () => [],
    } as unknown as MediaStream;

    expect(processor.start(emptyStream)).toBeNull();
    processor.updateMode('aggressive');
    expect(() => processor.destroy()).not.toThrow();
    expect(() => processor.destroy()).not.toThrow();
  });
});
