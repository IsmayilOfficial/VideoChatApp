import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckSquare,
  Copy,
  Download,
  FileCheck2,
  ListChecks,
  RefreshCw,
  Square,
  X,
} from 'lucide-react';
import { GeneratedMeetingNotes, NotesExportFormat } from '../types/nexora';
import { formatTimestamp } from '../utils/formatters';
import {
  buildMeetingNotesExport,
  downloadMeetingNotesFile,
} from '../utils/meetingNotesExport';

interface MeetingNotesPanelProps {
  notes: GeneratedMeetingNotes | null;
  loading: boolean;
  error: string | null;
  transcriptCount: number;
  chatCount?: number;
  sessionTitle: string;
  participants?: string[];
  onGenerate: () => void;
  onToggleActionItem: (actionId: string) => void;
  onExported?: (format: NotesExportFormat) => void;
  onClose?: () => void;
}

const EXPORT_FORMATS: { format: NotesExportFormat; label: string }[] = [
  { format: 'md', label: 'MD' },
  { format: 'txt', label: 'TXT' },
  { format: 'json', label: 'JSON' },
];

export const MeetingNotesPanel: React.FC<MeetingNotesPanelProps> = ({
  notes,
  loading,
  error,
  transcriptCount,
  chatCount = 0,
  sessionTitle,
  participants = [],
  onGenerate,
  onToggleActionItem,
  onExported,
  onClose,
}) => {
  const [copied, setCopied] = useState(false);
  const copyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasSourceContent = transcriptCount > 0 || chatCount > 0;
  const completedCount = notes
    ? notes.actionItems.filter((item) => item.completed).length
    : 0;

  const handleCopyMarkdown = async () => {
    if (!notes) return;
    const { content } = buildMeetingNotesExport('md', notes, sessionTitle, {
      participants,
    });
    try {
      await navigator.clipboard.writeText(content);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked in restricted iframe contexts.
    }
  };

  const handleDownload = (format: NotesExportFormat) => {
    if (!notes) return;
    downloadMeetingNotesFile(format, notes, sessionTitle, { participants });
    onExported?.(format);
  };

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="space-y-3 border-b border-white/10 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h3 className="font-display text-sm font-semibold text-slate-100">
              AI Meeting Notes
            </h3>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-slate-400">
              {transcriptCount} spoken {transcriptCount === 1 ? 'line' : 'lines'}
              {chatCount > 0 ? ` · ${chatCount} chat` : ''}
              {notes ? ` · Updated ${formatTimestamp(notes.generatedAt)}` : ''}
            </p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close AI notes panel"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={onGenerate}
          disabled={!hasSourceContent || loading}
          className="inline-flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-3.5 py-2 text-xs font-medium text-white hover:bg-indigo-500 disabled:cursor-not-allowed disabled:opacity-45 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors whitespace-nowrap"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>
            {loading
              ? 'Generating Notes...'
              : notes
              ? 'Refresh AI Notes'
              : 'Generate AI Notes'}
          </span>
        </button>

        {!hasSourceContent && (
          <p className="text-[11px] leading-relaxed text-slate-400">
            Enable Live Captions or send session chat messages first so AI has dialogue to summarize.
          </p>
        )}

        {error && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-200"
          >
            <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Body */}
      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {loading && !notes ? (
          <div className="space-y-4" aria-busy="true" aria-label="Generating meeting notes">
            <div className="space-y-2">
              <div className="h-3.5 w-28 rounded bg-white/10" />
              <div className="h-3 w-full rounded bg-white/5" />
              <div className="h-3 w-5/6 rounded bg-white/5" />
              <div className="h-3 w-2/3 rounded bg-white/5" />
            </div>
            <div className="space-y-2 border-t border-white/10 pt-4">
              <div className="h-3.5 w-32 rounded bg-white/10" />
              <div className="h-10 w-full rounded-xl bg-white/5" />
              <div className="h-10 w-full rounded-xl bg-white/5" />
            </div>
          </div>
        ) : !notes ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <ListChecks className="h-7 w-7 text-slate-600" />
            <p className="mt-2.5 text-xs font-medium text-slate-300">
              No AI notes generated yet
            </p>
            <p className="mt-1 max-w-[220px] text-[11px] leading-relaxed text-slate-500">
              Summarize this conversation into an executive overview, key decisions, and trackable action items saved locally.
            </p>
          </div>
        ) : (
          <>
            {/* Executive Summary */}
            <section className="space-y-1.5">
              <h4 className="text-xs font-semibold text-slate-200">Executive Summary</h4>
              <p className="text-xs leading-relaxed text-slate-300">{notes.overview}</p>
              {notes.topics.length > 0 && (
                <p className="pt-1 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">Topics: </span>
                  {notes.topics.join(' · ')}
                </p>
              )}
            </section>

            {/* Key Decisions */}
            <section className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <FileCheck2 className="h-3.5 w-3.5 text-cyan-400" />
                  <span>Key Decisions</span>
                </h4>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {notes.keyDecisions.length}
                </span>
              </div>

              {notes.keyDecisions.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No explicit decisions captured yet.
                </p>
              ) : (
                <ol className="space-y-2">
                  {notes.keyDecisions.map((item, idx) => (
                    <li
                      key={`${idx}-${item.decision.slice(0, 16)}`}
                      className="rounded-xl border border-white/10 bg-[#12182B]/80 px-3 py-2.5"
                    >
                      <p className="text-xs font-medium leading-relaxed text-slate-100">
                        {idx + 1}. {item.decision}
                      </p>
                      {item.context && (
                        <p className="mt-1 text-[11px] leading-relaxed text-slate-400">
                          {item.context}
                        </p>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </section>

            {/* Action Items */}
            <section className="space-y-2 border-t border-white/10 pt-4">
              <div className="flex items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-semibold text-slate-200">
                  <ListChecks className="h-3.5 w-3.5 text-indigo-400" />
                  <span>Action Items</span>
                </h4>
                <span className="font-mono text-[11px] tabular-nums text-slate-400">
                  {completedCount}/{notes.actionItems.length}
                </span>
              </div>

              {notes.actionItems.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  No follow-up tasks detected yet.
                </p>
              ) : (
                <ul className="space-y-2">
                  {notes.actionItems.map((item) => {
                    const priorityLabel =
                      item.priority === 'high'
                        ? 'High priority'
                        : item.priority === 'low'
                        ? 'Low priority'
                        : 'Medium priority';
                    const priorityColor =
                      item.priority === 'high'
                        ? 'text-amber-300'
                        : item.priority === 'low'
                        ? 'text-slate-400'
                        : 'text-cyan-300';

                    return (
                      <li key={item.id}>
                        <button
                          type="button"
                          onClick={() => onToggleActionItem(item.id)}
                          aria-pressed={Boolean(item.completed)}
                          className="flex w-full items-start gap-2.5 rounded-xl border border-white/10 bg-[#12182B]/80 px-3 py-2.5 text-left hover:bg-[#171F37] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
                        >
                          {item.completed ? (
                            <CheckSquare className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                          ) : (
                            <Square className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                          )}
                          <div className="min-w-0 flex-1">
                            <p
                              className={`text-xs leading-relaxed ${
                                item.completed
                                  ? 'text-slate-400 line-through'
                                  : 'text-slate-100'
                              }`}
                            >
                              {item.task}
                            </p>
                            <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                              <span className={priorityColor}>{priorityLabel}</span>
                              {item.owner && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="text-slate-300">{item.owner}</span>
                                </>
                              )}
                              {item.dueHint && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{item.dueHint}</span>
                                </>
                              )}
                            </p>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>

            {/* Open Questions */}
            {notes.followUpQuestions.length > 0 && (
              <section className="space-y-2 border-t border-white/10 pt-4">
                <h4 className="text-xs font-semibold text-slate-200">Open Questions</h4>
                <ul className="space-y-1.5">
                  {notes.followUpQuestions.map((q, idx) => (
                    <li
                      key={`${idx}-${q.slice(0, 12)}`}
                      className="text-xs leading-relaxed text-slate-300"
                    >
                      · {q}
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        )}
      </div>

      {/* Footer Export Controls */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
            <Download className="h-3 w-3" />
            <span>Export Notes</span>
          </span>

          <button
            type="button"
            onClick={() => void handleCopyMarkdown()}
            disabled={!notes}
            aria-label="Copy meeting notes as Markdown"
            className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-[#12182B] px-2 text-[11px] font-medium text-slate-200 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-40 whitespace-nowrap"
          >
            {copied ? (
              <>
                <Check className="h-3 w-3 text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" />
                <span>Copy MD</span>
              </>
            )}
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5">
          {EXPORT_FORMATS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              onClick={() => handleDownload(format)}
              disabled={!notes}
              aria-label={`Download meeting notes as ${label}`}
              className="min-h-[34px] rounded-lg border border-white/10 bg-[#12182B] font-mono text-[11px] font-medium text-slate-200 transition-colors hover:border-indigo-400/40 hover:bg-indigo-500/15 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-40"
            >
              .{label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
