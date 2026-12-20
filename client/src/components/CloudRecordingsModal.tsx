import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  Cloud,
  Download,
  FileText,
  Film,
  Loader2,
  Maximize2,
  Play,
  RefreshCw,
  ShieldCheck,
  Subtitles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import {
  deleteCloudRecording,
  fetchCloudRecordings,
  getRecordingDownloadUrl,
  getRecordingStreamUrl,
  getRecordingTranscriptUrl,
  uploadCloudRecording,
} from '../services/api';
import { CloudRecording, SavedMeetingRecord } from '../types/nexora';
import { formatDuration, formatRelativeDate } from '../utils/formatters';
import { HistoryNotesModal } from './HistoryNotesModal';

interface CloudRecordingsModalProps {
  open: boolean;
  onClose: () => void;
  roomId?: string;
}

export const CloudRecordingsModal: React.FC<CloudRecordingsModalProps> = ({
  open,
  onClose,
  roomId,
}) => {
  const { sessionToken, savedRecords, removeRecord, pushToast } = useNexora();
  const [serverRecordings, setServerRecordings] = useState<CloudRecording[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [activeStreamingRec, setActiveStreamingRec] = useState<CloudRecording | null>(null);
  const [selectedLocalRecord, setSelectedLocalRecord] = useState<SavedMeetingRecord | null>(null);
  const [notesModalOpen, setNotesModalOpen] = useState(false);
  const [uploading, setUploading] = useState(false);

  const loadRecordings = async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await fetchCloudRecordings(roomId);
      setServerRecordings(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to connect to cloud recording service.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      void loadRecordings();
    } else {
      setActiveStreamingRec(null);
    }
  }, [open, roomId]);

  if (!open) return null;

  const handleDeleteServerRecording = async (id: string, title: string) => {
    try {
      await deleteCloudRecording(id);
      setServerRecordings((prev) => prev.filter((r) => r.id !== id));
      if (activeStreamingRec?.id === id) {
        setActiveStreamingRec(null);
      }
      pushToast({
        type: 'success',
        title: 'Recording Deleted',
        message: `Removed "${title}" from cloud storage.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Deletion Failed',
        message: err instanceof Error ? err.message : 'Unable to delete recording.',
      });
    }
  };

  const handleUploadCustomFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const rec = await uploadCloudRecording(
        {
          title: file.name.replace(/\.[^/.]+$/, ''),
          roomId: roomId || 'general',
          durationSec: 0,
          blob: file,
        },
        sessionToken || undefined
      );
      setServerRecordings((prev) => [rec, ...prev]);
      pushToast({
        type: 'success',
        title: 'Uploaded to Cloud Storage',
        message: `Stored "${rec.title}" as downloadable WebM recording.`,
      });
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Upload Failed',
        message: err instanceof Error ? err.message : 'Failed to upload video file.',
      });
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const formatFileSize = (bytes: number): string => {
    if (!bytes || bytes <= 0) return '0 B';
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    const kb = bytes / 1024;
    return `${kb.toFixed(0)} KB`;
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070913]/85 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-recordings-title"
    >
      <div className="flex h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#0D1221] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#0B0F1A]">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 id="cloud-recordings-title" className="font-display text-base font-semibold text-slate-100">
                  Cloud Recording Storage &amp; Transcripts
                </h2>
                <span className="rounded-md border border-cyan-400/40 bg-cyan-500/20 px-2 py-0.5 text-[10px] font-semibold text-cyan-200 uppercase tracking-wider">
                  Server WebM
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Server-side cloud recordings with streaming playback and automatic audio transcript attachments
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadRecordings()}
              disabled={loading}
              aria-label="Refresh cloud recordings"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white disabled:opacity-40 transition-colors"
              title="Refresh"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close cloud recordings"
              className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Video Stream Preview Drawer if an active video is selected */}
        {activeStreamingRec && (
          <div className="border-b border-cyan-500/30 bg-[#070A14] p-4">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <Film className="h-4 w-4 text-cyan-300" />
                <span className="text-xs font-semibold text-slate-200">
                  Now Streaming: {activeStreamingRec.title}
                </span>
                <span className="font-mono text-[11px] text-slate-400">
                  ({formatDuration(activeStreamingRec.durationSec)} · {formatFileSize(activeStreamingRec.size)})
                </span>
              </div>
              <div className="flex items-center gap-2">
                <a
                  href={getRecordingDownloadUrl(activeStreamingRec.id)}
                  download={activeStreamingRec.filename}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 transition-colors"
                >
                  <Download className="h-3 w-3" />
                  <span>Download WebM</span>
                </a>
                <button
                  type="button"
                  onClick={() => setActiveStreamingRec(null)}
                  className="rounded p-1 text-slate-400 hover:text-white"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
            <div className="relative aspect-video max-h-64 w-full overflow-hidden rounded-xl border border-white/10 bg-black">
              <video
                controls
                autoPlay
                playsInline
                src={getRecordingStreamUrl(activeStreamingRec.id)}
                className="h-full w-full object-contain"
              />
            </div>
          </div>
        )}

        {/* Action bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-[#0E1424]/90 px-6 py-2.5">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <span className="font-semibold text-cyan-300">{serverRecordings.length}</span>
            <span>cloud recordings stored</span>
          </div>

          <label className="inline-flex min-h-[34px] cursor-pointer items-center gap-2 rounded-xl border border-cyan-400/40 bg-cyan-600/20 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-600/30 transition-colors">
            <Upload className="h-3.5 w-3.5" />
            <span>{uploading ? 'Uploading...' : 'Upload WebM to Cloud'}</span>
            <input
              type="file"
              accept="video/webm,video/*"
              disabled={uploading}
              onChange={(e) => void handleUploadCustomFile(e)}
              className="hidden"
            />
          </label>
        </div>

        {/* Content List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3.5">
          {error && (
            <div className="flex items-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 p-3.5 text-xs text-rose-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-300" />
              <span>{error}</span>
            </div>
          )}

          {loading ? (
            <div className="flex h-full flex-col items-center justify-center py-16 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-cyan-400 mb-3" />
              <p className="text-xs font-medium text-slate-300">Connecting to cloud recording storage...</p>
            </div>
          ) : serverRecordings.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-14 text-center">
              <Video className="h-10 w-10 text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-200">No cloud recordings found</p>
              <p className="mt-1 text-xs text-slate-400 max-w-md">
                Record a call or meeting with the recording button, and your WebM video with automatic audio transcript will be stored here automatically.
              </p>
            </div>
          ) : (
            serverRecordings.map((rec) => {
              const isSelected = activeStreamingRec?.id === rec.id;
              return (
                <div
                  key={rec.id}
                  className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border p-4 transition-all ${
                    isSelected
                      ? 'border-cyan-400 bg-cyan-500/10 shadow-lg shadow-cyan-950/40'
                      : 'border-white/10 bg-[#12182B]/90 hover:border-cyan-500/30'
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-slate-100 truncate">{rec.title}</span>
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-mono font-medium text-cyan-200 border border-cyan-400/30">
                        WebM
                      </span>
                      {rec.hasTranscript && (
                        <span className="rounded bg-indigo-500/20 px-1.5 py-0.5 text-[10px] font-medium text-indigo-200 border border-indigo-400/30">
                          Audio Transcript Attached
                        </span>
                      )}
                    </div>

                    <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px] text-slate-400 font-mono">
                      <span>{formatFileSize(rec.size)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{formatDuration(rec.durationSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(rec.createdAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span className="text-slate-300">{rec.uploaderName}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveStreamingRec(isSelected ? null : rec)}
                      aria-label={`Stream cloud recording ${rec.title}`}
                      className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition-colors ${
                        isSelected
                          ? 'border-cyan-400 bg-cyan-500/30 text-cyan-100'
                          : 'border-cyan-400/40 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                      }`}
                    >
                      <Play className="h-3.5 w-3.5" />
                      <span>{isSelected ? 'Pause' : 'Stream'}</span>
                    </button>

                    <a
                      href={getRecordingDownloadUrl(rec.id)}
                      download={rec.filename}
                      aria-label={`Download WebM video ${rec.title}`}
                      className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#19213A] px-3 text-xs font-medium text-slate-200 hover:bg-[#222C4D] hover:text-white transition-colors"
                      title="Download WebM Video"
                    >
                      <Download className="h-3.5 w-3.5 text-cyan-300" />
                      <span>WebM</span>
                    </a>

                    {/* Automatic Transcript Attachment Dropdown / Buttons */}
                    <div className="flex items-center gap-1 rounded-lg border border-white/10 bg-[#161D33] p-0.5">
                      <span className="flex items-center gap-1 px-1.5 text-[10px] text-slate-400 font-semibold uppercase tracking-wider">
                        <Subtitles className="h-3 w-3 text-indigo-300" />
                        <span>Transcript:</span>
                      </span>
                      <a
                        href={getRecordingTranscriptUrl(rec.id, 'vtt')}
                        download={`transcript-${rec.id}.vtt`}
                        aria-label="Download VTT transcript"
                        className="rounded px-1.5 py-1 font-mono text-[10px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                        title="Download WebVTT Subtitles (.vtt)"
                      >
                        VTT
                      </a>
                      <a
                        href={getRecordingTranscriptUrl(rec.id, 'srt')}
                        download={`transcript-${rec.id}.srt`}
                        aria-label="Download SRT transcript"
                        className="rounded px-1.5 py-1 font-mono text-[10px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                        title="Download SubRip Subtitles (.srt)"
                      >
                        SRT
                      </a>
                      <a
                        href={getRecordingTranscriptUrl(rec.id, 'txt')}
                        download={`transcript-${rec.id}.txt`}
                        aria-label="Download TXT transcript"
                        className="rounded px-1.5 py-1 font-mono text-[10px] font-medium text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
                        title="Download Text Transcript (.txt)"
                      >
                        TXT
                      </a>
                    </div>

                    <button
                      type="button"
                      onClick={() => void handleDeleteServerRecording(rec.id, rec.title)}
                      aria-label={`Delete cloud recording ${rec.title}`}
                      className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-200 hover:bg-rose-500/20 transition-colors"
                      title="Delete Cloud Recording"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/10 bg-[#0B0F1A] px-6 py-3.5 text-xs text-slate-400">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            <span>Server-authoritative WebM Cloud Storage &amp; Automatic Transcript Sync</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-indigo-600 px-4 py-2 font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            Done
          </button>
        </div>
      </div>

      <HistoryNotesModal
        open={notesModalOpen}
        record={selectedLocalRecord}
        onClose={() => {
          setNotesModalOpen(false);
          setSelectedLocalRecord(null);
        }}
      />
    </div>
  );
};
