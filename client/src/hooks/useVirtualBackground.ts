import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ACCEPTED_BACKGROUND_MIME_TYPES,
  BACKGROUND_PRESETS,
  clampBlurIntensity,
  DEFAULT_BACKGROUND_CONFIG,
  MAX_CUSTOM_BACKGROUND_BYTES,
  MAX_PERSISTED_BG_DATA_URL_LENGTH,
  normalizeVirtualBackgroundConfig,
} from '../constants/backgrounds';
import { BackgroundEffectMode, VirtualBackgroundConfig } from '../types/nexora';
import { VirtualBackgroundProcessor } from '../webrtc/VirtualBackgroundProcessor';

export interface UseVirtualBackgroundOptions {
  enabled?: boolean;
  videoEnabled?: boolean;
  paused?: boolean;
  initialConfig?: VirtualBackgroundConfig;
  onConfigChange?: (config: VirtualBackgroundConfig) => void;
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
  selectCustomImage: () => void;
  uploadCustomImage: (file: File) => boolean;
  clearCustomImage: () => void;
  resetEffects: () => void;
}

function fileToPersistableDataUrl(file: File): Promise<string | null> {
  return new Promise((resolve) => {
    if (typeof FileReader === 'undefined') {
      resolve(null);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const rawDataUrl = typeof reader.result === 'string' ? reader.result : '';
      if (!rawDataUrl) {
        resolve(null);
        return;
      }
      if (rawDataUrl.length <= MAX_PERSISTED_BG_DATA_URL_LENGTH) {
        resolve(rawDataUrl);
        return;
      }

      // Downscale larger uploaded images so they can persist in local storage safely
      const img = new Image();
      img.onload = () => {
        try {
          const maxW = 1280;
          const scale = img.naturalWidth > maxW ? maxW / img.naturalWidth : 1;
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(160, Math.round(img.naturalWidth * scale));
          canvas.height = Math.max(90, Math.round(img.naturalHeight * scale));
          const ctx = canvas.getContext('2d');
          if (!ctx) {
            resolve(null);
            return;
          }
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const compressed = canvas.toDataURL('image/jpeg', 0.84);
          resolve(compressed.length <= MAX_PERSISTED_BG_DATA_URL_LENGTH ? compressed : null);
        } catch {
          resolve(null);
        }
      };
      img.onerror = () => resolve(null);
      img.src = rawDataUrl;
    };
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(file);
  });
}

export function useVirtualBackground(
  rawStream: MediaStream | null,
  options: UseVirtualBackgroundOptions = {}
): UseVirtualBackgroundResult {
  const {
    enabled = true,
    videoEnabled = true,
    paused = false,
    initialConfig,
    onConfigChange,
  } = options;

  const normalizedInitial = useMemo(
    () => (initialConfig ? normalizeVirtualBackgroundConfig(initialConfig) : DEFAULT_BACKGROUND_CONFIG),
    // Only normalize on initial mount unless reset externally
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  const [config, setConfig] = useState<VirtualBackgroundConfig>(normalizedInitial);
  const [customImageUrl, setCustomImageUrl] = useState<string | null>(() =>
    normalizedInitial.presetId === null && normalizedInitial.imageUrl?.startsWith('data:image/')
      ? normalizedInitial.imageUrl
      : null
  );
  const [processedStream, setProcessedStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState<string | null>(null);

  const processorRef = useRef<VirtualBackgroundProcessor | null>(null);
  const customObjectUrlRef = useRef<string | null>(null);
  const uploadEpochRef = useRef(0);
  const configRef = useRef<VirtualBackgroundConfig>(config);
  const onConfigChangeRef = useRef(onConfigChange);
  const videoEnabledRef = useRef(videoEnabled);
  const pausedRef = useRef(paused);

  configRef.current = config;
  onConfigChangeRef.current = onConfigChange;
  videoEnabledRef.current = videoEnabled;
  pausedRef.current = paused;

  const commitConfig = useCallback(
    (updater: (prev: VirtualBackgroundConfig) => VirtualBackgroundConfig) => {
      setConfig((prev) => {
        const next = updater(prev);
        if (onConfigChangeRef.current) {
          onConfigChangeRef.current(next);
        }
        return next;
      });
    },
    []
  );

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
      processor = new VirtualBackgroundProcessor(configRef.current, {
        videoEnabled: videoEnabledRef.current,
        paused: pausedRef.current,
        onImageError: () => {
          setError('Could not decode the selected background image. Please try another file.');
        },
      });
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
      processor.setVideoEnabled(videoEnabledRef.current);
      processor.setPaused(pausedRef.current);
    }
  }, [rawStream, shouldProcess]);

  // Push config changes to live processor without recreating the stream track
  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.updateConfig(config);
    }
  }, [config]);

  // Pause rendering and mute processed track when camera is off or screen sharing is active
  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.setVideoEnabled(videoEnabled);
    }
  }, [videoEnabled]);

  useEffect(() => {
    if (processorRef.current) {
      processorRef.current.setPaused(paused);
    }
  }, [paused]);

  const setMode = useCallback(
    (mode: BackgroundEffectMode) => {
      setError(null);
      commitConfig((prev) => {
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
    [commitConfig, customImageUrl]
  );

  const setBlurIntensity = useCallback(
    (intensity: number) => {
      const clamped = clampBlurIntensity(intensity);
      commitConfig((prev) => ({
        ...prev,
        mode: prev.mode === 'none' ? 'blur' : prev.mode,
        blurIntensity: clamped,
      }));
    },
    [commitConfig]
  );

  const selectPreset = useCallback(
    (presetId: string) => {
      const preset = BACKGROUND_PRESETS.find((item) => item.id === presetId);
      if (!preset) return;
      setError(null);
      commitConfig((prev) => ({
        ...prev,
        mode: 'image',
        presetId: preset.id,
        imageUrl: preset.url,
      }));
    },
    [commitConfig]
  );

  const selectCustomImage = useCallback(() => {
    if (!customImageUrl) return;
    setError(null);
    commitConfig((prev) => ({
      ...prev,
      mode: 'image',
      presetId: null,
      imageUrl: customImageUrl,
    }));
  }, [commitConfig, customImageUrl]);

  const uploadCustomImage = useCallback(
    (file: File): boolean => {
      if (!ACCEPTED_BACKGROUND_MIME_TYPES.has(file.type)) {
        setError('Please upload a JPG, PNG, or WebP image.');
        return false;
      }
      if (file.size <= 0 || file.size > MAX_CUSTOM_BACKGROUND_BYTES) {
        setError('Image must be 8 MB or smaller.');
        return false;
      }

      if (customObjectUrlRef.current) {
        URL.revokeObjectURL(customObjectUrlRef.current);
        customObjectUrlRef.current = null;
      }

      const epoch = ++uploadEpochRef.current;
      const nextUrl = URL.createObjectURL(file);
      customObjectUrlRef.current = nextUrl;
      setCustomImageUrl(nextUrl);
      setError(null);
      commitConfig((prev) => ({
        ...prev,
        mode: 'image',
        presetId: null,
        imageUrl: nextUrl,
        customImageName: file.name.slice(0, 80),
      }));

      // Persist compact DataURL representation in background if available
      void fileToPersistableDataUrl(file).then((dataUrl) => {
        if (!dataUrl || uploadEpochRef.current !== epoch) return;
        if (customObjectUrlRef.current === nextUrl) {
          URL.revokeObjectURL(nextUrl);
          customObjectUrlRef.current = null;
        }
        setCustomImageUrl(dataUrl);
        commitConfig((prev) =>
          prev.imageUrl === nextUrl
            ? {
                ...prev,
                imageUrl: dataUrl,
              }
            : prev
        );
      });

      return true;
    },
    [commitConfig]
  );

  const clearCustomImage = useCallback(() => {
    uploadEpochRef.current += 1;
    if (customObjectUrlRef.current) {
      URL.revokeObjectURL(customObjectUrlRef.current);
      customObjectUrlRef.current = null;
    }
    setCustomImageUrl(null);
    setError(null);
    commitConfig((prev) => {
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
  }, [commitConfig]);

  const resetEffects = useCallback(() => {
    setError(null);
    commitConfig((prev) => ({
      ...prev,
      mode: 'none',
    }));
  }, [commitConfig]);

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
    selectCustomImage,
    uploadCustomImage,
    clearCustomImage,
    resetEffects,
  };
}
