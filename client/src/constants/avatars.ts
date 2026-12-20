import {
  AvatarFrameRing,
  AvatarGradientId,
  AvatarIconId,
  AvatarStyle,
  ParticipantStatusBadge,
  UserAvatarConfig,
} from '../types/nexora';

export const MAX_AVATAR_DATA_URL_LENGTH = 200_000;

export interface AvatarGradientPreset {
  id: AvatarGradientId;
  label: string;
  start: string;
  end: string;
  glow: string;
}

export const AVATAR_GRADIENT_PRESETS: AvatarGradientPreset[] = [
  {
    id: 'indigo-violet',
    label: 'Midnight Indigo',
    start: '#4F46E5',
    end: '#7C3AED',
    glow: 'rgba(99, 102, 241, 0.28)',
  },
  {
    id: 'cyan-ocean',
    label: 'Cyan Aurora',
    start: '#0891B2',
    end: '#2563EB',
    glow: 'rgba(34, 211, 238, 0.26)',
  },
  {
    id: 'emerald-mint',
    label: 'Emerald Studio',
    start: '#059669',
    end: '#0D9488',
    glow: 'rgba(16, 185, 129, 0.25)',
  },
  {
    id: 'amber-solar',
    label: 'Solar Amber',
    start: '#D97706',
    end: '#EA580C',
    glow: 'rgba(245, 158, 11, 0.25)',
  },
  {
    id: 'rose-crimson',
    label: 'Rose Quartz',
    start: '#E11D48',
    end: '#9333EA',
    glow: 'rgba(244, 63, 94, 0.25)',
  },
  {
    id: 'slate-obsidian',
    label: 'Obsidian Steel',
    start: '#334155',
    end: '#1E293B',
    glow: 'rgba(148, 163, 184, 0.2)',
  },
  {
    id: 'aurora-prism',
    label: 'Prism Dusk',
    start: '#06B6D4',
    end: '#EC4899',
    glow: 'rgba(236, 72, 153, 0.24)',
  },
];

export const AVATAR_ICON_OPTIONS: Array<{ id: AvatarIconId; label: string }> = [
  { id: 'sparkles', label: 'Starlight' },
  { id: 'headphones', label: 'Audio' },
  { id: 'code', label: 'Builder' },
  { id: 'compass', label: 'Navigator' },
  { id: 'palette', label: 'Studio' },
  { id: 'shield', label: 'Host Guard' },
  { id: 'zap', label: 'Spark' },
  { id: 'flame', label: 'Focus' },
];

export const AVATAR_FRAME_OPTIONS: Array<{ id: AvatarFrameRing; label: string }> = [
  { id: 'aurora', label: 'Breathing Halo' },
  { id: 'pulse', label: 'Sonic Ring' },
  { id: 'prism', label: 'Orbital Accent' },
  { id: 'none', label: 'Minimal' },
];

export const PARTICIPANT_STATUS_OPTIONS: Array<{
  id: ParticipantStatusBadge;
  label: string;
  shortLabel: string;
  description: string;
}> = [
  {
    id: 'active',
    label: 'Ready',
    shortLabel: 'Ready',
    description: 'Available and actively following the conversation.',
  },
  {
    id: 'listening',
    label: 'Listen Only',
    shortLabel: 'Listening',
    description: 'Camera off while tuning in via audio.',
  },
  {
    id: 'focus',
    label: 'Deep Focus',
    shortLabel: 'Focus',
    description: 'Taking notes or working silently in session.',
  },
  {
    id: 'brb',
    label: 'Be Right Back',
    shortLabel: 'BRB',
    description: 'Stepped away briefly from desk.',
  },
  {
    id: 'presenting',
    label: 'Presenting',
    shortLabel: 'Presenting',
    description: 'Leading discussion or screen sharing.',
  },
];

export const DEFAULT_USER_AVATAR: UserAvatarConfig = {
  style: 'initials',
  gradientId: 'indigo-violet',
  iconId: 'sparkles',
  frameRing: 'aurora',
  customImageUrl: null,
};

export const DEFAULT_PARTICIPANT_STATUS: ParticipantStatusBadge = 'active';

const VALID_STYLES = new Set<AvatarStyle>(['initials', 'badge-icon', 'custom']);
const VALID_GRADIENTS = new Set<AvatarGradientId>(AVATAR_GRADIENT_PRESETS.map((g) => g.id));
const VALID_ICONS = new Set<AvatarIconId>(AVATAR_ICON_OPTIONS.map((i) => i.id));
const VALID_RINGS = new Set<AvatarFrameRing>(AVATAR_FRAME_OPTIONS.map((r) => r.id));
const VALID_STATUSES = new Set<ParticipantStatusBadge>(
  PARTICIPANT_STATUS_OPTIONS.map((s) => s.id)
);

const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

export function isValidAvatarDataUrl(url: string | null | undefined): url is string {
  if (!url || typeof url !== 'string') return false;
  if (url.length > MAX_AVATAR_DATA_URL_LENGTH) return false;
  return SAFE_AVATAR_DATA_URL_RE.test(url);
}

export function normalizeUserAvatarConfig(raw?: Partial<UserAvatarConfig> | null): UserAvatarConfig {
  const style: AvatarStyle = raw?.style && VALID_STYLES.has(raw.style) ? raw.style : 'initials';
  const gradientId: AvatarGradientId =
    raw?.gradientId && VALID_GRADIENTS.has(raw.gradientId) ? raw.gradientId : 'indigo-violet';
  const iconId: AvatarIconId =
    raw?.iconId && VALID_ICONS.has(raw.iconId) ? raw.iconId : 'sparkles';
  const frameRing: AvatarFrameRing =
    raw?.frameRing && VALID_RINGS.has(raw.frameRing) ? raw.frameRing : 'aurora';
  const customImageUrl = isValidAvatarDataUrl(raw?.customImageUrl) ? raw.customImageUrl : null;

  return {
    style: style === 'custom' && !customImageUrl ? 'initials' : style,
    gradientId,
    iconId,
    frameRing,
    customImageUrl,
  };
}

export function normalizeParticipantStatus(
  raw?: ParticipantStatusBadge | string | null
): ParticipantStatusBadge {
  if (raw && VALID_STATUSES.has(raw as ParticipantStatusBadge)) {
    return raw as ParticipantStatusBadge;
  }
  return DEFAULT_PARTICIPANT_STATUS;
}

export function resolveAvatarGradient(gradientId?: AvatarGradientId): AvatarGradientPreset {
  return (
    AVATAR_GRADIENT_PRESETS.find((g) => g.id === gradientId) || AVATAR_GRADIENT_PRESETS[0]
  );
}

export async function processUploadedAvatarImage(file: File): Promise<string> {
  const allowedTypes = ['image/png', 'image/jpeg', 'image/webp'];
  if (!allowedTypes.includes(file.type)) {
    throw new Error('Please upload a PNG, JPG, or WebP image.');
  }
  if (file.size > 5 * 1024 * 1024) {
    throw new Error('Avatar image must be 5 MB or smaller.');
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to read image file.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read the selected image.'));
    reader.readAsDataURL(file);
  });

  if (typeof document === 'undefined') {
    if (!isValidAvatarDataUrl(dataUrl)) {
      throw new Error('Image payload is too large for browser avatar storage.');
    }
    return dataUrl;
  }

  return await new Promise<string>((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      try {
        const size = 192;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas compression unavailable in this browser.'));
          return;
        }
        const minSide = Math.min(img.width, img.height);
        const sx = Math.max(0, (img.width - minSide) / 2);
        const sy = Math.max(0, (img.height - minSide) / 2);
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);

        let encoded = canvas.toDataURL('image/webp', 0.86);
        if (!isValidAvatarDataUrl(encoded)) {
          encoded = canvas.toDataURL('image/jpeg', 0.84);
        }
        if (!isValidAvatarDataUrl(encoded)) {
          reject(new Error('Compressed avatar exceeded size limit. Choose a smaller image.'));
          return;
        }
        resolve(encoded);
      } catch {
        reject(new Error('Unable to process avatar image.'));
      }
    };
    img.onerror = () => reject(new Error('Unsupported or corrupted image file.'));
    img.src = dataUrl;
  });
}
