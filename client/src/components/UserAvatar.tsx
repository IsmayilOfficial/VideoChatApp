import React, { useEffect, useState } from 'react';
import {
  Code2,
  Coffee,
  Compass,
  Flame,
  Hand,
  Headphones,
  MicOff,
  Monitor,
  Palette,
  Presentation,
  Radio,
  ShieldCheck,
  Sparkles,
  Target,
  Zap,
} from 'lucide-react';
import {
  normalizeParticipantStatus,
  normalizeUserAvatarConfig,
  resolveAvatarGradient,
} from '../constants/avatars';
import {
  AvatarIconId,
  ParticipantStatusBadge,
  UserAvatarConfig,
} from '../types/nexora';
import { getInitials } from '../utils/formatters';

export type AvatarSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

const SIZE_CLASSES: Record<
  AvatarSize,
  { container: string; text: string; icon: string; dot: string }
> = {
  xs: {
    container: 'h-7 w-7',
    text: 'text-[11px]',
    icon: 'h-3.5 w-3.5',
    dot: 'h-2.5 w-2.5',
  },
  sm: {
    container: 'h-9 w-9',
    text: 'text-xs',
    icon: 'h-4 w-4',
    dot: 'h-2.5 w-2.5',
  },
  md: {
    container: 'h-14 w-14',
    text: 'text-lg',
    icon: 'h-6 w-6',
    dot: 'h-3.5 w-3.5',
  },
  lg: {
    container: 'h-16 w-16',
    text: 'text-xl',
    icon: 'h-7 w-7',
    dot: 'h-3.5 w-3.5',
  },
  xl: {
    container: 'h-20 w-20',
    text: 'text-2xl',
    icon: 'h-9 w-9',
    dot: 'h-4 w-4',
  },
};

export function renderAvatarIcon(iconId: AvatarIconId, className: string): React.ReactNode {
  switch (iconId) {
    case 'headphones':
      return <Headphones className={className} />;
    case 'code':
      return <Code2 className={className} />;
    case 'compass':
      return <Compass className={className} />;
    case 'palette':
      return <Palette className={className} />;
    case 'shield':
      return <ShieldCheck className={className} />;
    case 'zap':
      return <Zap className={className} />;
    case 'flame':
      return <Flame className={className} />;
    case 'sparkles':
    default:
      return <Sparkles className={className} />;
  }
}

interface UserAvatarProps {
  name: string;
  avatar?: Partial<UserAvatarConfig> | null;
  statusBadge?: ParticipantStatusBadge;
  size?: AvatarSize;
  speaking?: boolean;
  handRaised?: boolean;
  showStatusDot?: boolean;
  animatedRing?: boolean;
  className?: string;
}

export const UserAvatar: React.FC<UserAvatarProps> = ({
  name,
  avatar,
  statusBadge = 'active',
  size = 'md',
  speaking = false,
  handRaised = false,
  showStatusDot = false,
  animatedRing = true,
  className = '',
}) => {
  const normalized = normalizeUserAvatarConfig(avatar);
  const normalizedStatus = normalizeParticipantStatus(statusBadge);
  const gradient = resolveAvatarGradient(normalized.gradientId);
  const metrics = SIZE_CLASSES[size];
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [normalized.customImageUrl]);

  const showCustomImage =
    normalized.style === 'custom' && Boolean(normalized.customImageUrl) && !imgError;

  const ringMode = animatedRing ? normalized.frameRing : 'none';
  const showAnimatedHalo = ringMode !== 'none' || speaking || handRaised;

  const dotColorClass = speaking
    ? 'bg-cyan-400'
    : handRaised || normalizedStatus === 'brb'
      ? 'bg-amber-400'
      : normalizedStatus === 'focus'
        ? 'bg-violet-400'
        : normalizedStatus === 'listening'
          ? 'bg-sky-400'
          : normalizedStatus === 'presenting'
            ? 'bg-indigo-400'
            : 'bg-emerald-400';

  return (
    <div
      data-avatar-style={showCustomImage ? 'custom' : normalized.style}
      data-avatar-gradient={normalized.gradientId}
      className={`relative inline-flex shrink-0 items-center justify-center select-none ${metrics.container} ${className}`}
    >
      {/* Animated Frame Halo */}
      {showAnimatedHalo && (
        <>
          {(ringMode === 'aurora' || speaking) && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1.5 rounded-full animate-nexora-halo motion-reduce:animate-none"
              style={{
                background: speaking
                  ? 'radial-gradient(circle, rgba(34,211,238,0.42) 0%, rgba(99,102,241,0.08) 70%, transparent 100%)'
                  : `radial-gradient(circle, ${gradient.glow} 0%, transparent 72%)`,
              }}
            />
          )}

          {(ringMode === 'pulse' || speaking || handRaised) && (
            <span
              aria-hidden="true"
              className={`pointer-events-none absolute -inset-1 rounded-full border-2 animate-nexora-sonic motion-reduce:animate-none ${
                speaking
                  ? 'border-cyan-400/75'
                  : handRaised
                    ? 'border-amber-400/75'
                    : 'border-indigo-400/55'
              }`}
            />
          )}

          {ringMode === 'prism' && (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute -inset-1 rounded-full p-[2px] animate-nexora-orbital motion-reduce:animate-none"
              style={{
                background: `conic-gradient(from 0deg, ${gradient.start}, ${gradient.end}, rgba(255,255,255,0.45), ${gradient.start})`,
                WebkitMask:
                  'linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)',
                WebkitMaskComposite: 'xor',
                maskComposite: 'exclude',
              }}
            />
          )}
        </>
      )}

      {/* Avatar Body */}
      <div
        className={`relative z-10 flex h-full w-full items-center justify-center overflow-hidden rounded-full border font-display font-semibold text-white shadow-inner transition-transform duration-200 ${
          speaking
            ? 'border-cyan-300/80 ring-2 ring-cyan-400/35'
            : handRaised
              ? 'border-amber-300/75 ring-2 ring-amber-400/25'
              : 'border-white/20'
        }`}
        style={
          showCustomImage
            ? { backgroundColor: '#111827' }
            : {
                backgroundImage: `linear-gradient(135deg, ${gradient.start}, ${gradient.end})`,
              }
        }
      >
        {showCustomImage ? (
          <img
            src={normalized.customImageUrl!}
            alt={`${name} avatar`}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="h-full w-full object-cover"
          />
        ) : normalized.style === 'badge-icon' ? (
          <span className="flex items-center justify-center drop-shadow-sm">
            {renderAvatarIcon(normalized.iconId, metrics.icon)}
          </span>
        ) : (
          <span className={`${metrics.text} tracking-tight drop-shadow-sm`}>
            {getInitials(name)}
          </span>
        )}
      </div>

      {/* Optional corner status dot */}
      {showStatusDot && (
        <span
          aria-hidden="true"
          className={`absolute -bottom-0.5 -right-0.5 z-20 flex items-center justify-center rounded-full border-2 border-[#0B0F1E] ${metrics.dot} ${dotColorClass}`}
        >
          {(speaking || normalizedStatus === 'presenting') && (
            <span
              className={`absolute inset-0 rounded-full animate-ping motion-reduce:animate-none opacity-75 ${dotColorClass}`}
            />
          )}
        </span>
      )}
    </div>
  );
};

interface AnimatedStatusBadgeProps {
  statusBadge?: ParticipantStatusBadge;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  handRaised?: boolean;
  isSpeaking?: boolean;
  activeSpeaker?: boolean;
  screenSharing?: boolean;
  compact?: boolean;
  className?: string;
}

export const AnimatedStatusBadge: React.FC<AnimatedStatusBadgeProps> = ({
  statusBadge = 'active',
  audioEnabled = true,
  handRaised = false,
  isSpeaking = false,
  activeSpeaker = false,
  screenSharing = false,
  compact = false,
  className = '',
}) => {
  const normalizedStatus = normalizeParticipantStatus(statusBadge);
  const speakingNow = (activeSpeaker || isSpeaking) && audioEnabled;

  let toneClass =
    'border-emerald-400/35 bg-emerald-500/15 text-emerald-200';
  let pulseColor = 'bg-emerald-400';
  let label = compact ? 'Ready' : 'Ready';
  let keyState = 'active';
  let icon: React.ReactNode = <Radio className="h-3 w-3 shrink-0" />;
  let showBars = false;

  if (speakingNow) {
    keyState = 'speaking';
    toneClass = 'border-cyan-400/50 bg-cyan-500/20 text-cyan-100';
    pulseColor = 'bg-cyan-300';
    label = 'Speaking';
    showBars = true;
  } else if (handRaised) {
    keyState = 'hand-raised';
    toneClass = 'border-amber-400/50 bg-amber-500/20 text-amber-100';
    pulseColor = 'bg-amber-300';
    label = compact ? 'Hand' : 'Hand Raised';
    icon = <Hand className="h-3 w-3 shrink-0 animate-bounce motion-reduce:animate-none" />;
  } else if (screenSharing) {
    keyState = 'sharing';
    toneClass = 'border-cyan-400/45 bg-cyan-500/20 text-cyan-100';
    pulseColor = 'bg-cyan-300';
    label = compact ? 'Sharing' : 'Presenting';
    icon = <Monitor className="h-3 w-3 shrink-0" />;
  } else if (normalizedStatus === 'brb') {
    keyState = 'brb';
    toneClass = 'border-amber-400/40 bg-amber-500/15 text-amber-200';
    pulseColor = 'bg-amber-400';
    label = compact ? 'BRB' : 'Be Right Back';
    icon = <Coffee className="h-3 w-3 shrink-0" />;
  } else if (normalizedStatus === 'focus') {
    keyState = 'focus';
    toneClass = 'border-violet-400/40 bg-violet-500/15 text-violet-200';
    pulseColor = 'bg-violet-400';
    label = compact ? 'Focus' : 'Deep Focus';
    icon = <Target className="h-3 w-3 shrink-0" />;
  } else if (normalizedStatus === 'listening') {
    keyState = 'listening';
    toneClass = 'border-sky-400/40 bg-sky-500/15 text-sky-200';
    pulseColor = 'bg-sky-400';
    label = compact ? 'Listening' : 'Listen Only';
    icon = <Headphones className="h-3 w-3 shrink-0" />;
  } else if (normalizedStatus === 'presenting') {
    keyState = 'presenting';
    toneClass = 'border-indigo-400/45 bg-indigo-500/20 text-indigo-100';
    pulseColor = 'bg-indigo-300';
    label = 'Presenting';
    icon = <Presentation className="h-3 w-3 shrink-0" />;
  } else if (!audioEnabled) {
    keyState = 'muted';
    toneClass = 'border-rose-400/35 bg-rose-500/15 text-rose-200';
    pulseColor = 'bg-rose-400';
    label = compact ? 'Muted' : 'Mic Muted';
    icon = <MicOff className="h-3 w-3 shrink-0" />;
  }

  return (
    <span
      data-status-badge={keyState}
      aria-label={`Participant status: ${label}`}
      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-medium backdrop-blur-sm whitespace-nowrap transition-colors ${toneClass} ${className}`}
    >
      {showBars ? (
        <span aria-hidden="true" className="inline-flex h-3 items-end gap-0.5">
          <span
            className="w-0.5 h-2.5 rounded-full bg-cyan-300 origin-bottom animate-nexora-bar motion-reduce:animate-none"
            style={{ animationDelay: '0ms' }}
          />
          <span
            className="w-0.5 h-3 rounded-full bg-cyan-200 origin-bottom animate-nexora-bar motion-reduce:animate-none"
            style={{ animationDelay: '180ms' }}
          />
          <span
            className="w-0.5 h-2 rounded-full bg-cyan-300 origin-bottom animate-nexora-bar motion-reduce:animate-none"
            style={{ animationDelay: '340ms' }}
          />
        </span>
      ) : (
        <span className="relative inline-flex h-2 w-2 items-center justify-center shrink-0">
          {keyState !== 'muted' && (
            <span
              aria-hidden="true"
              className={`absolute inset-0 rounded-full animate-ping motion-reduce:animate-none opacity-70 ${pulseColor}`}
            />
          )}
          <span className={`relative h-1.5 w-1.5 rounded-full ${pulseColor}`} />
        </span>
      )}
      {!showBars && icon}
      <span>{label}</span>
    </span>
  );
};
