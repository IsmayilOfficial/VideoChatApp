import React from 'react';
import { Camera, Mic, Volume2, X } from 'lucide-react';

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
}) => {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Audio and video device settings"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Audio & Video Devices
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close device settings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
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
          </div>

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
            className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
