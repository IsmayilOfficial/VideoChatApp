import { useEffect, useState } from 'react';
import {
  computeByteRmsLevel,
  computePeakDb,
  computeRmsLevel,
} from '../webrtc/AudioNoiseProcessor';

export interface AudioLevelMetrics {
  /** Normalized RMS amplitude in [0, 1] scaled for responsive visual metering. */
  level: number;
  /** Slowly decaying peak hold level in [0, 1]. */
  peakLevel: number;
  /** Approximate decibels relative to full scale [-60, 0]. */
  db: number;
  /** True while active speech energy is detected (with brief release hysteresis). */
  isSpeaking: boolean;
}

const SPEAK_ON_THRESHOLD = 0.09;
const SPEAK_OFF_THRESHOLD = 0.055;
const SPEAK_HOLD_MS = 280;

export function useAudioLevel(
  stream: MediaStream | null | undefined,
  enabled = true
): AudioLevelMetrics {
  const [metrics, setMetrics] = useState<AudioLevelMetrics>({
    level: 0,
    peakLevel: 0,
    db: -60,
    isSpeaking: false,
  });

  useEffect(() => {
    if (!enabled || !stream) {
      setMetrics({ level: 0, peakLevel: 0, db: -60, isSpeaking: false });
      return;
    }

    const audioTracks = stream.getAudioTracks();
    if (audioTracks.length === 0 || !audioTracks.some((t) => t.readyState === 'live')) {
      setMetrics({ level: 0, peakLevel: 0, db: -60, isSpeaking: false });
      return;
    }

    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    let ctx: AudioContext | null = null;
    let source: MediaStreamAudioSourceNode | null = null;
    let rafId = 0;
    let smoothed = 0;
    let peak = 0;
    let speaking = false;
    let lastSpokeAt = 0;
    let lastUpdate = 0;

    try {
      ctx = new AudioCtx();
      if (ctx.state === 'suspended') {
        void ctx.resume().catch(() => {});
      }

      const audioOnlyStream = new MediaStream(audioTracks);
      source = ctx.createMediaStreamSource(audioOnlyStream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      analyser.smoothingTimeConstant = 0.55;
      source.connect(analyser);

      const floatData = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
      const byteData = new Uint8Array(new ArrayBuffer(analyser.fftSize));

      const tick = (now: number) => {
        if (now - lastUpdate > 55) {
          let rms = 0;
          if (typeof analyser.getFloatTimeDomainData === 'function') {
            analyser.getFloatTimeDomainData(floatData);
            rms = computeRmsLevel(floatData);
          } else {
            analyser.getByteTimeDomainData(byteData);
            rms = computeByteRmsLevel(byteData);
          }

          // Scale typical conversational microphone RMS into a responsive [0, 1] meter range
          const scaled = Math.min(1, rms * 3.8);

          // Fast attack, smooth decay for natural visual response
          smoothed = scaled > smoothed ? smoothed * 0.35 + scaled * 0.65 : smoothed * 0.78 + scaled * 0.22;
          peak = scaled >= peak ? scaled : Math.max(smoothed, peak * 0.94);

          if (smoothed >= SPEAK_ON_THRESHOLD) {
            speaking = true;
            lastSpokeAt = now;
          } else if (speaking && smoothed < SPEAK_OFF_THRESHOLD && now - lastSpokeAt > SPEAK_HOLD_MS) {
            speaking = false;
          }

          setMetrics({
            level: Number(smoothed.toFixed(3)),
            peakLevel: Number(peak.toFixed(3)),
            db: computePeakDb(rms),
            isSpeaking: speaking,
          });
          lastUpdate = now;
        }
        rafId = requestAnimationFrame(tick);
      };

      rafId = requestAnimationFrame(tick);
    } catch {
      setMetrics({ level: 0, peakLevel: 0, db: -60, isSpeaking: false });
    }

    return () => {
      if (rafId) cancelAnimationFrame(rafId);
      try {
        source?.disconnect();
      } catch {
        // Ignore disconnect error
      }
      if (ctx && ctx.state !== 'closed') {
        void ctx.close().catch(() => {});
      }
    };
  }, [stream, enabled]);

  return metrics;
}
