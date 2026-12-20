export type SoundCueType =
  | 'incoming_ring'
  | 'outgoing_ring'
  | 'connected'
  | 'ended'
  | 'notification';

let sharedAudioCtx: AudioContext | null = null;

function getAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  try {
    if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
      sharedAudioCtx = new Ctor();
    }
    if (sharedAudioCtx.state === 'suspended') {
      void sharedAudioCtx.resume().catch(() => {});
    }
    return sharedAudioCtx;
  } catch {
    return null;
  }
}

function playTone(
  ctx: AudioContext,
  freq: number,
  startOffsetSec: number,
  durationSec: number,
  gainValue: number,
  type: OscillatorType = 'sine'
): void {
  const now = ctx.currentTime + startOffsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainValue, now + 0.018);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export function playSoundCue(cue: SoundCueType, enabled = true): void {
  if (!enabled) return;
  const ctx = getAudioContext();
  if (!ctx) return;

  try {
    switch (cue) {
      case 'incoming_ring':
        playTone(ctx, 523.25, 0, 0.22, 0.09, 'sine');
        playTone(ctx, 659.25, 0.16, 0.28, 0.09, 'sine');
        break;
      case 'outgoing_ring':
        playTone(ctx, 440, 0, 0.35, 0.045, 'sine');
        playTone(ctx, 480, 0, 0.35, 0.03, 'sine');
        break;
      case 'connected':
        playTone(ctx, 523.25, 0, 0.14, 0.07, 'triangle');
        playTone(ctx, 659.25, 0.1, 0.22, 0.07, 'triangle');
        break;
      case 'ended':
        playTone(ctx, 493.88, 0, 0.14, 0.06, 'sine');
        playTone(ctx, 392.0, 0.11, 0.22, 0.055, 'sine');
        break;
      case 'notification':
        playTone(ctx, 587.33, 0, 0.12, 0.045, 'sine');
        break;
    }
  } catch {
    // Ignore audio context autoplay or hardware restrictions
  }
}

export function startRingingLoop(
  cue: 'incoming_ring' | 'outgoing_ring',
  enabled = true
): () => void {
  if (!enabled) return () => {};
  playSoundCue(cue, true);
  const intervalMs = cue === 'incoming_ring' ? 2300 : 2800;
  const timer = window.setInterval(() => {
    playSoundCue(cue, true);
  }, intervalMs);
  return () => window.clearInterval(timer);
}
