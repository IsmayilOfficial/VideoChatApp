import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCEPTED_BACKGROUND_MIME_TYPES,
  BACKGROUND_PRESETS,
  DEFAULT_BACKGROUND_CONFIG,
  MAX_CUSTOM_BACKGROUND_BYTES,
} from '../constants/backgrounds';
import { BackgroundEffectMode, VirtualBackgroundConfig } from '../types/nexora';
import { VirtualBackgroundProcessor } from '../webrtc/VirtualBackgroundProcessor';

export interface UseVirtualBackgroundOptions {
  enabled?: boolean;
}

export interface UseVirtualBackgroundResult {
  config: VirtualBackgroundConfig;
  effectiveStream: MediaStream | null;
  processedStream: MediaStream | null;
  customImageUrl: string | null;
  isProcessing: boolean;
  error: string | null;
  setMode: (mode: BackgroundEffectMode) => void;
  setBlurIntensity: (intensity: number) => void;
  selectPreset: (presetId: string) => void;
  uploadCustomImage: (file: File) => boolean;
  clearCustomImage: () => void;
  resetEffects: () => void;
}

export function useVirtualBackground(
  rawStream: MediaStream | null,
  options: UseVirtualBackgroundOptions = {}
): UseVirtualBackgroundResult {
  const { enabled = true } = options;

  const [config, setConfig] = useState<VirtualBackgroundConfig>(DEFAULT_BACKGROUND_CONFIG);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(null);
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const processorRef = useRef<VirtualBackgroundProcessor | null>(null);
  const customObjectUrlRef = useRef<string | null>(null);
  const configRef = useRef<VirtualBackgroundConfig>(config);
  configRef.current = config;

  // Revoke any uploaded object URL when hook unmounts
  useEffect(() => {
    return () => {
      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current);
        customObjectUrlRef.current = null;
      }
      if (processorRef.current) {
        processorRef.current.destroy();
        processorRef.current = null;
      }
    };
  }, []);

  const hasRawVideoTrack = Boolean(rawStream?.getVideoTracks().some((t) => t.readyState === 'live'));
  const shouldProcess = enabled && config.mode !== 'none' && Boolean(rawStream) && hasRawVideoTrack;

  // Create or tear down processor based on active mode & source stream
  useEffect(() => {
    if (!shouldProcess || !rawStream) {
      if (processorRef.current) {
        processorRef.current.destroy();
        processorRef.current = null;
      }
      setProcessedStream(null);
      return;
    }

    let processor = processorRef.current;
    if (!processor) {
      processor = new VirtualBackgroundProcessor(configRef.current);
      processorRef.current = processor;
      const out = processor.start(rawStream, configRef.current);
      if (!out) {
        processor.destroy();
        processorRef.current = null;
        setProcessedStream(null);
        setError('Your browser does not support canvas video stream capture.');
        return;
      }
      setError(null);
      setProcessedStream(out);
    } else {
      processor.setSourceStream(rawStream);
      processor.updateConfig(configRef.current);
    }
  }, [rawStream, shouldProcess]);

  // Push config changes to live processor without recreating the stream track
  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.updateConfig(config);
    }
  }, [config]);

  const setMode = useCallback(
    (mode: BackgroundEffectMode) => {
      setError(null);
      setConfig((prev) => {
        if (mode === 'image' && !prev.imageUrl) {
          const fallbackUrl = customImageUrl || BACKGROUND_PRESETS[0]?.url || null;
          const fallbackPresetId = customImageUrl ? null : BACKGROUND_PRESETS[0]?.id || null;
          return {
            ...prev,
            mode,
            imageUrl: fallbackUrl,
            presetId: fallbackPresetId,
          };
        }
        return { ...prev, mode };
      });
    },
    [customImageUrl]
  );

  const setBlurIntensity = useCallback((intensity: number) => {
    const clamped = Math.max(4, Math.min(36, Math.round(intensity)));
    setConfig((prev) => ({
      ...prev,
      mode: prev.mode === 'none' ? 'blur' : prev.mode,
      blurIntensity: clamped,
    }));
  }, []);

  const selectPreset = useCallback((presetId: string) => {
    const preset = BACKGROUND_PRESETS.find((item) => item.id === presetId);
    if (!preset) return;
    setError(null);
    setConfig((prev) => ({
      ...prev,
      mode: 'image',
      presetId: preset.id,
      imageUrl: preset.url,
    }));
  }, []);

  const uploadCustomImage = useCallback((file: File): boolean => {
    if (!ACCEPTED_BACKGROUND_MIME_TYPES.has(file.type)) {
      setError('Please upload a JPG, PNG, or WebP image.');
      return false;
    }
    if (file.size > MAX_CUSTOM_BACKGROUND_BYTES) {
      setError('Image must be 8 MB or smaller.');
      return false;
    }

    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = null;
    }

    const nextUrl = URL.createObjectURL(file);
    customObjectUrlRef.current = nextUrl;
    setCustomImageUrl(nextUrl);
    setError(null);
    setConfig((prev) => ({
      ...prev,
      mode: 'image',
      presetId: null,
      imageUrl: nextUrl,
      customImageName: file.name,
    }));
    return true;
  }, []);

  const clearCustomImage = useCallback(() => {
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = null;
    }
    setCustomImageUrl(null);
    setError(null);
    setConfig((prev) => {
      if (prev.mode === 'image' && prev.presetId === null) {
        const fallback = BACKGROUND_PRESETS[0];
        return {
          ...prev,
          presetId: fallback?.id || null,
          imageUrl: fallback?.url || null,
          customImageName: null,
        };
      }
      return {
        ...prev,
        customImageName: null,
      };
    });
  }, []);

  const resetEffects = useCallback(() => {
    setError(null);
    setConfig((prev) => ({
      ...prev,
      mode: 'none',
    }));
  }, []);

  const effectiveStream = useMemo(() => {
    if (!shouldProcess) return rawStream;
    return processedStream || rawStream;
  }, [processedStream, rawStream, shouldProcess]);

  return {
    config,
    effectiveStream,
    processedStream,
    customImageUrl,
    isProcessing: shouldProcess && Boolean(processedStream),
    error,
    setMode,
    setBlurIntensity,
    selectPreset,
    uploadCustomImage,
    clearCustomImage,
    resetEffects,
  };
}
