import React, { useRef, useState } from 'react';
import { Check, ImagePlus, Trash2, User } from 'lucide-react';
import {
  AVATAR_FRAME_OPTIONS,
  AVATAR_GRADIENT_PRESETS,
  AVATAR_ICON_OPTIONS,
  DEFAULT_PARTICIPANT_STATUS,
  DEFAULT_USER_AVATAR,
  PARTICIPANT_STATUS_OPTIONS,
  processUploadedAvatarImage,
  resolveAvatarGradient,
} from '../constants/avatars';
import {
  AvatarStyle,
  ParticipantStatusBadge,
  UserAvatarConfig,
} from '../types/nexora';
import { AnimatedStatusBadge, renderAvatarIcon, UserAvatar } from './UserAvatar';

interface AvatarEditorContentProps {
  displayName: string;
  avatar: UserAvatarConfig;
  statusBadge: ParticipantStatusBadge;
  onChangeAvatar: (next: UserAvatarConfig) => void;
  onChangeStatusBadge: (next: ParticipantStatusBadge) => void;
  compact?: boolean;
}

const STYLE_OPTIONS: Array<{ id: AvatarStyle; label: string }> = [
  { id: 'initials', label: 'Initials' },
  { id: 'badge-icon', label: 'Icon Emblem' },
  { id: 'custom', label: 'Custom Photo' },
];

export const AvatarEditorContent: React.FC<AvatarEditorContentProps> = ({
  displayName,
  avatar,
  statusBadge,
  onChangeAvatar,
  onChangeStatusBadge,
  compact = false,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingUpload, setProcessingUpload] = useState(false);

  const gradient = resolveAvatarGradient(avatar.gradientId);

  const handleStyleSelect = (nextStyle: AvatarStyle) => {
    if (nextStyle === 'custom' && !avatar.customImageUrl) {
      fileInputRef.current?.click();
      return;
    }
    onChangeAvatar({
      ...avatar,
      style: nextStyle,
    });
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setProcessingUpload(true);
    setUploadError(null);
    try {
      const processedUrl = await processUploadedAvatarImage(file);
      onChangeAvatar({
        ...avatar,
        style: 'custom',
        customImageUrl: processedUrl,
      });
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to upload avatar photo.');
    } finally {
      setProcessingUpload(false);
    }
  };

  const handleRemoveCustomPhoto = () => {
    setUploadError(null);
    onChangeAvatar({
      ...avatar,
      style: avatar.style === 'custom' ? 'initials' : avatar.style,
      customImageUrl: null,
    });
  };

  const handleResetDefaults = () => {
    setUploadError(null);
    onChangeAvatar({ ...DEFAULT_USER_AVATAR });
    onChangeStatusBadge(DEFAULT_PARTICIPANT_STATUS);
  };

  return (
    <div className="space-y-4">
      {/* Live Camera-Off Tile Preview */}
      <div
        className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-[#0B1020] px-4 py-5"
        style={{
          backgroundImage: `radial-gradient(circle at 50% 42%, ${gradient.glow}, transparent 70%)`,
        }}
      >
        <div className="absolute left-3 top-2.5 flex items-center gap-1.5 text-[11px] font-medium text-slate-400">
          <User className="h-3.5 w-3.5 text-indigo-300" />
          <span>Camera-Off Preview</span>
        </div>

        <button
          type="button"
          onClick={handleResetDefaults}
          className="absolute right-3 top-2 rounded-lg border border-white/10 bg-black/35 px-2 py-1 text-[10px] font-medium text-slate-300 hover:bg-black/55 hover:text-white transition-colors"
        >
          Reset
        </button>

        <div className="mt-3 flex flex-col items-center">
          <UserAvatar
            name={displayName}
            avatar={avatar}
            statusBadge={statusBadge}
            size={compact ? 'lg' : 'xl'}
          />
          <AnimatedStatusBadge
            statusBadge={statusBadge}
            audioEnabled
            videoEnabled={false}
            className="mt-3"
          />
          <p className="mt-1.5 text-xs font-medium text-slate-200">{displayName}</p>
        </div>
      </div>

      {/* Avatar Style */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-medium text-slate-300">Avatar Style</span>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={(e) => void handleFileChange(e)}
            aria-label="Upload custom avatar photo"
            className="hidden"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={processingUpload}
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 bg-[#12182B] px-2.5 py-1 text-[11px] font-medium text-slate-200 hover:bg-[#19223B] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <ImagePlus className="h-3.5 w-3.5 text-cyan-300" />
              <span>{processingUpload ? 'Processing...' : 'Upload Photo'}</span>
            </button>
            {avatar.customImageUrl && (
              <button
                type="button"
                onClick={handleRemoveCustomPhoto}
                aria-label="Remove custom avatar photo"
                className="inline-flex items-center justify-center rounded-lg border border-white/10 bg-[#12182B] p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {STYLE_OPTIONS.map((option) => {
            const selected = avatar.style === option.id;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => handleStyleSelect(option.id)}
                aria-pressed={selected}
                className={`min-h-[36px] rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {uploadError && (
          <p
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200"
          >
            {uploadError}
          </p>
        )}
      </div>

      {/* Gradient Swatches */}
      <div className="space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="font-medium text-slate-300">Avatar Gradient</span>
          <span className="text-[11px] text-slate-400">{gradient.label}</span>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {AVATAR_GRADIENT_PRESETS.map((preset) => {
            const selected = avatar.gradientId === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() =>
                  onChangeAvatar({
                    ...avatar,
                    gradientId: preset.id,
                  })
                }
                aria-label={`Select ${preset.label} gradient`}
                aria-pressed={selected}
                title={preset.label}
                className={`flex h-8 w-8 items-center justify-center rounded-full border transition-transform ${
                  selected
                    ? 'scale-110 border-white ring-2 ring-cyan-400/50'
                    : 'border-white/20 hover:scale-105'
                }`}
                style={{
                  backgroundImage: `linear-gradient(135deg, ${preset.start}, ${preset.end})`,
                }}
              >
                {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Icon Emblem Picker */}
      {avatar.style === 'badge-icon' && (
        <div className="space-y-2">
          <span className="block text-xs font-medium text-slate-300">Emblem Icon</span>
          <div className="grid grid-cols-4 gap-2">
            {AVATAR_ICON_OPTIONS.map((iconOpt) => {
              const selected = avatar.iconId === iconOpt.id;
              return (
                <button
                  key={iconOpt.id}
                  type="button"
                  onClick={() =>
                    onChangeAvatar({
                      ...avatar,
                      iconId: iconOpt.id,
                    })
                  }
                  aria-pressed={selected}
                  className={`flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    selected
                      ? 'border-indigo-400/70 bg-indigo-500/20 text-indigo-100'
                      : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
                  }`}
                >
                  {renderAvatarIcon(iconOpt.id, 'h-3.5 w-3.5 shrink-0')}
                  <span className="truncate text-[11px]">{iconOpt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Animated Frame Halo */}
      <div className="space-y-2">
        <span className="block text-xs font-medium text-slate-300">Animated Frame Halo</span>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {AVATAR_FRAME_OPTIONS.map((ring) => {
            const selected = avatar.frameRing === ring.id;
            return (
              <button
                key={ring.id}
                type="button"
                onClick={() =>
                  onChangeAvatar({
                    ...avatar,
                    frameRing: ring.id,
                  })
                }
                aria-pressed={selected}
                className={`min-h-[36px] rounded-xl border px-2 py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  selected
                    ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-100'
                    : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
                }`}
              >
                {ring.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Animated Status Badge */}
      <div className="space-y-2">
        <span className="block text-xs font-medium text-slate-300">
          Camera-Off Status Badge
        </span>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {PARTICIPANT_STATUS_OPTIONS.map((status) => {
            const selected = statusBadge === status.id;
            return (
              <button
                key={status.id}
                type="button"
                onClick={() => onChangeStatusBadge(status.id)}
                aria-pressed={selected}
                className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-colors ${
                  selected
                    ? 'border-cyan-400/65 bg-cyan-500/15 text-slate-100'
                    : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
                }`}
              >
                <div className="min-w-0">
                  <p className="truncate text-xs font-medium">{status.label}</p>
                  <p className="truncate text-[10px] text-slate-400">{status.description}</p>
                </div>
                {selected && <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
