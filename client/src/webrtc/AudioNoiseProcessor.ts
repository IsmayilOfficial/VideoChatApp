import { NoiseSuppressionMode } from '../types/nexora';

export interface NoiseSuppressionProfile {
  mode: NoiseSuppressionMode;
  label: string;
  description: string;
  highPassHz: number;
  lowPassHz: number;
  humNotchGainDb: number;
  gateThreshold: number;
  gateFloorGain: number;
  gateHoldMs: number;
  compressorThresholdDb: number;
  compressorRatio: number;
}

export const NOISE_SUPPRESSION_PROFILES: Record<NoiseSuppressionMode, NoiseSuppressionProfile> = {
  off: {
    mode: 'off',
    label: 'Off',
    description: 'Bypass Web Audio filtering',
    highPassHz: 10,
    lowPassHz: 20000,
    humNotchGainDb: 0,
    gateThreshold: 0,
    gateFloorGain: 1,
    gateHoldMs: 0,
    compressorThresholdDb: 0,
    compressorRatio: 1,
  },
  light: {
    mode: 'light',
    label: 'Light',
    description: 'Gentle fan & rumble reduction',
    highPassHz: 65,
    lowPassHz: 11000,
    humNotchGainDb: -3,
    gateThreshold: 0.008,
    gateFloorGain: 0.35,
    gateHoldMs: 180,
    compressorThresholdDb: -22,
    compressorRatio: 2.2,
  },
  balanced: {
    mode: 'balanced',
    label: 'Balanced',
    description: 'Recommended for everyday calls',
    highPassHz: 90,
    lowPassHz: 8500,
    humNotchGainDb: -8,
    gateThreshold: 0.016,
    gateFloorGain: 0.14,
    gateHoldMs: 150,
    compressorThresholdDb: -24,
    compressorRatio: 3,
  },
  aggressive: {
    mode: 'aggressive',
    label: 'Strong',
    description: 'Best for noisy environments',
    highPassHz: 130,
    lowPassHz: 6800,
    humNotchGainDb: -12,
    gateThreshold: 0.028,
    gateFloorGain: 0.05,
    gateHoldMs: 120,
    compressorThresholdDb: -26,
    compressorRatio: 4,
  },
};

export const NOISE_SUPPRESSION_MODE_LIST: NoiseSuppressionProfile[] = [
  NOISE_SUPPRESSION_PROFILES.off,
  NOISE_SUPPRESSION_PROFILES.light,
  NOISE_SUPPRESSION_PROFILES.balanced,
  NOISE_SUPPRESSION_PROFILES.aggressive,
];

/**
 * Calculates normalized RMS amplitude [0, 1] from floating-point time-domain samples.
 */
export function computeRmsLevel(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSquares += s * s;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  return Math.max(0, Math.min(1, rms));
}

/**
 * Calculates normalized RMS amplitude [0, 1] from 8-bit unsigned time-domain samples.
 */
export function computeByteRmsLevel(samples: Uint8Array): number {
  if (samples.length === 0) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i++) {
    const centered = (samples[i] - 128) / 128;
    sumSquares += centered * centered;
  }
  const rms = Math.sqrt(sumSquares / samples.length);
  return Math.max(0, Math.min(1, rms));
}

/**
 * Converts normalized linear RMS [0, 1] to decibels relative to full scale (dBFS),
 * clamped to [-60, 0].
 */
export function computePeakDb(rms: number): number {
  if (rms <= 0.001) return -60;
  return Math.max(-60, Math.min(0, Math.round(20 * Math.log10(rms))));
}

/**
 * Computes soft-knee noise gate gain between `floorGain` and `1.0`.
 */
export function computeGateTarget(rms: number, threshold: number, floorGain: number): number {
  if (threshold <= 0) return 1;
  if (rms >= threshold * 1.35) return 1;
  if (rms <= threshold * 0.65) return floorGain;
  const ratio = (rms - threshold * 0.65) / (threshold * 0.7);
  const eased = Math.max(0, Math.min(1, ratio));
  return floorGain + (1 - floorGain) * eased;
}

export interface AudioNoiseProcessorOptions {
  mode: NoiseSuppressionMode;
  onStateChange?: (state: { gateOpen: boolean; inputRms: number }) => void;
}

/**
 * Pure Web Audio API real-time noise suppression chain:
 *   MediaStreamSource
 *     -> High-Pass Filter (cuts low-end rumble/AC/desk bumps)
 *     -> 60Hz Notch/Peaking Filter (attenuates electrical hum)
 *     -> Low-Pass Filter (cuts high-end hiss above speech range)
 *     -> Analyser (drives smooth soft-knee RMS noise gate with hold time)
 *     -> Gate GainNode
 *     -> Dynamics Compressor (smooths vocal levels)
 *     -> MediaStreamAudioDestinationNode
 *
 * Outputs a MediaStream combining the processed audio track with untouched
 * source video tracks. Never stops the caller's raw microphone track.
 */
export class AudioNoiseProcessor {
  private ctx: AudioContext | null = null;
  private sourceNode: MediaStreamAudioSourceNode | null = null;
  private highPass: BiquadFilterNode | null = null;
  private humFilter: BiquadFilterNode | null = null;
  private lowPass: BiquadFilterNode | null = null;
  private analyser: AnalyserNode | null = null;
  private gateGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;

  private outputStream: MediaStream | null = null;
  private processedAudioTrack: MediaStreamTrack | null = null;
  private currentSourceStream: MediaStream | null = null;

  private mode: NoiseSuppressionMode;
  private onStateChange?: (state: { gateOpen: boolean; inputRms: number }) => void;
  private sampleTimer: ReturnType<typeof setInterval> | null = null;
  private floatBuffer: Float32Array<ArrayBuffer> | null = null;
  private byteBuffer: Uint8Array<ArrayBuffer> | null = null;
  private lastAboveThresholdAt = 0;
  private lastReportedGateOpen = false;
  private destroyed = false;

  constructor(options: AudioNoiseProcessorOptions) {
    this.mode = options.mode;
    this.onStateChange = options.onStateChange;
  }

  start(sourceStream: MediaStream): MediaStream | null {
    if (this.destroyed) return null;

    const AudioCtx =
      typeof window !== 'undefined'
        ? window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
        : undefined;
    if (!AudioCtx) return null;

    if (sourceStream.getAudioTracks().length === 0) {
      return null;
    }

    try {
      if (!this.ctx) {
        const ctx = new AudioCtx();
        this.ctx = ctx;

        const highPass = ctx.createBiquadFilter();
        highPass.type = 'highpass';
        highPass.Q.value = 0.707;

        const humFilter = ctx.createBiquadFilter();
        humFilter.type = 'peaking';
        humFilter.frequency.value = 60;
        humFilter.Q.value = 8;

        const lowPass = ctx.createBiquadFilter();
        lowPass.type = 'lowpass';
        lowPass.Q.value = 0.707;

        const analyser = ctx.createAnalyser();
        analyser.fftSize = 512;
        analyser.smoothingTimeConstant = 0.35;

        const gateGain = ctx.createGain();
        gateGain.gain.value = 1;

        const compressor = ctx.createDynamicsCompressor();
        compressor.knee.value = 18;
        compressor.attack.value = 0.006;
        compressor.release.value = 0.14;

        const destination = ctx.createMediaStreamDestination();

        highPass.connect(humFilter);
        humFilter.connect(lowPass);
        lowPass.connect(analyser);
        lowPass.connect(gateGain);
        gateGain.connect(compressor);
        compressor.connect(destination);

        this.highPass = highPass;
        this.humFilter = humFilter;
        this.lowPass = lowPass;
        this.analyser = analyser;
        this.gateGain = gateGain;
        this.compressor = compressor;

        this.floatBuffer = new Float32Array(new ArrayBuffer(analyser.fftSize * 4));
        this.byteBuffer = new Uint8Array(new ArrayBuffer(analyser.fftSize));

        const audioTrack = destination.stream.getAudioTracks()[0] || null;
        this.processedAudioTrack = audioTrack;
        this.outputStream = new MediaStream();
        if (audioTrack) {
          this.outputStream.addTrack(audioTrack);
        }
      }

      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      this.setSourceStream(sourceStream);
      this.applyProfile(this.mode);
      this.startGateLoop();

      return this.outputStream;
    } catch {
      this.destroy();
      return null;
    }
  }

  setSourceStream(sourceStream: MediaStream): void {
    if (this.destroyed || !this.ctx || !this.highPass) return;

    if (this.currentSourceStream !== sourceStream) {
      if (this.sourceNode) {
        try {
          this.sourceNode.disconnect();
        } catch {
          // Ignore disconnect errors
        }
        this.sourceNode = null;
      }

      this.currentSourceStream = sourceStream;
      if (sourceStream.getAudioTracks().length > 0) {
        const audioOnlyStream = new MediaStream(sourceStream.getAudioTracks());
        const node = this.ctx.createMediaStreamSource(audioOnlyStream);
        node.connect(this.highPass);
        this.sourceNode = node;
      }
    }

    // Mirror source mute state onto the processed audio track
    const sourceEnabled = sourceStream.getAudioTracks().some((t) => t.enabled);
    if (this.processedAudioTrack) {
      this.processedAudioTrack.enabled = sourceEnabled;
    }

    if (this.outputStream) {
      for (const existing of this.outputStream.getVideoTracks()) {
        this.outputStream.removeTrack(existing);
      }
      for (const videoTrack of sourceStream.getVideoTracks()) {
        this.outputStream.addTrack(videoTrack);
      }
    }
  }

  setAudioEnabled(enabled: boolean): void {
    if (this.processedAudioTrack) {
      this.processedAudioTrack.enabled = enabled;
    }
  }

  updateMode(mode: NoiseSuppressionMode): void {
    this.mode = mode;
    if (!this.destroyed) {
      this.applyProfile(mode);
    }
  }

  getOutputStream(): MediaStream | null {
    return this.outputStream;
  }

  getProcessedAudioTrack(): MediaStreamTrack | null {
    return this.processedAudioTrack;
  }

  private applyProfile(mode: NoiseSuppressionMode): void {
    if (!this.ctx || !this.highPass || !this.humFilter || !this.lowPass || !this.compressor) {
      return;
    }
    const profile = NOISE_SUPPRESSION_PROFILES[mode];
    const now = this.ctx.currentTime;

    this.highPass.frequency.setTargetAtTime(profile.highPassHz, now, 0.03);
    this.humFilter.gain.setTargetAtTime(profile.humNotchGainDb, now, 0.03);
    this.lowPass.frequency.setTargetAtTime(profile.lowPassHz, now, 0.03);
    this.compressor.threshold.setTargetAtTime(profile.compressorThresholdDb, now, 0.03);
    this.compressor.ratio.setTargetAtTime(profile.compressorRatio, now, 0.03);

    if (mode === 'off' && this.gateGain) {
      this.gateGain.gain.setTargetAtTime(1, now, 0.02);
    }
  }

  private startGateLoop(): void {
    if (this.sampleTimer !== null || this.destroyed) return;

    this.sampleTimer = setInterval(() => {
      if (this.destroyed || !this.ctx || !this.analyser || !this.gateGain) return;
      if (this.ctx.state === 'suspended') {
        void this.ctx.resume().catch(() => {});
      }

      const profile = NOISE_SUPPRESSION_PROFILES[this.mode];
      let rms = 0;

      if (typeof this.analyser.getFloatTimeDomainData === 'function' && this.floatBuffer) {
        this.analyser.getFloatTimeDomainData(this.floatBuffer);
        rms = computeRmsLevel(this.floatBuffer);
      } else if (this.byteBuffer) {
        this.analyser.getByteTimeDomainData(this.byteBuffer);
        rms = computeByteRmsLevel(this.byteBuffer);
      }

      const nowMs = Date.now();
      let targetGain = 1;
      let gateOpen = true;

      if (this.mode !== 'off') {
        if (rms >= profile.gateThreshold) {
          this.lastAboveThresholdAt = nowMs;
          gateOpen = true;
          targetGain = 1;
        } else if (nowMs - this.lastAboveThresholdAt <= profile.gateHoldMs) {
          // Hold gate open briefly so word endings are never clipped
          gateOpen = true;
          targetGain = 1;
        } else {
          targetGain = computeGateTarget(rms, profile.gateThreshold, profile.gateFloorGain);
          gateOpen = targetGain > profile.gateFloorGain + 0.12;
        }
      }

      const tau = targetGain > this.gateGain.gain.value ? 0.012 : 0.085;
      this.gateGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, tau);

      if (this.onStateChange && gateOpen !== this.lastReportedGateOpen) {
        this.lastReportedGateOpen = gateOpen;
        this.onStateChange({ gateOpen, inputRms: rms });
      }
    }, 28);
  }

  destroy(): void {
    this.destroyed = true;

    if (this.sampleTimer !== null) {
      clearInterval(this.sampleTimer);
      this.sampleTimer = null;
    }

    try {
      this.sourceNode?.disconnect();
      this.highPass?.disconnect();
      this.humFilter?.disconnect();
      this.lowPass?.disconnect();
      this.analyser?.disconnect();
      this.gateGain?.disconnect();
      this.compressor?.disconnect();
    } catch {
      // Ignore disconnect errors on teardown
    }

    if (this.processedAudioTrack) {
      this.processedAudioTrack.stop();
      this.processedAudioTrack = null;
    }

    if (this.outputStream) {
      for (const track of this.outputStream.getAudioTracks()) {
        track.stop();
      }
      this.outputStream = null;
    }

    if (this.ctx && this.ctx.state !== 'closed') {
      void this.ctx.close().catch(() => {});
    }

    this.ctx = null;
    this.sourceNode = null;
    this.highPass = null;
    this.humFilter = null;
    this.lowPass = null;
    this.analyser = null;
    this.gateGain = null;
    this.compressor = null;
    this.currentSourceStream = null;
    this.floatBuffer = null;
    this.byteBuffer = null;
  }
}
