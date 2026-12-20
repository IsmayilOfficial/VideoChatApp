import React, { useEffect } from 'react';
import { AudioLines, Camera, Mic, Volume2, X } from 'lucide-react';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { NoiseSuppressionMode } from '../types/nexora';
import { NOISE_SUPPRESSION_MODE_LIST } from '../webrtc/AudioNoiseProcessor';
import { AudioLevelIndicator } from './AudioLevelIndicator';

interface DeviceSettingsPanelProps {
  open: boolean;
  onClose: () => void;
  audioInputs: MediaDeviceInfo[];
  videoInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  selectedAudioInput: string;
  selectedVideoInput: string;
  selectedAudioOutput: string;
  onSelectAudioInput: (deviceId: string) => void;
  onSelectVideoInput: (deviceId: string) => void;
  onSelectAudioOutput: (deviceId: string) => void;
  /** Optional stream used to render a live microphone level meter inside the dialog. */
  audioLevelStream?: MediaStream | null;
  audioEnabled?: boolean;
  /** Optional Web Audio noise suppression controls. */
  noiseSuppressionMode?: NoiseSuppressionMode;
  noiseSuppressionActive?: boolean;
  noiseGateOpen?: boolean;
  onSelectNoiseSuppressionMode?: (mode: NoiseSuppressionMode) => void;
}

export const DeviceSettingsPanel: React.FC<DeviceSettingsPanelProps> = ({
  open,
  onClose,
  audioInputs,
  videoInputs,
  audioOutputs,
  selectedAudioInput,
  selectedVideoInput,
  selectedAudioOutput,
  onSelectAudioInput,
  onSelectVideoInput,
  onSelectAudioOutput,
  audioLevelStream = null,
  audioEnabled = true,
  noiseSuppressionMode,
  noiseSuppressionActive = false,
  noiseGateOpen = false,
  onSelectNoiseSuppressionMode,
}) => {
  const { level, peakLevel, db } = useAudioLevel(open ? audioLevelStream : null, audioEnabled);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio and video device settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Audio & Video Devices
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device settings"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Mic className="h-3.5 w-3.5 text-indigo-400" />
              <span>Microphone</span>
            </label>
            <select
              value={selectedAudioInput}
              onChange={(e) => onSelectAudioInput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {audioInputs.length === 0 && <option value="">Default Microphone</option>}
              {audioInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>

            {audioLevelStream && (
              <div className="mt-3 rounded-xl border border-white/5 bg-[#0A0F1D] px-3 py-2.5">
                <AudioLevelIndicator
                  variant="meter"
                  level={level}
                  peakLevel={peakLevel}
                  active={audioEnabled}
                  db={db}
                  label="Input Level"
                />
              </div>
            )}
          </div>

          {onSelectNoiseSuppressionMode && noiseSuppressionMode && (
            <div className="rounded-xl border border-white/10 bg-[#12182B]/70 p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-medium text-slate-200">
                  <AudioLines className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Noise Suppression</span>
                </div>
                {noiseSuppressionActive && (
                  <span className="text-[11px] font-medium text-cyan-300">
                    {noiseGateOpen ? 'Voice open' : 'Filtering'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-4 gap-1.5">
                {NOISE_SUPPRESSION_MODE_LIST.map((profile) => {
                  const selected = noiseSuppressionMode === profile.mode;
                  return (
                    <button
                      key={profile.mode}
                      type="button"
                      onClick={() => onSelectNoiseSuppressionMode(profile.mode)}
                      aria-pressed={selected}
                      className={`min-h-[36px] rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
                        selected
                          ? 'border-cyan-400/60 bg-cyan-500/15 text-cyan-200'
                          : 'border-white/10 bg-[#0D1221] text-slate-300 hover:bg-[#19223B]'
                      }`}
                    >
                      {profile.label}
                    </button>
                  );
                })}
              </div>

              <p className="text-[11px] text-slate-400">
                {NOISE_SUPPRESSION_MODE_LIST.find((p) => p.mode === noiseSuppressionMode)
                  ?.description || 'Real-time Web Audio filtering.'}
              </p>
            </div>
          )}

          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Camera className="h-3.5 w-3.5 text-indigo-400" />
              <span>Camera</span>
            </label>
            <select
              value={selectedVideoInput}
              onChange={(e) => onSelectVideoInput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {videoInputs.length === 0 && <option value="">Default Camera</option>}
              {videoInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1.5 flex items-center gap-2 text-xs font-medium text-slate-300">
              <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
              <span>Speaker Output</span>
            </label>
            <select
              value={selectedAudioOutput}
              onChange={(e) => onSelectAudioOutput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {audioOutputs.length === 0 && <option value="">System Default Output</option>}
              {audioOutputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Speaker ${idx + 1}`}
                </option>
              ))}
            </select>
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
