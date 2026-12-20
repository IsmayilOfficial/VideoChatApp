import architecturalSlateImg from '../assets/images/bg_architectural_slate.jpg';
import botanicalGlassImg from '../assets/images/bg_botanical_glass.jpg';
import midnightLoungeImg from '../assets/images/bg_midnight_lounge.jpg';
import minimalStudioImg from '../assets/images/bg_minimal_studio.jpg';
import {
  RoomAccentPresetId,
  RoomThemeConfig,
  RoomWallpaperId,
} from '../types/nexora';

export interface RoomAccentTheme {
  id: Exclude<RoomAccentPresetId, 'custom'>;
  label: string;
  subtitle: string;
  startColor: string;
  endColor: string;
}

export interface RoomWallpaperPreset {
  id: Exclude<RoomWallpaperId, 'custom'>;
  label: string;
  subtitle: string;
  imageUrl: string | null;
  meshBackground: string;
}

export const ROOM_ACCENT_THEMES: RoomAccentTheme[] = [
  {
    id: 'midnight-indigo',
    label: 'Midnight Indigo',
    subtitle: 'Signature indigo to cyan',
    startColor: '#4F46E5',
    endColor: '#06B6D4',
  },
  {
    id: 'cyan-aurora',
    label: 'Cyan Aurora',
    subtitle: 'Crisp glacier teal',
    startColor: '#0284C7',
    endColor: '#2DD4BF',
  },
  {
    id: 'emerald-studio',
    label: 'Emerald Studio',
    subtitle: 'Calm sage & forest',
    startColor: '#059669',
    endColor: '#10B981',
  },
  {
    id: 'amber-ember',
    label: 'Amber Ember',
    subtitle: 'Warm copper & gold',
    startColor: '#D97706',
    endColor: '#F97316',
  },
  {
    id: 'rose-quartz',
    label: 'Rose Quartz',
    subtitle: 'Editorial coral & plum',
    startColor: '#E11D48',
    endColor: '#EC4899',
  },
  {
    id: 'violet-nebula',
    label: 'Violet Nebula',
    subtitle: 'Deep iris & electric sky',
    startColor: '#7C3AED',
    endColor: '#38BDF8',
  },
];

export const ROOM_WALLPAPERS: RoomWallpaperPreset[] = [
  {
    id: 'none',
    label: 'Midnight Canvas',
    subtitle: 'Clean dark studio',
    imageUrl: null,
    meshBackground: 'linear-gradient(145deg, #070913 0%, #0C1224 100%)',
  },
  {
    id: 'midnight-lounge',
    label: 'Midnight Lounge',
    subtitle: 'Executive skyline',
    imageUrl: midnightLoungeImg,
    meshBackground: 'linear-gradient(135deg, #0b1021 0%, #192447 55%, #070913 100%)',
  },
  {
    id: 'architectural-slate',
    label: 'Architectural Slate',
    subtitle: 'Matte walls & glow',
    imageUrl: architecturalSlateImg,
    meshBackground: 'linear-gradient(135deg, #14192b 0%, #242d4c 55%, #0c101d 100%)',
  },
  {
    id: 'minimal-studio',
    label: 'Minimal Studio',
    subtitle: 'Warm walnut & light',
    imageUrl: minimalStudioImg,
    meshBackground: 'linear-gradient(135deg, #27221d 0%, #3d352e 55%, #19181a 100%)',
  },
  {
    id: 'botanical-glass',
    label: 'Botanical Glass',
    subtitle: 'Sunlit greenery',
    imageUrl: botanicalGlassImg,
    meshBackground: 'linear-gradient(135deg, #213028 0%, #344a3f 55%, #161f1b 100%)',
  },
  {
    id: 'obsidian-mesh',
    label: 'Obsidian Mesh',
    subtitle: 'Subtle midnight waves',
    imageUrl: null,
    meshBackground:
      'radial-gradient(circle at 18% 20%, rgba(79, 70, 229, 0.34), transparent 45%), radial-gradient(circle at 82% 78%, rgba(6, 182, 212, 0.28), transparent 48%), linear-gradient(145deg, #070913 0%, #111831 55%, #070913 100%)',
  },
  {
    id: 'aurora-horizon',
    label: 'Aurora Horizon',
    subtitle: 'Nordic twilight drift',
    imageUrl: null,
    meshBackground:
      'radial-gradient(circle at 22% 18%, rgba(16, 185, 129, 0.28), transparent 44%), radial-gradient(circle at 76% 28%, rgba(56, 189, 248, 0.26), transparent 48%), linear-gradient(160deg, #060b16 0%, #0f1b2d 55%, #070913 100%)',
  },
];

export const BACKDROP_BLUR_OPTIONS: Array<{ label: string; value: number }> = [
  { label: 'Sharp', value: 0 },
  { label: 'Soft', value: 8 },
  { label: 'Frosted', value: 18 },
];

export const DEFAULT_ROOM_THEME: RoomThemeConfig = {
  accentId: 'midnight-indigo',
  customStartColor: '#4F46E5',
  customEndColor: '#06B6D4',
  wallpaperId: 'none',
  customWallpaperUrl: null,
  customWallpaperName: null,
  backdropDimPct: 68,
  backdropBlurPx: 0,
};

export const ACCEPTED_WALLPAPER_MIME_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
]);

export const MAX_CUSTOM_WALLPAPER_BYTES = 8 * 1024 * 1024;
export const MAX_PERSISTED_DATA_URL_LENGTH = 900_000;

const HEX_COLOR_RE = /^#[0-9a-fA-F]{6}$/;

export function sanitizeHexColor(value: unknown, fallback: string): string {
  if (typeof value === 'string' && HEX_COLOR_RE.test(value.trim())) {
    return value.trim().toUpperCase();
  }
  return fallback;
}

export function isSafeWallpaperImageUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  return (
    trimmed.startsWith('blob:') ||
    /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(trimmed)
  );
}

export function normalizeRoomThemeConfig(raw?: Partial<RoomThemeConfig> | null): RoomThemeConfig {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ROOM_THEME };
  }

  const validAccentIds = new Set<RoomAccentPresetId>([
    ...ROOM_ACCENT_THEMES.map((t) => t.id),
    'custom',
  ]);
  const validWallpaperIds = new Set<RoomWallpaperId>([
    ...ROOM_WALLPAPERS.map((w) => w.id),
    'custom',
  ]);

  const accentId: RoomAccentPresetId = validAccentIds.has(raw.accentId as RoomAccentPresetId)
    ? (raw.accentId as RoomAccentPresetId)
    : DEFAULT_ROOM_THEME.accentId;

  const customWallpaperUrl = isSafeWallpaperImageUrl(raw.customWallpaperUrl)
    ? raw.customWallpaperUrl
    : null;

  let wallpaperId: RoomWallpaperId = validWallpaperIds.has(raw.wallpaperId as RoomWallpaperId)
    ? (raw.wallpaperId as RoomWallpaperId)
    : DEFAULT_ROOM_THEME.wallpaperId;

  if (wallpaperId === 'custom' && !customWallpaperUrl) {
    wallpaperId = DEFAULT_ROOM_THEME.wallpaperId;
  }

  const rawDim = typeof raw.backdropDimPct === 'number' && Number.isFinite(raw.backdropDimPct)
    ? Math.round(raw.backdropDimPct)
    : DEFAULT_ROOM_THEME.backdropDimPct;
  const backdropDimPct = Math.max(35, Math.min(92, rawDim));

  const rawBlur = typeof raw.backdropBlurPx === 'number' && Number.isFinite(raw.backdropBlurPx)
    ? Math.round(raw.backdropBlurPx)
    : DEFAULT_ROOM_THEME.backdropBlurPx;
  const backdropBlurPx = Math.max(0, Math.min(24, rawBlur));

  return {
    accentId,
    customStartColor: sanitizeHexColor(raw.customStartColor, DEFAULT_ROOM_THEME.customStartColor),
    customEndColor: sanitizeHexColor(raw.customEndColor, DEFAULT_ROOM_THEME.customEndColor),
    wallpaperId,
    customWallpaperUrl,
    customWallpaperName:
      typeof raw.customWallpaperName === 'string' && raw.customWallpaperName.trim()
        ? raw.customWallpaperName.trim().slice(0, 80)
        : null,
    backdropDimPct,
    backdropBlurPx,
  };
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

export interface ResolvedRoomThemeAppearance {
  accentLabel: string;
  startColor: string;
  endColor: string;
  accentGradient: string;
  ambientGlowGradient: string;
  accentSoftBg: string;
  accentBorderColor: string;
  wallpaperLabel: string;
  wallpaperImageUrl: string | null;
  wallpaperMeshBackground: string;
  hasCustomBackdrop: boolean;
  scrimOpacity: number;
  blurPx: number;
}

export function resolveRoomThemeAppearance(
  config?: Partial<RoomThemeConfig> | null
): ResolvedRoomThemeAppearance {
  const theme = normalizeRoomThemeConfig(config);
  const presetAccent =
    theme.accentId === 'custom'
      ? null
      : ROOM_ACCENT_THEMES.find((item) => item.id === theme.accentId) || ROOM_ACCENT_THEMES[0];

  const startColor = presetAccent ? presetAccent.startColor : theme.customStartColor;
  const endColor = presetAccent ? presetAccent.endColor : theme.customEndColor;
  const accentLabel = presetAccent ? presetAccent.label : 'Custom Gradient';
  const accentGradient = `linear-gradient(135deg, ${startColor} 0%, ${endColor} 100%)`;
  const ambientGlowGradient = `radial-gradient(circle at 15% 15%, ${hexToRgba(
    startColor,
    0.26
  )}, transparent 48%), radial-gradient(circle at 85% 85%, ${hexToRgba(
    endColor,
    0.22
  )}, transparent 50%)`;

  if (theme.wallpaperId === 'custom' && theme.customWallpaperUrl) {
    return {
      accentLabel,
      startColor,
      endColor,
      accentGradient,
      ambientGlowGradient,
      accentSoftBg: hexToRgba(startColor, 0.22),
      accentBorderColor: hexToRgba(endColor, 0.55),
      wallpaperLabel: theme.customWallpaperName || 'Custom Wallpaper',
      wallpaperImageUrl: theme.customWallpaperUrl,
      wallpaperMeshBackground: ROOM_WALLPAPERS[0].meshBackground,
      hasCustomBackdrop: true,
      scrimOpacity: theme.backdropDimPct / 100,
      blurPx: theme.backdropBlurPx,
    };
  }

  const presetWallpaper =
    ROOM_WALLPAPERS.find((w) => w.id === theme.wallpaperId) || ROOM_WALLPAPERS[0];

  return {
    accentLabel,
    startColor,
    endColor,
    accentGradient,
    ambientGlowGradient,
    accentSoftBg: hexToRgba(startColor, 0.22),
    accentBorderColor: hexToRgba(endColor, 0.55),
    wallpaperLabel: presetWallpaper.label,
    wallpaperImageUrl: presetWallpaper.imageUrl,
    wallpaperMeshBackground: presetWallpaper.meshBackground,
    hasCustomBackdrop: presetWallpaper.id !== 'none',
    scrimOpacity: theme.backdropDimPct / 100,
    blurPx: theme.backdropBlurPx,
  };
}
