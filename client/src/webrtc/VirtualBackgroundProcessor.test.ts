import { describe, expect, it, vi } from 'vitest';
import {
  BACKGROUND_PRESETS,
  clampBlurIntensity,
  DEFAULT_BACKGROUND_CONFIG,
  normalizeVirtualBackgroundConfig,
} from '../constants/backgrounds';
import {
  computeCoverRect,
  VirtualBackgroundProcessor,
} from './VirtualBackgroundProcessor';

describe('computeCoverRect', () => {
  it('returns exact frame when aspect ratios match', () => {
    const rect = computeCoverRect(1920, 1080, 1280, 720);
    expect(rect.dx).toBeCloseTo(0);
    expect(rect.dy).toBeCloseTo(0);
    expect(rect.dWidth).toBeCloseTo(1280);
    expect(rect.dHeight).toBeCloseTo(720);
  });

  it('crops horizontally when source is wider than destination', () => {
    const rect = computeCoverRect(2000, 1000, 600, 600);
    expect(rect.dHeight).toBeCloseTo(600);
    expect(rect.dWidth).toBeCloseTo(1200);
    expect(rect.dx).toBeCloseTo(-300);
    expect(rect.dy).toBeCloseTo(0);
  });

  it('crops vertically when source is taller than destination', () => {
    const rect = computeCoverRect(1000, 2000, 800, 400);
    expect(rect.dWidth).toBeCloseTo(800);
    expect(rect.dHeight).toBeCloseTo(1600);
    expect(rect.dx).toBeCloseTo(0);
    expect(rect.dy).toBeCloseTo(-600);
  });

  it('guards against zero or negative source dimensions', () => {
    const rect = computeCoverRect(0, 0, 640, 360);
    expect(rect).toEqual({ dx: 0, dy: 0, dWidth: 640, dHeight: 360 });
  });
});

describe('VirtualBackgroundProcessor', () => {
  it('returns null gracefully when canvas captureStream is unsupported', () => {
    const processor = new VirtualBackgroundProcessor({
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'blur',
    });

    const mockStream = {
      getAudioTracks: () => [],
      getVideoTracks: () => [],
      getTracks: () => [],
    } as unknown as MediaStream;

    expect(processor.start(mockStream)).toBeNull();
    expect(() => processor.destroy()).not.toThrow();
  });

  it('updates config and destroys cleanly without throwing', () => {
    const cancelSpy = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
    const processor = new VirtualBackgroundProcessor({
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'blur',
      blurIntensity: 14,
    });

    processor.updateConfig({
      ...DEFAULT_BACKGROUND_CONFIG,
      mode: 'image',
      presetId: 'minimal-studio',
      imageUrl: 'data:image/png;base64,iVBORw0KGgo=',
    });

    processor.setVideoEnabled(false);
    processor.setPaused(true);
    processor.setPaused(false);
    processor.setVideoEnabled(true);

    processor.destroy();
    expect(() => processor.destroy()).not.toThrow();
    cancelSpy.mockRestore();
  });
});

describe('VirtualBackground config helpers', () => {
  it('clamps blur intensity between 4 and 36', () => {
    expect(clampBlurIntensity(1)).toBe(4);
    expect(clampBlurIntensity(14)).toBe(14);
    expect(clampBlurIntensity(99)).toBe(36);
    expect(clampBlurIntensity(Number.NaN)).toBe(DEFAULT_BACKGROUND_CONFIG.blurIntensity);
  });

  it('normalizes preset and rejects transient blob URLs on persistence load', () => {
    const presetNormalized = normalizeVirtualBackgroundConfig({
      mode: 'image',
      presetId: BACKGROUND_PRESETS[1].id,
      blurIntensity: 18,
    });
    expect(presetNormalized.mode).toBe('image');
    expect(presetNormalized.imageUrl).toBe(BACKGROUND_PRESETS[1].url);

    const blobNormalized = normalizeVirtualBackgroundConfig({
      mode: 'image',
      presetId: null,
      imageUrl: 'blob:https://example.com/1234',
    });
    expect(blobNormalized.presetId).toBe(BACKGROUND_PRESETS[0].id);
    expect(blobNormalized.imageUrl).toBe(BACKGROUND_PRESETS[0].url);
  });
});
