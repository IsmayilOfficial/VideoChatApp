import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Image as ImageIcon,
  Palette,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ACCEPTED_WALLPAPER_MIME_TYPES,
  BACKDROP_BLUR_OPTIONS,
  DEFAULT_ROOM_THEME,
  MAX_CUSTOM_WALLPAPER_BYTES,
  MAX_PERSISTED_DATA_URL_LENGTH,
  resolveRoomThemeAppearance,
  ROOM_ACCENT_THEMES,
  ROOM_WALLPAPERS,
} from '../constants/roomThemes';
import { RoomThemeConfig } from '../types/nexora';

interface RoomThemePanelProps {
  open: boolean;
  theme: RoomThemeConfig;
  onChangeTheme: (next: RoomThemeConfig) => void;
  onClose: () => void;
}

export const RoomThemePanel: React.FC<RoomThemePanelProps> = ({
  open,
  theme,
  onChangeTheme,
  onClose,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);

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

  const appearance = resolveRoomThemeAppearance(theme);

  const handleSelectAccentPreset = (presetId: (typeof ROOM_ACCENT_THEMES)[number]['id']) => {
    const preset = ROOM_ACCENT_THEMES.find((p) => p.id === presetId);
    onChangeTheme({
      ...theme,
      accentId: presetId,
      customStartColor: preset?.startColor || theme.customStartColor,
      customEndColor: preset?.endColor || theme.customEndColor,
    });
  };

  const handleCustomColorChange = (edge: 'start' | 'end', value: string) => {
    onChangeTheme({
      ...theme,
      accentId: 'custom',
      customStartColor: edge === 'start' ? value.toUpperCase() : theme.customStartColor,
      customEndColor: edge === 'end' ? value.toUpperCase() : theme.customEndColor,
    });
  };

  const handleUploadWallpaper = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    if (!ACCEPTED_WALLPAPER_MIME_TYPES.has(file.type)) {
      setUploadError('Please upload a JPG, PNG, or WebP wallpaper image.');
      return;
    }

    if (file.size <= 0 || file.size > MAX_CUSTOM_WALLPAPER_BYTES) {
      setUploadError('Wallpaper image must be 8 MB or smaller.');
      return;
    }

    setUploadError(null);

    if (file.size <= 650 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        const result = typeof reader.result === 'string' ? reader.result : '';
        if (!result || result.length > MAX_PERSISTED_DATA_URL_LENGTH) {
          const objectUrl = URL.createObjectURL(file);
          onChangeTheme({
            ...theme,
            wallpaperId: 'custom',
            customWallpaperUrl: objectUrl,
            customWallpaperName: file.name.slice(0, 80),
          });
          return;
        }
        onChangeTheme({
          ...theme,
          wallpaperId: 'custom',
          customWallpaperUrl: result,
          customWallpaperName: file.name.slice(0, 80),
        });
      };
      reader.onerror = () => {
        setUploadError('Could not read the selected image.');
      };
      reader.readAsDataURL(file);
      return;
    }

    const objectUrl = URL.createObjectURL(file);
    onChangeTheme({
      ...theme,
      wallpaperId: 'custom',
      customWallpaperUrl: objectUrl,
      customWallpaperName: file.name.slice(0, 80),
    });
  };

  const handleRemoveCustomWallpaper = () => {
    if (theme.customWallpaperUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(theme.customWallpaperUrl);
    }
    onChangeTheme({
      ...theme,
      wallpaperId: theme.wallpaperId === 'custom' ? 'none' : theme.wallpaperId,
      customWallpaperUrl: null,
      customWallpaperName: null,
    });
  };

  const handleReset = () => {
    if (theme.customWallpaperUrl?.startsWith('blob:')) {
      URL.revokeObjectURL(theme.customWallpaperUrl);
    }
    setUploadError(null);
    onChangeTheme({ ...DEFAULT_ROOM_THEME });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Room theme customizer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Palette className="h-5 w-5 text-cyan-300" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Room Theme Customizer
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Personalize your meeting canvas with custom accent gradients and studio wallpapers.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close theme customizer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-6">
          {/* Live Stage Preview */}
          <div className="relative overflow-hidden rounded-xl border border-white/10 bg-[#070913]">
            <div
              className="absolute inset-0 bg-cover bg-center"
              style={{
                backgroundImage: appearance.wallpaperMeshBackground,
                filter: appearance.blurPx > 0 ? `blur(${appearance.blurPx}px)` : undefined,
                transform: appearance.blurPx > 0 ? 'scale(1.06)' : undefined,
              }}
            />
            {appearance.wallpaperImageUrl && (
              <img
                src={appearance.wallpaperImageUrl}
                alt={appearance.wallpaperLabel}
                referrerPolicy="no-referrer"
                className="absolute inset-0 h-full w-full object-cover"
                style={{
                  filter: appearance.blurPx > 0 ? `blur(${appearance.blurPx}px)` : undefined,
                  transform: appearance.blurPx > 0 ? 'scale(1.06)' : undefined,
                }}
              />
            )}
            <div
              className="absolute inset-0"
              style={{ backgroundColor: `rgba(7, 9, 19, ${appearance.scrimOpacity})` }}
            />
            <div
              className="absolute inset-0"
              style={{ backgroundImage: appearance.ambientGlowGradient }}
            />
            <div
              className="relative h-0.5 w-full"
              style={{ backgroundImage: appearance.accentGradient }}
            />

            <div className="relative flex flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center">
              <div className="space-y-1">
                <p className="text-xs font-semibold text-slate-100">Live Room Preview</p>
                <p className="text-[11px] text-slate-300">
                  {appearance.accentLabel} <span aria-hidden="true">·</span> {appearance.wallpaperLabel}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div
                  className="rounded-lg border px-3 py-1.5 text-[11px] font-medium text-slate-100 bg-[#0B1020]/85 backdrop-blur-sm"
                  style={{ borderColor: appearance.accentBorderColor }}
                >
                  Active Tile
                </div>
                <div
                  className="rounded-lg px-3 py-1.5 text-[11px] font-semibold text-white shadow-sm"
                  style={{ backgroundImage: appearance.accentGradient }}
                >
                  Accent Action
                </div>
              </div>
            </div>
          </div>

          {/* Accent Gradients */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-slate-200">Accent Gradient</h3>
              <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                {appearance.startColor} → {appearance.endColor}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {ROOM_ACCENT_THEMES.map((preset) => {
                const selected = theme.accentId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectAccentPreset(preset.id)}
                    aria-pressed={selected}
                    className={`flex items-center gap-2.5 rounded-xl border p-2.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      selected
                        ? 'border-cyan-400/70 bg-white/[0.06] text-slate-100'
                        : 'border-white/10 bg-[#12182B] text-slate-300 hover:border-white/20 hover:bg-[#171f36]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-white/15"
                      style={{
                        backgroundImage: `linear-gradient(135deg, ${preset.startColor} 0%, ${preset.endColor} 100%)`,
                      }}
                    >
                      {selected && <Check className="h-3.5 w-3.5 text-white drop-shadow" />}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-xs font-medium">{preset.label}</span>
                      <span className="block truncate text-[10px] text-slate-400">
                        {preset.subtitle}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>

            {/* Custom Two-Stop Gradient Builder */}
            <div
              className={`rounded-xl border p-3.5 transition-colors ${
                theme.accentId === 'custom'
                  ? 'border-cyan-400/60 bg-white/[0.05]'
                  : 'border-white/10 bg-[#12182B]'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs font-medium text-slate-200">Custom Gradient Stops</p>
                  <p className="text-[11px] text-slate-400">
                    Pick any two colors to generate a bespoke room accent gradient.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <label className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span>Start</span>
                    <input
                      type="color"
                      aria-label="Custom gradient start color"
                      value={theme.customStartColor}
                      onChange={(e) => handleCustomColorChange('start', e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent p-0.5"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-[11px] text-slate-300">
                    <span>End</span>
                    <input
                      type="color"
                      aria-label="Custom gradient end color"
                      value={theme.customEndColor}
                      onChange={(e) => handleCustomColorChange('end', e.target.value)}
                      className="h-8 w-10 cursor-pointer rounded border border-white/15 bg-transparent p-0.5"
                    />
                  </label>
                </div>
              </div>
            </div>
          </section>

          {/* Wallpaper Backdrops */}
          <section className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <h3 className="text-xs font-semibold text-slate-200">Wallpaper Backdrop</h3>
              <div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadWallpaper}
                  aria-label="Upload custom wallpaper image"
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#1A233C] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Upload Wallpaper</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
              {ROOM_WALLPAPERS.map((wallpaper) => {
                const selected = theme.wallpaperId === wallpaper.id;
                return (
                  <button
                    key={wallpaper.id}
                    type="button"
                    onClick={() =>
                      onChangeTheme({
                        ...theme,
                        wallpaperId: wallpaper.id,
                      })
                    }
                    aria-pressed={selected}
                    className={`group relative overflow-hidden rounded-xl border text-left transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                      selected
                        ? 'border-cyan-400 ring-1 ring-cyan-400/40'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div
                      className="aspect-video w-full overflow-hidden"
                      style={{ backgroundImage: wallpaper.meshBackground }}
                    >
                      {wallpaper.imageUrl && (
                        <img
                          src={wallpaper.imageUrl}
                          alt={wallpaper.label}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
                        />
                      )}
                    </div>
                    <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent px-2.5 pb-2 pt-5">
                      <div className="flex items-center justify-between gap-1">
                        <span className="truncate text-xs font-medium text-slate-100 leading-tight">
                          {wallpaper.label}
                        </span>
                        {selected && <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
                      </div>
                      <div className="truncate text-[10px] text-slate-300 leading-tight">
                        {wallpaper.subtitle}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            {theme.customWallpaperUrl && (
              <div
                className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                  theme.wallpaperId === 'custom'
                    ? 'border-cyan-400/60 bg-cyan-500/10'
                    : 'border-white/10 bg-[#12182B]'
                }`}
              >
                <button
                  type="button"
                  onClick={() =>
                    onChangeTheme({
                      ...theme,
                      wallpaperId: 'custom',
                    })
                  }
                  className="flex min-w-0 flex-1 items-center gap-3 text-left"
                >
                  <img
                    src={theme.customWallpaperUrl}
                    alt={theme.customWallpaperName || 'Custom wallpaper'}
                    className="h-12 w-20 shrink-0 rounded-lg border border-white/10 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-xs font-medium text-slate-100">
                      {theme.customWallpaperName || 'Custom Wallpaper'}
                    </div>
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-400">
                      <ImageIcon className="h-3 w-3" />
                      <span>
                        {theme.wallpaperId === 'custom' ? 'Active custom backdrop' : 'Click to apply'}
                      </span>
                    </div>
                  </div>
                </button>
                <button
                  type="button"
                  onClick={handleRemoveCustomWallpaper}
                  aria-label="Remove custom wallpaper"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {uploadError && (
              <p
                role="alert"
                className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-200"
              >
                {uploadError}
              </p>
            )}

            {/* Backdrop Dimmer & Blur Controls */}
            <div className="grid grid-cols-1 gap-3 rounded-xl border border-white/10 bg-[#12182B] p-4 sm:grid-cols-2">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-200">Backdrop Dimmer</span>
                  <span className="font-mono text-cyan-300 tabular-nums">
                    {theme.backdropDimPct}%
                  </span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={92}
                  step={1}
                  aria-label="Backdrop dimmer"
                  value={theme.backdropDimPct}
                  onChange={(e) =>
                    onChangeTheme({
                      ...theme,
                      backdropDimPct: Number(e.target.value),
                    })
                  }
                  className="w-full cursor-pointer accent-indigo-500"
                />
              </div>

              <div className="space-y-2">
                <span className="block text-xs font-medium text-slate-200">Backdrop Blur</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {BACKDROP_BLUR_OPTIONS.map((option) => {
                    const selected = theme.backdropBlurPx === option.value;
                    return (
                      <button
                        key={option.label}
                        type="button"
                        onClick={() =>
                          onChangeTheme({
                            ...theme,
                            backdropBlurPx: option.value,
                          })
                        }
                        aria-pressed={selected}
                        className={`min-h-[34px] rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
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
            </div>
          </section>
        </div>

        <div className="mt-6 flex items-center justify-between border-t border-white/10 pt-4">
          <button
            type="button"
            onClick={handleReset}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2 text-xs font-medium text-slate-300 hover:bg-[#19223B] hover:text-slate-100 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>

          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl px-5 py-2 text-sm font-medium text-white shadow-sm hover:opacity-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-opacity whitespace-nowrap"
            style={{ backgroundImage: appearance.accentGradient }}
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
