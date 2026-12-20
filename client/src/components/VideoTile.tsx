import React, { useEffect, useRef } from 'react';
import {
  Hand,
  Mic,
  MicOff,
  Monitor,
  PictureInPicture2,
  Pin,
  PinOff,
  VideoOff,
} from 'lucide-react';
import { resolveAvatarGradient } from '../constants/avatars';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { ParticipantStatusBadge, UserAvatarConfig } from '../types/nexora';
import { AudioLevelIndicator } from './AudioLevelIndicator';
import { AnimatedStatusBadge, UserAvatar } from './UserAvatar';

interface VideoTileProps {
  stream: MediaStream | null;
  audioLevelStream?: MediaStream | null;
  name: string;
  avatar?: UserAvatarConfig | null;
  statusBadge?: ParticipantStatusBadge;
  isLocal?: boolean;
  muted?: boolean;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  screenSharing?: boolean;
  isHost?: boolean;
  handRaised?: boolean;
  activeSpeaker?: boolean;
  onAudioActivity?: (level: number, isSpeaking: boolean) => void;
  pinned?: boolean;
  onTogglePin?: () => void;
  audioOutputId?: string;
  compact?: boolean;
  className?: string;
}

export const VideoTile: React.FC<VideoTileProps> = ({
  stream,
  audioLevelStream,
  name,
  avatar,
  statusBadge = 'active',
  isLocal = false,
  muted = false,
  audioEnabled = true,
  videoEnabled = true,
  screenSharing = false,
  isHost = false,
  handRaised = false,
  activeSpeaker = false,
  onAudioActivity,
  pinned = false,
  onTogglePin,
  audioOutputId,
  compact = false,
  className = '',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const { level: audioLevel, isSpeaking } = useAudioLevel(
    audioLevelStream ?? stream,
    audioEnabled
  );

  const onAudioActivityRef = useRef(onAudioActivity);
  onAudioActivityRef.current = onAudioActivity;

  useEffect(() => {
    onAudioActivityRef.current?.(audioLevel, isSpeaking && audioEnabled);
  }, [audioEnabled, audioLevel, isSpeaking]);

  const hasLiveVideoTrack =
    Boolean(stream) &&
    stream!.getVideoTracks().some((t) => t.readyState === 'live') &&
    (videoEnabled || screenSharing);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;
    if (el.srcObject !== stream) {
      el.srcObject = stream || null;
    }
    if (audioOutputId && !muted) {
      const sinkEl = el as HTMLVideoElement & { setSinkId?: (id: string) => Promise<void> };
      if (typeof sinkEl.setSinkId === 'function') {
        void sinkEl.setSinkId(audioOutputId).catch(() => {});
      }
    }
  }, [stream, audioOutputId, muted]);

  const supportsPiP =
    !isLocal &&
    hasLiveVideoTrack &&
    typeof document !== 'undefined' &&
    Boolean(document.pictureInPictureEnabled);

  const handleTogglePiP = async () => {
    const el = videoRef.current;
    if (!el) return;
    try {
      if (document.pictureInPictureElement === el) {
        await document.exitPictureInPicture();
      } else if (document.pictureInPictureEnabled) {
        await el.requestPictureInPicture();
      }
    } catch {
      // Ignore PiP rejection
    }
  };

  const isHighlightedSpeaker = (activeSpeaker || isSpeaking) && audioEnabled;
  const avatarGradient = resolveAvatarGradient(avatar?.gradientId);

  return (
    <div
      data-active-speaker={activeSpeaker && audioEnabled ? 'true' : undefined}
      className={`group relative overflow-hidden rounded-2xl border bg-[#0B1020] transition-all duration-150 ${
        pinned
          ? 'border-indigo-400/75 ring-2 ring-indigo-500/20'
          : isHighlightedSpeaker
            ? 'border-cyan-400/90 ring-2 ring-cyan-400/35 shadow-[0_0_24px_rgba(34,211,238,0.18)]'
            : handRaised
              ? 'border-amber-400/65 ring-1 ring-amber-400/20'
              : 'border-white/10'
      } ${className}`}
    >
      {/* Top overlays: raised hand / active speaker indicator and pin control */}
      {(handRaised || (hasLiveVideoTrack && activeSpeaker && audioEnabled && !compact) || onTogglePin) && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between p-2.5">
          <div className="flex items-center gap-1.5">
            {hasLiveVideoTrack && activeSpeaker && audioEnabled && !compact && (
              <span className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/20 px-2 py-1 text-[11px] font-medium text-cyan-100 backdrop-blur-sm">
                <span className="h-1.5 w-1.5 rounded-full bg-cyan-300 animate-pulse" />
                <span>Speaking</span>
              </span>
            )}
            {handRaised && (
              <span
                aria-label={`${name} raised hand`}
                className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-2 py-1 text-[11px] font-medium text-amber-200 backdrop-blur-sm"
              >
                <Hand className="h-3.5 w-3.5" />
                {!compact && <span>Hand raised</span>}
              </span>
            )}
          </div>
          {onTogglePin && (
            <button
              type="button"
              onClick={onTogglePin}
              aria-label={pinned ? `Unpin ${name}` : `Pin ${name}`}
              title={pinned ? 'Unpin participant' : 'Pin to spotlight'}
              className={`pointer-events-auto inline-flex h-7 w-7 items-center justify-center rounded-lg border backdrop-blur-sm transition-all focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                pinned
                  ? 'border-indigo-400/50 bg-indigo-500/30 text-indigo-100 opacity-100'
                  : 'border-white/15 bg-black/55 text-slate-200 opacity-80 sm:opacity-0 sm:group-hover:opacity-100 hover:bg-black/80'
              }`}
            >
              {pinned ? <PinOff className="h-3.5 w-3.5" /> : <Pin className="h-3.5 w-3.5" />}
            </button>
          )}
        </div>
      )}
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted={muted || isLocal}
        className={`h-full w-full object-cover ${
          isLocal && !screenSharing ? '-scale-x-100' : ''
        } ${hasLiveVideoTrack ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      />

      {!hasLiveVideoTrack && (
        <div
          className="absolute inset-0 flex flex-col items-center justify-center bg-[#0C1224] p-4"
          style={{
            backgroundImage: `radial-gradient(circle at 50% 42%, ${avatarGradient.glow}, transparent 68%)`,
          }}
        >
          <UserAvatar
            name={name}
            avatar={avatar}
            statusBadge={statusBadge}
            size={compact ? 'md' : 'xl'}
            speaking={isHighlightedSpeaker}
            handRaised={handRaised}
          />
          <AnimatedStatusBadge
            statusBadge={statusBadge}
            audioEnabled={audioEnabled}
            videoEnabled={videoEnabled}
            handRaised={handRaised}
            isSpeaking={isSpeaking}
            activeSpeaker={activeSpeaker}
            screenSharing={screenSharing}
            compact={compact}
            className={compact ? 'mt-2' : 'mt-3'}
          />
          {!compact && (
            <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-400">
              <VideoOff className="h-3 w-3" />
              <span>Camera off</span>
            </div>
          )}
        </div>
      )}

      {/* Measured contrast scrim for name & audio indicator */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-2 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2 text-xs text-slate-100">
          <span className="truncate font-medium">{name}</span>
          {isLocal && <span className="text-slate-400">· You</span>}
          {isHost && <span className="text-indigo-300">· Host</span>}
          {screenSharing && (
            <span className="inline-flex items-center gap-1 text-cyan-300">
              <Monitor className="h-3 w-3" />
              <span>Sharing</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {supportsPiP && (
            <button
              type="button"
              onClick={handleTogglePiP}
              aria-label="Picture in picture"
              title="Picture in Picture"
              className="rounded-lg bg-black/50 p-1.5 text-slate-200 hover:bg-black/75 transition-colors"
            >
              <PictureInPicture2 className="h-3.5 w-3.5" />
            </button>
          )}
          <span
            title={
              audioEnabled
                ? isSpeaking
                  ? 'Speaking'
                  : 'Microphone active'
                : 'Microphone muted'
            }
            className={`flex h-6 items-center justify-center rounded-lg transition-colors ${
              audioEnabled
                ? isSpeaking
                  ? 'bg-cyan-500/20 px-1.5 text-cyan-300'
                  : 'w-6 bg-black/45 text-slate-100'
                : 'w-6 bg-rose-500/20 text-rose-300'
            }`}
          >
            {audioEnabled ? (
              isSpeaking ? (
                <AudioLevelIndicator
                  level={audioLevel}
                  active
                  variant="bars"
                  barCount={3}
                  label={`${name} microphone level`}
                />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )
            ) : (
              <MicOff className="h-3.5 w-3.5" />
            )}
          </span>
        </div>
      </div>
    </div>
  );
};
