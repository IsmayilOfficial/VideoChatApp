import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { NoiseSuppressionMode } from '../types/nexora';
import { AudioNoiseProcessor } from '../webrtc/AudioNoiseProcessor';

export interface UseNoiseSuppressionOptions {
  enabled?: boolean;
  initialMode?: NoiseSuppressionMode;
  audioEnabled?: boolean;
  onModeChange?: (mode: NoiseSuppressionMode) => void;
}

export interface UseNoiseSuppressionResult {
  mode: NoiseSuppressionMode;
  isActive: boolean;
  isProcessing: boolean;
  gateOpen: boolean;
  effectiveStream: MediaStream | null;
  processedAudioTrack: MediaStreamTrack | null;
  error: string | null;
  setMode: (mode: NoiseSuppressionMode) => void;
  toggleSuppression: () => void;
}

export function useNoiseSuppression(
  rawStream: MediaStream | null,
  options: UseNoiseSuppressionOptions = {}
): UseNoiseSuppressionResult {
  const {
    enabled = true,
    initialMode = 'balanced',
    audioEnabled = true,
    onModeChange,
  } = options;

  const [mode, setModeState] = useState<NoiseSuppressionMode>(initialMode);
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);
  const [gateOpen, setGateOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const processorRef = useRef<AudioNoiseProcessor | null>(null);
  const lastNonOffModeRef = useRef<Exclude<NoiseSuppressionMode, 'off'>>(
    initialMode === 'off' ? 'balanced' : initialMode
  );
  const modeRef = useRef<NoiseSuppressionMode>(mode);
  modeRef.current = mode;

  // Keep local state synchronized if saved user preference updates externally
  useEffect(() => {
    setModeState(initialMode);
    if (initialMode !== 'off') {
      lastNonOffModeRef.current = initialMode;
    }
  }, [initialMode]);

  useEffect(() => {
    return () => {
      if (processorRef.current) {
        processorRef.current.destroy();
        processorRef.current = null;
      }
    };
  }, []);

  const hasLiveAudioTrack = Boolean(
    rawStream?.getAudioTracks().some((t) => t.readyState === 'live')
  );
  const shouldProcess = enabled && mode !== 'off' && Boolean(rawStream) && hasLiveAudioTrack;

  useEffect(() => {
    if (!shouldProcess || !rawStream) {
      if (processorRef.current) {
        processorRef.current.destroy();
        processorRef.current = null;
      }
      setProcessedStream(null);
      setGateOpen(false);
      return;
    }

    let processor = processorRef.current;
    if (!processor) {
      processor = new AudioNoiseProcessor({
        mode: modeRef.current,
        onStateChange: ({ gateOpen: nextOpen }) => {
          setGateOpen(nextOpen);
        },
      });
      processorRef.current = processor;
      const out = processor.start(rawStream);
      if (!out) {
        processor.destroy();
        processorRef.current = null;
        setProcessedStream(null);
        setError('Web Audio noise suppression is unavailable in this browser.');
        return;
      }
      setError(null);
      setProcessedStream(out);
    } else {
      processor.setSourceStream(rawStream);
      processor.updateMode(modeRef.current);
    }
  }, [rawStream, shouldProcess]);

  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.updateMode(mode);
    }
  }, [mode]);

  // Mirror microphone mute state onto processed destination track immediately
  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.setAudioEnabled(audioEnabled);
    }
  }, [audioEnabled]);

  const setMode = useCallback(
    (nextMode: NoiseSuppressionMode) => {
      setError(null);
      if (nextMode !== 'off') {
        lastNonOffModeRef.current = nextMode;
      }
      setModeState(nextMode);
      onModeChange?.(nextMode);
    },
    [onModeChange]
  );

  const toggleSuppression = useCallback(() => {
    const next: NoiseSuppressionMode =
      modeRef.current === 'off' ? lastNonOffModeRef.current : 'off';
    setMode(next);
  }, [setMode]);

  const effectiveStream = useMemo(() => {
    if (!shouldProcess) return rawStream;
    return processedStream || rawStream;
  }, [processedStream, rawStream, shouldProcess]);

  const processedAudioTrack = useMemo(() => {
    if (!shouldProcess || !processedStream) return null;
    return processedStream.getAudioTracks()[0] || null;
  }, [processedStream, shouldProcess]);

  return {
    mode,
    isActive: mode !== 'off',
    isProcessing: shouldProcess && Boolean(processedStream),
    gateOpen,
    effectiveStream,
    processedAudioTrack,
    error,
    setMode,
    toggleSuppression,
  };
}
