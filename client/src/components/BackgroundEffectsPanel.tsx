import React, { useEffect, useRef } from 'react';
import {
  Ban,
  Droplets,
  Image as ImageIcon,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  BACKGROUND_PRESETS,
  BLUR_INTENSITY_OPTIONS,
} from '../constants/backgrounds';
import { BackgroundEffectMode, VirtualBackgroundConfig } from '../types/nexora';

interface BackgroundEffectsPanelProps {
  open: boolean;
  onClose: () => void;
  config: VirtualBackgroundConfig;
  customImageUrl: string | null;
  hasActiveCamera: boolean;
  error?: string | null;
  onSelectMode: (mode: BackgroundEffectMode) => void;
  onChangeBlurIntensity: (intensity: number) => void;
  onSelectPreset: (presetId: string) => void;
  onSelectCustomImage?: () => void;
  onUploadCustomImage: (file: File) => void;
  onClearCustomImage: () => void;
}

const MODE_OPTIONS: Array<{
  mode: BackgroundEffectMode;
  label: string;
  description: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    mode: 'none',
    label: 'None',
    description: 'Original camera feed',
    icon: Ban,
  },
  {
    mode: 'blur',
    label: 'Blur',
    description: 'Soft studio depth',
    icon: Droplets,
  },
  {
    mode: 'image',
    label: 'Image',
    description: 'Virtual backdrop',
    icon: ImageIcon,
  },
];

export const BackgroundEffectsPanel: React.FC<BackgroundEffectsPanelProps> = ({
  open,
  onClose,
  config,
  customImageUrl,
  hasActiveCamera,
  error,
  onSelectMode,
  onChangeBlurIntensity,
  onSelectPreset,
  onSelectCustomImage,
  onUploadCustomImage,
  onClearCustomImage,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadCustomImage(file);
    }
    event.target.value = '';
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Virtual background effects"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Background Effects
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Customize your video feed with blur or a studio backdrop.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close background effects"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          {!hasActiveCamera && (
            <div className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
              Your camera is currently off or unavailable. Selected effects apply automatically once video starts.
            </div>
          )}

          {/* Effect Mode Selector */}
          <div className="grid grid-cols-3 gap-2.5">
            {MODE_OPTIONS.map(({ mode, label, description, icon: Icon }) => {
              const active = config.mode === mode;
              return (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onSelectMode(mode)}
                  aria-pressed={active}
                  className={`flex min-h-[76px] flex-col items-start justify-between rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                    active
                      ? 'border-indigo-400/70 bg-indigo-500/15 text-slate-100'
                      : 'border-white/10 bg-[#12182B] text-slate-300 hover:border-white/20 hover:bg-[#171f36]'
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 ${active ? 'text-cyan-300' : 'text-slate-400'}`}
                  />
                  <div className="mt-2">
                    <div className="text-xs font-semibold">{label}</div>
                    <div className="mt-0.5 text-[11px] text-slate-400 leading-tight">
                      {description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Blur Intensity Controls */}
          {config.mode === 'blur' && (
            <div className="rounded-xl border border-white/10 bg-[#12182B] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-200">Blur Strength</span>
                <span className="font-mono text-cyan-300 tabular-nums">
                  {config.blurIntensity}px
                </span>
              </div>

              <input
                type="range"
                min={6}
                max={28}
                step={2}
                value={config.blurIntensity}
                aria-label="Blur intensity"
                onChange={(e) => onChangeBlurIntensity(Number(e.target.value))}
                className="w-full cursor-pointer accent-indigo-500"
              />

              <div className="grid grid-cols-3 gap-2">
                {BLUR_INTENSITY_OPTIONS.map((option) => {
                  const selected = config.blurIntensity === option.value;
                  return (
                    <button
                      key={option.label}
                      type="button"
                      onClick={() => onChangeBlurIntensity(option.value)}
                      aria-pressed={selected}
                      className={`min-h-[36px] rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/10 bg-[#0D1221] text-slate-300 hover:bg-[#19223B]'
                      }`}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Preset Image Grid & Custom Upload */}
          {config.mode === 'image' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-300">
                  Studio Environments
                </span>
                <div>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileChange}
                    aria-label="Upload custom background image"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1A233C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors whitespace-nowrap"
                  >
                    <Upload className="h-3.5 w-3.5 text-indigo-400" />
                    <span>Upload Image</span>
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                {BACKGROUND_PRESETS.map((preset) => {
                  const selected =
                    config.mode === 'image' && config.presetId === preset.id;
                  return (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => onSelectPreset(preset.id)}
                      aria-pressed={selected}
                      className={`group relative overflow-hidden rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'border-cyan-400 ring-1 ring-cyan-400/40'
                          : 'border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div
                        className="aspect-video w-full overflow-hidden"
                        style={{ backgroundImage: preset.fallbackGradient }}
                      >
                        <img
                          src={preset.url}
                          alt={preset.label}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      </div>
                      <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-2 pt-6">
                        <div className="text-xs font-medium text-slate-100 leading-tight">
                          {preset.label}
                        </div>
                        <div className="text-[10px] text-slate-300 leading-tight">
                          {preset.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {customImageUrl && (
                <div
                  className={`flex items-center gap-3 rounded-xl border p-2.5 transition-colors ${
                    config.presetId === null
                      ? 'border-cyan-400/60 bg-cyan-500/10'
                      : 'border-white/10 bg-[#12182B] hover:border-white/25'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectCustomImage?.()}
                    aria-label={`Use custom background ${config.customImageName || 'image'}`}
                    aria-pressed={config.presetId === null}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 rounded-lg"
                  >
                    <img
                      src={customImageUrl}
                      alt={config.customImageName || 'Custom background'}
                      className="h-12 w-20 shrink-0 rounded-lg object-cover border border-white/10"
                    />
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-slate-100">
                        {config.customImageName || 'Custom image'}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {config.presetId === null ? 'Active custom background' : 'Click to apply'}
                      </div>
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={onClearCustomImage}
                    aria-label="Remove custom background image"
                    className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-200"
            >
              {error}
            </p>
          )}

          <div className="flex items-start gap-2.5 rounded-xl border border-white/5 bg-[#0A0F1D] px-3.5 py-2.5 text-[11px] text-slate-400">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span>
              Processed locally in your browser using HTML5 Canvas. Your camera frames never leave your device for filtering.
            </span>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
