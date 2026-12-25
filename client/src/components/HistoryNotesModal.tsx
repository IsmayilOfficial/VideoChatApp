import React, { useEffect, useState } from 'react';
import { BarChart2, Download, FileText, ListChecks, X } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { generateMeetingNotesApi } from '../services/api';
import { SavedMeetingRecord, TranscriptExportFormat } from '../types/nexora';
import { formatDuration, formatRelativeDate, formatTimestamp } from '../utils/formatters';
import {
  buildTranscriptExport,
  downloadTranscriptFile,
} from '../utils/transcriptExport';
import { MeetingNotesPanel } from './MeetingNotesPanel';

interface HistoryNotesModalProps {
  record: SavedMeetingRecord | null;
  open: boolean;
  onClose: () => void;
}

const TRANSCRIPT_FORMATS: { format: TranscriptExportFormat; label: string }[] = [
  { format: 'txt', label: 'TXT' },
  { format: 'md', label: 'MD' },
  { format: 'json', label: 'JSON' },
  { format: 'srt', label: 'SRT' },
];

export const HistoryNotesModal: React.FC<HistoryNotesModalProps> = ({
  record,
  open,
  onClose,
}) => {
  const { sessionToken, userId, saveRecord, toggleSavedActionItem, pushToast } =
    useNexora();

  const [tab, setTab] = useState<'notes' | 'transcript' | 'speakers'>('notes');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && record) {
      setTab(record.notes ? 'notes' : 'transcript');
      setError(null);
    }
  }, [open, record?.historyId]);

  if (!open || !record) return null;

  const handleGenerate = async () => {
    if (!sessionToken) {
      setError('Session token unavailable. Try again in a moment.');
      return;
    }
    if (record.transcriptEntries.length === 0) {
      setError('No spoken transcript entries were saved for this session.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const generated = await generateMeetingNotesApi(sessionToken, {
        sessionTitle: record.title,
        sessionType: record.kind,
        participants: record.participants,
        durationSec: record.durationSec,
        transcriptEntries: record.transcriptEntries.map((e) => ({
          senderName: e.senderName,
          text: e.text,
          timestamp: e.timestamp,
        })),
      });
      saveRecord({
        ...record,
        notes: generated,
      });
      pushToast({
        type: 'success',
        title: 'AI Notes Generated',
        message: `Saved summary and ${generated.actionItems.length} action item(s).`,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to generate notes.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportTranscript = (format: TranscriptExportFormat) => {
    if (record.transcriptEntries.length === 0) return;
    const { content, filename, mimeType } = buildTranscriptExport(
      format,
      record.transcriptEntries,
      record.title,
      { startedAtMs: record.startedAt, currentUserId: userId }
    );
    downloadTranscriptFile(content, filename, mimeType);
    pushToast({
      type: 'success',
      title: 'Transcript Exported',
      message: `Downloaded transcript as .${format.toUpperCase()}.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#070913]/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-notes-title"
    >
      <div className="flex h-[84vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/10 bg-[#0D1221] text-slate-100 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-white/10 px-6 py-4">
          <div className="min-w-0">
            <h2
              id="history-notes-title"
              className="truncate font-display text-lg font-semibold text-slate-100"
            >
              {record.title}
            </h2>
            <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
              <span className="font-mono">{record.targetId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDuration(record.durationSec)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeDate(record.startedAt)}</span>
              {record.participants.length > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{record.participants.join(', ')}</span>
                </>
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close session notes"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Segmented Tabs */}
        <div className="flex items-center gap-1 border-b border-white/10 bg-[#0B0F1A] px-6 py-2">
          <button
            type="button"
            onClick={() => setTab('notes')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'notes'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>AI Notes</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('transcript')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              tab === 'transcript'
                ? 'bg-indigo-600 text-white'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            <FileText className="h-3.5 w-3.5" />
            <span>Transcript ({record.transcriptEntries.length})</span>
          </button>
          {record.speakerStats && record.speakerStats.length > 0 && (
            <button
              type="button"
              onClick={() => setTab('speakers')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                tab === 'speakers'
                  ? 'bg-indigo-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              <BarChart2 className="h-3.5 w-3.5" />
              <span>Speakers ({record.speakerStats.length})</span>
            </button>
          )}
        </div>

        {/* Body */}
        <div className="min-h-0 flex-1 overflow-hidden">
          {tab === 'notes' ? (
            <MeetingNotesPanel
              notes={record.notes}
              loading={loading}
              error={error}
              transcriptCount={record.transcriptEntries.length}
              sessionTitle={record.title}
              participants={record.participants}
              onGenerate={() => void handleGenerate()}
              onToggleActionItem={(actionId) =>
                toggleSavedActionItem(record.historyId, actionId)
              }
              onExported={(format) =>
                pushToast({
                  type: 'success',
                  title: 'Notes Exported',
                  message: `Downloaded AI meeting notes as .${format.toUpperCase()}.`,
                })
              }
            />
          ) : tab === 'transcript' ? (
            <div className="flex h-full flex-col">
              <div className="flex-1 space-y-2.5 overflow-y-auto p-6">
                {record.transcriptEntries.length === 0 ? (
                  <div className="flex h-full flex-col items-center justify-center py-10 text-center">
                    <FileText className="h-7 w-7 text-slate-600" />
                    <p className="mt-2.5 text-xs font-medium text-slate-300">
                      No transcript entries saved
                    </p>
                  </div>
                ) : (
                  record.transcriptEntries.map((entry) => {
                    const isSelf = entry.senderId === userId;
                    return (
                      <div
                        key={entry.id}
                        className="rounded-xl border border-white/10 bg-[#12182B]/90 px-3.5 py-2.5"
                      >
                        <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                          <span
                            className={`font-semibold ${
                              isSelf ? 'text-cyan-300' : 'text-indigo-200'
                            }`}
                          >
                            {isSelf ? 'You' : entry.senderName}
                          </span>
                          <span className="font-mono tabular-nums text-slate-500">
                            {formatTimestamp(entry.timestamp)}
                          </span>
                        </div>
                        <p className="break-words text-xs leading-relaxed text-slate-100">
                          {entry.text}
                        </p>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 px-6 py-3">
                <span className="inline-flex items-center gap-1.5 text-xs text-slate-400">
                  <Download className="h-3.5 w-3.5" />
                  <span>Export Transcript</span>
                </span>
                <div className="flex items-center gap-1.5">
                  {TRANSCRIPT_FORMATS.map(({ format, label }) => (
                    <button
                      key={format}
                      type="button"
                      onClick={() => handleExportTranscript(format)}
                      disabled={record.transcriptEntries.length === 0}
                      className="min-h-[32px] rounded-lg border border-white/10 bg-[#12182B] px-2.5 font-mono text-[11px] font-medium text-slate-200 hover:border-indigo-400/40 hover:bg-indigo-500/15 disabled:opacity-40"
                    >
                      .{label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <div className="h-full overflow-y-auto p-6 space-y-3">
              {(record.speakerStats || []).map((speaker) => (
                <div
                  key={speaker.userId}
                  className="rounded-xl border border-white/10 bg-[#12182B]/90 p-3.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span
                      className={`truncate font-semibold ${
                        speaker.isSelf ? 'text-cyan-300' : 'text-slate-100'
                      }`}
                    >
                      {speaker.name}
                      {speaker.isSelf ? ' (You)' : ''}
                    </span>
                    <span className="font-mono tabular-nums text-cyan-200">
                      {speaker.sharePct}% · {formatDuration(speaker.speakingSec)}
                    </span>
                  </div>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full ${
                        speaker.isSelf ? 'bg-cyan-400' : 'bg-indigo-400'
                      }`}
                      style={{ width: `${Math.min(100, Math.max(2, speaker.sharePct))}%` }}
                    />
                  </div>
                  <div className="mt-2 flex items-center justify-between font-mono text-[11px] text-slate-400 tabular-nums">
                    <span>{speaker.utteranceCount} turns</span>
                    <span>{speaker.wordCount} words</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
