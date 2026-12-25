import React, { useMemo, useState } from 'react';
import {
  Clock,
  Cloud,
  FileText,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Search,
  Trash2,
  UserPlus,
  Video,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CloudRecordingsModal } from '../components/CloudRecordingsModal';
import { HistoryNotesModal } from '../components/HistoryNotesModal';
import { useNexora } from '../context/NexoraContext';
import { formatDuration, formatRelativeDate } from '../utils/formatters';

type HistoryFilter = 'all' | 'completed' | 'missed';

export const HistoryPage: React.FC = () => {
  const {
    history,
    savedRecords,
    contacts,
    saveContact,
    clearHistory,
    initiateDirectCall,
    pushToast,
  } = useNexora();
  const navigate = useNavigate();

  const [filter, setFilter] = useState<HistoryFilter>('all');
  const [query, setQuery] = useState('');
  const [selectedRecordId, setSelectedRecordId] = useState<string | null>(null);
  const [cloudRecordingsOpen, setCloudRecordingsOpen] = useState(false);

  const selectedRecord = selectedRecordId ? savedRecords[selectedRecordId] || null : null;

  const filtered = useMemo(() => {
    return history.filter((item) => {
      if (filter === 'completed' && item.status !== 'completed') return false;
      if (
        filter === 'missed' &&
        item.status !== 'missed' &&
        item.status !== 'rejected' &&
        item.status !== 'timeout'
      ) {
        return false;
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        return (
          item.title.toLowerCase().includes(q) ||
          item.targetId.toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [history, filter, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 rounded-2xl border border-white/10 bg-[#0D1221] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Call & Meeting Log
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Local browser history of your direct calls, hosted or joined rooms, saved transcripts, and AI meeting notes.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setCloudRecordingsOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-cyan-400/40 bg-cyan-600/20 px-3.5 py-1.5 text-xs font-medium text-cyan-100 hover:bg-cyan-600/30 transition-colors whitespace-nowrap"
            >
              <Cloud className="h-3.5 w-3.5 text-cyan-300" />
              <span>Cloud Recordings</span>
            </button>

            {history.length > 0 && (
              <button
                type="button"
                onClick={clearHistory}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-1.5 text-xs font-medium text-rose-300 hover:bg-rose-500/20 transition-colors whitespace-nowrap"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear History</span>
              </button>
            )}
          </div>
        </div>

        {/* Search and Segmented Filter */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by name, ID, or room code..."
              className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#12182B] pr-3.5 pl-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div className="inline-flex items-center gap-1 rounded-xl border border-white/10 bg-[#12182B] p-1 self-start">
            {(['all', 'completed', 'missed'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setFilter(tab)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap ${
                  filter === tab
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tab}
              </button>
            ))}
          </div>
        </div>

        {/* Records */}
        {filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-14 text-center">
            <Clock className="h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">
              {history.length === 0 ? 'No call history recorded yet' : 'No matching records'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {history.length === 0
                ? 'Completed, missed, and joined sessions will appear here automatically.'
                : 'Try clearing your search query or switching the status filter.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-t border-white/10">
            {filtered.map((item) => {
              const saved = savedRecords[item.id];
              const hasNotes = Boolean(saved?.notes);
              const hasTranscript = Boolean(saved && saved.transcriptEntries.length > 0);
              const openActionCount =
                saved?.notes?.actionItems.filter((a) => !a.completed).length || 0;

              return (
                <div
                  key={item.id}
                  className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#12182B]">
                      {item.kind === 'room' ? (
                        <Video className="h-4 w-4 text-indigo-400" />
                      ) : item.direction === 'incoming' ? (
                        <PhoneIncoming className="h-4 w-4 text-cyan-400" />
                      ) : (
                        <PhoneOutgoing className="h-4 w-4 text-violet-400" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-slate-100">{item.title}</p>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                        <span className="font-mono">{item.targetId}</span>
                        <span aria-hidden="true">·</span>
                        <span className="capitalize">{item.direction}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={
                            item.status === 'completed'
                              ? 'text-emerald-400 capitalize'
                              : 'text-amber-400 capitalize'
                          }
                        >
                          {item.status}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDuration(item.durationSec)}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeDate(item.startedAt)}</span>
                        {hasNotes && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-indigo-300">
                              AI notes ({openActionCount} open)
                            </span>
                          </>
                        )}
                        {!hasNotes && hasTranscript && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-cyan-300">Transcript saved</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
                    {(hasNotes || hasTranscript) && (
                      <button
                        type="button"
                        onClick={() => setSelectedRecordId(item.id)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
                      >
                        <FileText className="h-3.5 w-3.5" />
                        <span>{hasNotes ? 'View Notes' : 'Transcript & Notes'}</span>
                      </button>
                    )}

                    {item.kind === 'direct' &&
                      !contacts.some((c) => c.userId === item.targetId.toUpperCase()) && (
                        <button
                          type="button"
                          onClick={() => {
                            saveContact({
                              userId: item.targetId,
                              name: item.title || item.targetId,
                            });
                            pushToast({
                              type: 'success',
                              title: 'Contact Saved',
                              message: `${item.title || item.targetId} added to contacts.`,
                            });
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                        >
                          <UserPlus className="h-3.5 w-3.5 text-cyan-400" />
                          <span>Save Contact</span>
                        </button>
                      )}

                    <button
                      type="button"
                      onClick={() => {
                        if (item.kind === 'room') {
                          navigate(`/room/${item.targetId}`);
                        } else {
                          void initiateDirectCall(item.targetId);
                        }
                      }}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                    >
                      {item.kind === 'room' ? (
                        <>
                          <Video className="h-3.5 w-3.5" />
                          <span>Open Room</span>
                        </>
                      ) : (
                        <>
                          <Phone className="h-3.5 w-3.5" />
                          <span>Dial</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <HistoryNotesModal
        record={selectedRecord}
        open={Boolean(selectedRecord)}
        onClose={() => setSelectedRecordId(null)}
      />

      <CloudRecordingsModal
        open={cloudRecordingsOpen}
        onClose={() => setCloudRecordingsOpen(false)}
      />
    </div>
  );
};
