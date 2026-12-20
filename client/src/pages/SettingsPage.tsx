import React, { useEffect, useState } from 'react';
import { Camera, Check, Mic, RefreshCw, Shield, Volume2 } from 'lucide-react';
import { AudioLevelIndicator } from '../components/AudioLevelIndicator';
import { VideoTile } from '../components/VideoTile';
import { useNexora } from '../context/NexoraContext';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { useNoiseSuppression } from '../hooks/useNoiseSuppression';
import { NOISE_SUPPRESSION_MODE_LIST } from '../webrtc/AudioNoiseProcessor';

export const SettingsPage: React.FC = () => {
  const { preferences, updatePreferences, userId, iceConfig, socketStatus, pushToast } =
    useNexora();

  const [displayName, setDisplayName] = useState(preferences.displayName);
  const [saving, setSaving] = useState(false);
  const [savedToast, setSavedToast] = useState(false);

  const previewMedia = useMediaDevices({
    audioInput: preferences.preferredAudioInput,
    videoInput: preferences.preferredVideoInput,
    audioOutput: preferences.preferredAudioOutput,
    noiseSuppression: preferences.noiseSuppression,
    echoCancellation: preferences.echoCancellation,
  });

  const previewNoise = useNoiseSuppression(previewMedia.localStream, {
    initialMode: preferences.noiseSuppression
      ? preferences.noiseSuppressionMode || 'balanced'
      : 'off',
    audioEnabled: previewMedia.mediaState.audioEnabled,
    onModeChange: (nextMode) => {
      void updatePreferences({
        noiseSuppression: nextMode !== 'off',
        noiseSuppressionMode: nextMode,
      });
    },
  });

  const { level, peakLevel, db } = useAudioLevel(
    previewNoise.effectiveStream,
    previewMedia.mediaState.audioEnabled
  );

  useEffect(() => {
    setDisplayName(preferences.displayName);
  }, [preferences.displayName]);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = displayName.trim();
    if (!clean) {
      pushToast({
        type: 'warning',
        title: 'Display Name Required',
        message: 'Please enter a display name for meetings and calls.',
      });
      return;
    }
    setSaving(true);
    try {
      await updatePreferences({
        displayName: clean,
        preferredAudioInput: previewMedia.selectedAudioInput,
        preferredVideoInput: previewMedia.selectedVideoInput,
        preferredAudioOutput: previewMedia.selectedAudioOutput,
      });
      setSavedToast(true);
      setTimeout(() => setSavedToast(false), 2000);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
      {/* Profile & Network Identity */}
      <section className="space-y-6 rounded-2xl border border-white/10 bg-[#0D1221] p-6 lg:col-span-6">
        <div>
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Profile & Identity
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Your display name is embedded in server-signed session tokens so participants know who is calling.
          </p>
        </div>

        <form onSubmit={(e) => void handleSaveProfile(e)} className="space-y-4">
          <div>
            <label htmlFor="profile-name" className="mb-1.5 block text-xs font-medium text-slate-300">
              Display Name
            </label>
            <input
              id="profile-name"
              type="text"
              maxLength={48}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <p className="mb-1.5 text-xs font-medium text-slate-300">Assigned NEXORA ID</p>
            <div className="rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2.5 font-mono text-sm text-cyan-300">
              {userId || 'Pending session...'}
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <label className="flex cursor-pointer items-center justify-between rounded-xl border border-white/10 bg-[#12182B]/70 px-4 py-3">
              <span className="text-sm text-slate-200">Echo Cancellation</span>
              <input
                type="checkbox"
                checked={preferences.echoCancellation}
                onChange={(e) =>
                  void updatePreferences({ echoCancellation: e.target.checked })
                }
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-600"
              />
            </label>

            <div className="rounded-xl border border-white/10 bg-[#12182B]/70 px-4 py-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-200">Web Audio Noise Suppression</span>
                <span className="text-xs font-medium text-cyan-300 capitalize">
                  {previewNoise.mode}
                </span>
              </div>
              <div className="grid grid-cols-4 gap-1.5">
                {NOISE_SUPPRESSION_MODE_LIST.map((profile) => {
                  const selected = previewNoise.mode === profile.mode;
                  return (
                    <button
                      key={profile.mode}
                      type="button"
                      onClick={() => previewNoise.setMode(profile.mode)}
                      aria-pressed={selected}
                      className={`min-h-[36px] rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors ${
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
                {NOISE_SUPPRESSION_MODE_LIST.find((p) => p.mode === previewNoise.mode)
                  ?.description}
              </p>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            {savedToast ? (
              <>
                <Check className="h-4 w-4 text-emerald-300" />
                <span>Saved</span>
              </>
            ) : (
              <span>{saving ? 'Updating...' : 'Save Settings'}</span>
            )}
          </button>
        </form>

        <div className="border-t border-white/10 pt-5">
          <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
            <Shield className="h-4 w-4 text-indigo-400" />
            <span>Signaling & WebRTC Transport</span>
          </div>
          <dl className="mt-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Signaling Status</dt>
              <dd className="font-mono text-slate-200 capitalize">{socketStatus}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">Configured ICE Servers</dt>
              <dd className="font-mono text-slate-200">{iceConfig.iceServers.length}</dd>
            </div>
            <div className="flex items-center justify-between">
              <dt className="text-slate-400">TURN Relay Status</dt>
              <dd className={iceConfig.turnConfigured ? 'text-emerald-400' : 'text-amber-300'}>
                {iceConfig.turnConfigured
                  ? 'TURN Configured'
                  : 'STUN Only (Configure TURN_URL for strict NATs)'}
              </dd>
            </div>
          </dl>
        </div>
      </section>

      {/* Live Hardware Check */}
      <section className="space-y-5 rounded-2xl border border-white/10 bg-[#0D1221] p-6 lg:col-span-6">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Hardware & Device Check
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Test your camera and microphone input before entering a meeting.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              previewMedia.localStream
                ? previewMedia.stopAllMedia()
                : void previewMedia.startMedia()
            }
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            <RefreshCw className="h-3.5 w-3.5" />
            <span>{previewMedia.localStream ? 'Stop Preview' : 'Test Devices'}</span>
          </button>
        </div>

        <VideoTile
          stream={previewMedia.localStream}
          audioLevelStream={previewNoise.effectiveStream}
          name={preferences.displayName}
          isLocal
          muted
          audioEnabled={previewMedia.mediaState.audioEnabled}
          videoEnabled={previewMedia.mediaState.videoEnabled}
          className="aspect-video w-full"
        />

        {previewMedia.permissionError && (
          <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-3.5 py-2.5 text-xs text-amber-200">
            {previewMedia.permissionError}
          </p>
        )}

        <div className="rounded-xl border border-white/5 bg-[#0A0F1D] px-3.5 py-3">
          <AudioLevelIndicator
            variant="meter"
            level={level}
            peakLevel={peakLevel}
            active={previewMedia.mediaState.audioEnabled}
            db={db}
            label="Microphone Input Level"
          />
        </div>

        <div className="space-y-3">
          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-300">
              <Mic className="h-3.5 w-3.5 text-indigo-400" />
              <span>Microphone</span>
            </label>
            <select
              value={previewMedia.selectedAudioInput}
              onChange={(e) => void previewMedia.switchAudioInput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {previewMedia.audioInputs.length === 0 && <option value="">Default Microphone</option>}
              {previewMedia.audioInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Microphone ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-300">
              <Camera className="h-3.5 w-3.5 text-indigo-400" />
              <span>Camera</span>
            </label>
            <select
              value={previewMedia.selectedVideoInput}
              onChange={(e) => void previewMedia.switchVideoInput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {previewMedia.videoInputs.length === 0 && <option value="">Default Camera</option>}
              {previewMedia.videoInputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Camera ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 flex items-center gap-1.5 text-xs text-slate-300">
              <Volume2 className="h-3.5 w-3.5 text-indigo-400" />
              <span>Speaker</span>
            </label>
            <select
              value={previewMedia.selectedAudioOutput}
              onChange={(e) => previewMedia.setAudioOutput(e.target.value)}
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {previewMedia.audioOutputs.length === 0 && <option value="">System Default Output</option>}
              {previewMedia.audioOutputs.map((d, idx) => (
                <option key={d.deviceId || idx} value={d.deviceId}>
                  {d.label || `Speaker ${idx + 1}`}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>
    </div>
  );
};
