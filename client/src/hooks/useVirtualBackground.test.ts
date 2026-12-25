import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BACKGROUND_PRESETS, MAX_CUSTOM_BACKGROUND_BYTES } from '../constants/backgrounds';
import { useVirtualBackground } from './useVirtualBackground';

describe('useVirtualBackground', () => {
  beforeEach(() => {
    if (!URL.createObjectURL) {
      Object.defineProperty(URL, 'createObjectURL', {
        writable: true,
        value: vi.fn(() => 'blob:mock-bg-url'),
      });
    } else {
      vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock-bg-url');
    }

    if (!URL.revokeObjectURL) {
      Object.defineProperty(URL, 'revokeObjectURL', {
        writable: true,
        value: vi.fn(),
      });
    } else {
      vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    }
  });

  it('switches modes, clamps blur intensity, and notifies persistence callback', () => {
    const onConfigChange = vi.fn();
    const { result } = renderHook(() =>
      useVirtualBackground(null, { onConfigChange })
    );

    act(() => {
      result.current.setBlurIntensity(44);
    });
    expect(result.current.config.mode).toBe('blur');
    expect(result.current.config.blurIntensity).toBe(36);

    act(() => {
      result.current.selectPreset(BACKGROUND_PRESETS[2].id);
    });
    expect(result.current.config.mode).toBe('image');
    expect(result.current.config.presetId).toBe(BACKGROUND_PRESETS[2].id);

    act(() => {
      result.current.resetEffects();
    });
    expect(result.current.config.mode).toBe('none');
    expect(onConfigChange).toHaveBeenCalledTimes(3);
  });

  it('validates custom uploads, allows re-selecting after preset, and clears cleanly', () => {
    const { result } = renderHook(() => useVirtualBackground(null));

    const badType = new File(['abc'], 'notes.txt', { type: 'text/plain' });
    let ok = true;
    act(() => {
      ok = result.current.uploadCustomImage(badType);
    });
    expect(ok).toBe(false);
    expect(result.current.error).toMatch(/JPG, PNG, or WebP/i);

    const tooLarge = new File(['x'], 'huge.png', { type: 'image/png' });
    Object.defineProperty(tooLarge, 'size', { value: MAX_CUSTOM_BACKGROUND_BYTES + 1 });
    act(() => {
      ok = result.current.uploadCustomImage(tooLarge);
    });
    expect(ok).toBe(false);
    expect(result.current.error).toMatch(/8 MB/i);

    const valid = new File(['img'], 'office.webp', { type: 'image/webp' });
    act(() => {
      ok = result.current.uploadCustomImage(valid);
    });
    expect(ok).toBe(true);
    expect(result.current.error).toBeNull();
    expect(result.current.config.mode).toBe('image');
    expect(result.current.config.presetId).toBeNull();
    expect(result.current.config.customImageName).toBe('office.webp');

    act(() => {
      result.current.selectPreset(BACKGROUND_PRESETS[0].id);
    });
    expect(result.current.config.presetId).toBe(BACKGROUND_PRESETS[0].id);

    act(() => {
      result.current.selectCustomImage();
    });
    expect(result.current.config.presetId).toBeNull();
    expect(result.current.config.imageUrl).toBe(result.current.customImageUrl);

    act(() => {
      result.current.clearCustomImage();
    });
    expect(result.current.customImageUrl).toBeNull();
    expect(result.current.config.presetId).toBe(BACKGROUND_PRESETS[0].id);
  });
});
