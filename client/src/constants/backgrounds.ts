import architecturalSlateImg from '../assets/images/bg_architectural_slate.jpg';
import botanicalGlassImg from '../assets/images/bg_botanical_glass.jpg';
import midnightLoungeImg from '../assets/images/bg_midnight_lounge.jpg';
import minimalStudioImg from '../assets/images/bg_minimal_studio.jpg';
import { BackgroundPreset, VirtualBackgroundConfig } from '../types/nexora';

export const BACKGROUND_PRESETS: BackgroundPreset[] = [
  {
    id: 'minimal-studio',
    label: 'Minimal Studio',
    subtitle: 'Warm walnut & soft daylight',
    url: minimalStudioImg,
    fallbackGradient: 'linear-gradient(135deg, #27221d 0%, #3d352e 55%, #19181a 100%)',
  },
  {
    id: 'midnight-lounge',
    label: 'Midnight Lounge',
    subtitle: 'Executive twilight skyline',
    url: midnightLoungeImg,
    fallbackGradient: 'linear-gradient(135deg, #0b1021 0%, #192447 55%, #070913 100%)',
  },
  {
    id: 'botanical-glass',
    label: 'Botanical Glass',
    subtitle: 'Sunlit linen & greenery',
    url: botanicalGlassImg,
    fallbackGradient: 'linear-gradient(135deg, #213028 0%, #344a3f 55%, #161f1b 100%)',
  },
  {
    id: 'architectural-slate',
    label: 'Architectural Slate',
    subtitle: 'Matte walls & indigo glow',
    url: architecturalSlateImg,
    fallbackGradient: 'linear-gradient(135deg, #14192b 0%, #242d4c 55%, #0c101d 100%)',
  },
];

export const BLUR_INTENSITY_OPTIONS: Array<{ label: string; value: number }> = [
  { label: 'Light', value: 8 },
  { label: 'Medium', value: 14 },
  { label: 'Strong', value: 22 },
];

export const DEFAULT_BACKGROUND_CONFIG: VirtualBackgroundConfig = {
  mode: 'none',
  blurIntensity: 14,
  presetId: null,
  imageUrl: null,
  customImageName: null,
};

export const ACCEPTED_BACKGROUND_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_CUSTOM_BACKGROUND_BYTES = 8 * 1024 * 1024;
export const MAX_PERSISTED_BG_DATA_URL_LENGTH = 900 * 1024;

export function clampBlurIntensity(value: number): number {
  if (!Number.isFinite(value)) return DEFAULT_BACKGROUND_CONFIG.blurIntensity;
  return Math.max(4, Math.min(36, Math.round(value)));
}

export function normalizeVirtualBackgroundConfig(
  raw?: Partial<VirtualBackgroundConfig> | null
): VirtualBackgroundConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_BACKGROUND_CONFIG };
  }

  const mode =
    raw.mode === 'none' || raw.mode === 'blur' || raw.mode === 'image'
      ? raw.mode
      : DEFAULT_BACKGROUND_CONFIG.mode;

  const blurIntensity = clampBlurIntensity(
    typeof raw.blurIntensity === 'number' ? raw.blurIntensity : DEFAULT_BACKGROUND_CONFIG.blurIntensity
  );

  const matchedPreset =
    typeof raw.presetId === 'string'
      ? BACKGROUND_PRESETS.find((preset) => preset.id === raw.presetId) || null
      : null;

  if (matchedPreset) {
    return {
      mode,
      blurIntensity,
      presetId: matchedPreset.id,
      imageUrl: matchedPreset.url,
      customImageName:
        typeof raw.customImageName === 'string' ? raw.customImageName.slice(0, 80) : null,
    };
  }

  const safeCustomUrl =
    typeof raw.imageUrl === 'string' &&
    raw.imageUrl.startsWith('data:image/') &&
    raw.imageUrl.length <= MAX_PERSISTED_BG_DATA_URL_LENGTH
      ? raw.imageUrl
      : null;

  if (mode === 'image' && !safeCustomUrl) {
    const fallback = BACKGROUND_PRESETS[0];
    return {
      mode: 'image',
      blurIntensity,
      presetId: fallback?.id || null,
      imageUrl: fallback?.url || null,
      customImageName: null,
    };
  }

  return {
    mode,
    blurIntensity,
    presetId: null,
    imageUrl: safeCustomUrl,
    customImageName:
      safeCustomUrl && typeof raw.customImageName === 'string'
        ? raw.customImageName.slice(0, 80)
        : null,
  };
}
