import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useActiveSpeaker } from './useActiveSpeaker';

describe('useActiveSpeaker', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00.000Z'));
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('selects the loudest active speaker, respects switch margin & hold window, and clears after silence', () => {
    const { result } = renderHook(({ ids }) => useActiveSpeaker(ids), {
      initialProps: { ids: ['u1', 'u2', 'u3'] },
    });

    expect(result.current.activeSpeakerId).toBeNull();

    // u1 starts speaking
    act(() => {
      result.current.reportAudioActivity('u1', 0.42, true);
    });
    expect(result.current.activeSpeakerId).toBe('u1');

    // u2 speaks slightly louder (within 0.08 margin) -> holds u1
    act(() => {
      result.current.reportAudioActivity('u2', 0.46, true);
    });
    expect(result.current.activeSpeakerId).toBe('u1');

    // u2 speaks meaningfully louder (> +0.08) -> switches to u2
    act(() => {
      result.current.reportAudioActivity('u2', 0.65, true);
    });
    expect(result.current.activeSpeakerId).toBe('u2');

    // Both stop speaking -> holds u2 for 1400ms, then clears
    act(() => {
      result.current.reportAudioActivity('u1', 0.01, false);
      result.current.reportAudioActivity('u2', 0.02, false);
    });
    expect(result.current.activeSpeakerId).toBe('u2');

    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(result.current.activeSpeakerId).toBe('u2');

    act(() => {
      vi.advanceTimersByTime(800);
    });
    expect(result.current.activeSpeakerId).toBeNull();
  });

  it('clears active speaker immediately if the participant leaves the visible set', () => {
    const { result, rerender } = renderHook(({ ids }) => useActiveSpeaker(ids), {
      initialProps: { ids: ['u1', 'u2'] },
    });

    act(() => {
      result.current.reportAudioActivity('u2', 0.55, true);
    });
    expect(result.current.activeSpeakerId).toBe('u2');

    rerender({ ids: ['u1'] });
    expect(result.current.activeSpeakerId).toBeNull();
  });
});
