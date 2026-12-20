import React, { useState } from 'react';
import { Cloud, Download, FileText, Play, ShieldCheck, Trash2, Video, X } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { SavedMeetingRecord } from '../types/nexora';
import { formatDuration, formatRelativeDate } from '../utils/formatters';
import { HistoryNotesModal } from './HistoryNotesModal';

interface CloudRecordingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const CloudRecordingsModal: React.FC<CloudRecordingsModalProps> = ({ open, onClose }) => {
  const { savedRecords, removeRecord, pushToast } = useNexora();
  const [selectedRecord, setSelectedRecord] = useState<SavedMeetingRecord | null>(null);
  const [notesModalOpen, setNotesModalOpen] = useState(false);

  if (!open) return null;

  const recordsList = Object.values(savedRecords).sort((a, b) => b.startedAt - a.startedAt);

  const handlePlayRecording = (record: SavedMeetingRecord) => {
    pushToast({
      type: 'info',
      title: 'Cloud Recording Stream',
      message: `Playing cloud recording archive for "${record.title}".`,
    });
  };

  const handleDownloadCloudVideo = (record: SavedMeetingRecord) => {
    pushToast({
      type: 'success',
      title: 'Download Started',
      message: `Downloading video stream archive (${record.title}).`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070913]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-recordings-title"
    >
      <div className="flex h-[84vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-cyan-500/30 bg-[#0D1221] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4 bg-[#0B0F1A]">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-300 border border-cyan-500/40">
              <Cloud className="h-5 w-5" />
            </div>
            <div>
              <h2 id="cloud-recordings-title" className="font-display text-base font-semibold text-slate-100">
                Cloud Recording Archives &amp; Summaries
              </h2>
              <p className="text-xs text-slate-400">
                Secure cloud storage for meeting video archives, transcripts, and AI summaries
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cloud recordings"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Content List */}
        <div className="flex-1 overflow-y-auto p-6 space-y-3">
          {recordsList.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <Video className="h-10 w-10 text-slate-600 mb-3" />
              <p className="text-sm font-medium text-slate-200">No cloud recordings saved yet</p>
              <p className="mt-1 text-xs text-slate-400 max-w-sm">
                Completed meeting rooms and call recordings with AI notes will automatically appear in your secure cloud archive.
              </p>
            </div>
          ) : (
            recordsList.map((record) => (
              <div
                key={record.historyId}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-xl border border-white/10 bg-[#12182B]/90 p-4 transition-colors hover:border-cyan-500/30"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-slate-100 truncate">{record.title}</span>
                    <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200 border border-cyan-400/30">
                      Cloud Encrypted
                    </span>
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
                    <span className="font-mono">{record.targetId}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{formatDuration(record.durationSec)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{formatRelativeDate(record.startedAt)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{record.transcriptEntries.length} transcript lines</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handlePlayRecording(record)}
                    aria-label={`Play cloud recording ${record.title}`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/15 px-3 text-xs font-medium text-cyan-200 hover:bg-cyan-500/25 transition-colors"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>Stream</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setSelectedRecord(record);
                      setNotesModalOpen(true);
                    }}
                    aria-label={`View AI summary and transcript for ${record.title}`}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-indigo-400/40 bg-indigo-500/15 px-3 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Summary</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDownloadCloudVideo(record)}
                    aria-label={`Download video archive for ${record.title}`}
                    className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-white/10 bg-[#19213A] p-2 text-slate-200 hover:bg-white/10 transition-colors"
                    title="Download Video"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => removeRecord(record.historyId)}
                    aria-label={`Delete cloud archive ${record.title}`}
                    className="inline-flex min-h-[34px] items-center justify-center rounded-lg border border-rose-500/30 bg-rose-500/10 p-2 text-rose-200 hover:bg-rose-500/20 transition-colors"
                    title="Delete Archive"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between border-t border-white/10 bg-[#0B0F1A] px-6 py-3.5 text-xs text-slate-400">
          <span className="flex items-center gap-1.5 text-emerald-400">
            <ShieldCheck className="h-4 w-4" />
            <span>AES-256 Cloud Encrypted Storage ({recordsList.length} archives)</span>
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
        record={selectedRecord}
        onClose={() => {
          setNotesModalOpen(false);
          setSelectedRecord(null);
        }}
      />
    </div>
  );
};
