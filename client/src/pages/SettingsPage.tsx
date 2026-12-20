import React, { useEffect, useRef, useState } from 'react';
import {
  Bell,
  Camera,
  Check,
  Cloud,
  Database,
  Download,
  KeyRound,
  Mic,
  RefreshCw,
  Shield,
  Upload,
  Volume2,
} from 'lucide-react';
import { AudioLevelIndicator } from '../components/AudioLevelIndicator';
import { AvatarEditorContent } from '../components/AvatarEditorContent';
import { CloudRecordingsModal } from '../components/CloudRecordingsModal';
import { OAuthLoginModal } from '../components/OAuthLoginModal';
import { PasskeySecurityBadge } from '../components/PasskeySecurityBadge';
import { VideoTile } from '../components/VideoTile';
import {
  normalizeParticipantStatus,
  normalizeUserAvatarConfig,
} from '../constants/avatars';
import { useNexora } from '../context/NexoraContext';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { useNoiseSuppression } from '../hooks/useNoiseSuppression';
import { buildWorkspaceBackup } from '../services/storage';
import { playSoundCue } from '../utils/soundCues';
import { NOISE_SUPPRESSION_MODE_LIST } from '../webrtc/AudioNoiseProcessor';

export const SettingsPage: React.FC = () => {
  const {
    preferences,
    updatePreferences,
    userId,
    iceConfig,
    socketStatus,
    pushToast,
    contacts,
    scheduledMeetings,
    history,
    savedRecords,
    savedWhiteboards,
    restoreWorkspaceBackup,
  } = useNexora();

  const backupFileInputRef = useRef<HTMLInputElement | null>(null);
  const [backupError, setBackupError] = useState<string | null>(null);
  const [cloudRecordingsOpen, setCloudRecordingsOpen] = useState(false);
  const [oauthModalOpen, setOauthModalOpen] = useState(false);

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

  const handleExportBackup = () => {
    const backup = buildWorkspaceBackup();
    const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const dateStamp = new Date().toISOString().slice(0, 10);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `nexora-backup-${dateStamp}.json`;
    document.body.appendChild(anchor);
    anchor.click();
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
    pushToast({
      type: 'success',
      title: 'Workspace Backup Exported',
      message: `Saved ${contacts.length} contact(s), ${scheduledMeetings.length} scheduled meeting(s), and ${Object.keys(savedRecords).length} transcript record(s).`,
    });
  };

  const handleImportBackupFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      setBackupError('Backup file is larger than 5 MB.');
      return;
    }

    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const result = restoreWorkspaceBackup(parsed);
      if (!result.ok) {
        setBackupError(result.error);
        pushToast({
          type: 'error',
          title: 'Backup Import Failed',
          message: result.error,
        });
        return;
      }
      setBackupError(null);
      pushToast({
        type: 'success',
        title: 'Workspace Backup Restored',
        message: `Merged ${result.summary.contacts} contact(s), ${result.summary.scheduledMeetings} scheduled session(s), and ${result.summary.records} record(s).`,
      });
    } catch {
      setBackupError('Selected file is not valid JSON.');
      pushToast({
        type: 'error',
        title: 'Invalid Backup File',
        message: 'Could not parse the selected JSON file.',
      });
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

          <div className="rounded-2xl border border-white/10 bg-[#0A0F1D] p-4">
            <h3 className="mb-3 font-display text-sm font-semibold text-slate-100">
              Avatar &amp; Camera-Off Status Badge
            </h3>
            <AvatarEditorContent
              displayName={displayName.trim() || preferences.displayName}
              avatar={normalizeUserAvatarConfig(preferences.avatar)}
              statusBadge={normalizeParticipantStatus(preferences.statusBadge)}
              onChangeAvatar={(nextAvatar) => void updatePreferences({ avatar: nextAvatar })}
              onChangeStatusBadge={(nextStatus) =>
                void updatePreferences({ statusBadge: nextStatus })
              }
            />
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

            <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#12182B]/70 px-4 py-3">
              <label className="flex flex-1 cursor-pointer items-center justify-between gap-3">
                <span className="flex items-center gap-2 text-sm text-slate-200">
                  <Bell className="h-4 w-4 text-indigo-400" />
                  <span>Call &amp; Notification Sound Cues</span>
                </span>
                <input
                  type="checkbox"
                  checked={preferences.soundCuesEnabled !== false}
                  onChange={(e) =>
                    void updatePreferences({ soundCuesEnabled: e.target.checked })
                  }
                  className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-600"
                />
              </label>
              <button
                type="button"
                onClick={() => playSoundCue('connected', true)}
                className="rounded-lg border border-white/10 bg-[#0D1221] px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-[#19223B] transition-colors whitespace-nowrap"
              >
                Test Sound
              </button>
            </div>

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

        <div className="border-t border-white/10 pt-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-medium text-slate-200">
              <Shield className="h-4 w-4 text-indigo-400" />
              <span>Biometric Passkey &amp; E2EE Security</span>
            </div>
            <PasskeySecurityBadge />
          </div>
          <dl className="space-y-2 text-xs">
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
          avatar={preferences.avatar}
          statusBadge={preferences.statusBadge}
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

      {/* Local Workspace Backup & Restore */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6 lg:col-span-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Database className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Local Workspace Backup &amp; Restore
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Contacts, scheduled sessions, call logs, transcripts, and AI notes live in your browser. Export a portable JSON snapshot anytime.
            </p>
            <p className="mt-2 font-mono text-xs text-slate-300 tabular-nums">
              {contacts.length} contacts · {scheduledMeetings.length} scheduled · {history.length} calls · {Object.keys(savedRecords).length} saved records · {savedWhiteboards.length} boards
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <input
              ref={backupFileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={(e) => void handleImportBackupFile(e)}
              className="hidden"
              aria-label="Import workspace backup JSON"
            />
            <button
              type="button"
              onClick={handleExportBackup}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-600/20 px-4 py-2 text-xs font-medium text-indigo-100 hover:bg-indigo-600/30 transition-colors whitespace-nowrap"
            >
              <Download className="h-4 w-4" />
              <span>Export Backup (.json)</span>
            </button>
            <button
              type="button"
              onClick={() => backupFileInputRef.current?.click()}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
            >
              <Upload className="h-4 w-4" />
              <span>Import Backup</span>
            </button>
          </div>
        </div>

        {backupError && (
          <p role="alert" className="mt-3 text-xs text-rose-300">
            {backupError}
          </p>
        )}
      </section>

      {/* Cloud Recordings & Enterprise SSO */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6 lg:col-span-12">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2">
              <Cloud className="h-4 w-4 text-cyan-400" />
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Cloud Recordings &amp; Enterprise SSO
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Access encrypted cloud meeting recordings, transcripts, AI summaries, and connect Google Workspace or GitHub Enterprise SSO.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setCloudRecordingsOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-600/20 px-4 py-2 text-xs font-medium text-cyan-100 hover:bg-cyan-600/30 transition-colors whitespace-nowrap"
            >
              <Cloud className="h-4 w-4" />
              <span>Cloud Recordings ({Object.keys(savedRecords).length})</span>
            </button>
            <button
              type="button"
              onClick={() => setOauthModalOpen(true)}
              className="inline-flex min-h-[42px] items-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-600/20 px-4 py-2 text-xs font-medium text-indigo-100 hover:bg-indigo-600/30 transition-colors whitespace-nowrap"
            >
              <KeyRound className="h-4 w-4" />
              <span>Enterprise SSO Login</span>
            </button>
          </div>
        </div>
      </section>

      <CloudRecordingsModal
        open={cloudRecordingsOpen}
        onClose={() => setCloudRecordingsOpen(false)}
      />
      <OAuthLoginModal
        open={oauthModalOpen}
        onClose={() => setOauthModalOpen(false)}
      />
    </div>
  );
};
