import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart2,
  Check,
  Copy,
  Download,
  FileText,
  Languages,
  Loader2,
  Mic,
  MicOff,
  Search,
  Subtitles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  CAPTION_TRANSLATION_OPTIONS,
  getCaptionTranslationOption,
} from '../constants/captionLanguages';
import { SPEECH_LANGUAGE_OPTIONS } from '../hooks/useSpeechTranscription';
import { SpeakerStatEntry, TranscriptEntry, TranscriptExportFormat } from '../types/nexora';
import { formatDuration, formatTimestamp } from '../utils/formatters';
import {
  buildTranscriptExport,
  downloadTranscriptFile,
  filterTranscriptEntries,
  getUniqueTranscriptSpeakers,
} from '../utils/transcriptExport';

export interface InterimCaptionItem {
  senderId: string;
  senderName: string;
  text: string;
}

interface TranscriptPanelProps {
  entries: TranscriptEntry[];
  currentUserId: string;
  sessionTitle: string;
  sessionStartedAt?: number;
  supported: boolean;
  enabled: boolean;
  listening: boolean;
  audioEnabled: boolean;
  language: string;
  translationLanguage?: string;
  translationsByEntryId?: Record<string, string>;
  translating?: boolean;
  translationError?: string | null;
  speakerStats?: SpeakerStatEntry[];
  totalSpeakingSec?: number;
  error?: string | null;
  localInterimText?: string;
  remoteInterims?: InterimCaptionItem[];
  onToggleTranscription: () => void;
  onChangeLanguage: (language: string) => void;
  onChangeTranslationLanguage?: (language: string) => void;
  onClearEntries: () => void;
  onExported?: (format: TranscriptExportFormat) => void;
  onClose?: () => void;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlightedText(text: string, query: string): React.ReactNode {
  const clean = query.trim();
  if (!clean) return text;
  const regex = new RegExp(`(${escapeRegex(clean)})`, 'gi');
  const parts = text.split(regex);
  if (parts.length === 1) return text;

  const lowerClean = clean.toLowerCase();
  return parts.map((part, idx) =>
    part.toLowerCase() === lowerClean ? (
      <mark
        key={`${idx}-${part}`}
        className="rounded bg-cyan-500/30 px-0.5 text-cyan-100"
      >
        {part}
      </mark>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

const EXPORT_FORMATS: { format: TranscriptExportFormat; label: string }[] = [
  { format: 'txt', label: 'TXT' },
  { format: 'md', label: 'MD' },
  { format: 'json', label: 'JSON' },
  { format: 'srt', label: 'SRT' },
];

export const TranscriptPanel: React.FC<TranscriptPanelProps> = ({
  entries,
  currentUserId,
  sessionTitle,
  sessionStartedAt,
  supported,
  enabled,
  listening,
  audioEnabled,
  language,
  translationLanguage = 'off',
  translationsByEntryId = {},
  translating = false,
  translationError = null,
  speakerStats = [],
  totalSpeakingSec = 0,
  error,
  localInterimText = '',
  remoteInterims = [],
  onToggleTranscription,
  onChangeLanguage,
  onChangeTranslationLanguage,
  onClearEntries,
  onExported,
  onClose,
}) => {
  const [viewMode, setViewMode] = useState<'feed' | 'stats'>('feed');
  const [searchQuery, setSearchQuery] = useState('');
  const [speakerFilter, setSpeakerFilter] = useState('all');
  const [copied, setCopied] = useState(false);
  const endRef = useRef<HTMLDivElement | null>(null);
  const copyTimerRef = useRef<number | null>(null);

  const speakers = useMemo(
    () => getUniqueTranscriptSpeakers(entries, currentUserId),
    [entries, currentUserId]
  );

  useEffect(() => {
    if (speakerFilter !== 'all' && !speakers.some((s) => s.id === speakerFilter)) {
      setSpeakerFilter('all');
    }
  }, [speakers, speakerFilter]);

  const filteredEntries = useMemo(
    () => filterTranscriptEntries(entries, searchQuery, speakerFilter),
    [entries, searchQuery, speakerFilter]
  );

  useEffect(() => {
    if (viewMode === 'feed' && !searchQuery.trim() && speakerFilter === 'all') {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [entries.length, localInterimText, remoteInterims.length, searchQuery, speakerFilter, viewMode]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const hasFilters = Boolean(searchQuery.trim()) || speakerFilter !== 'all';
  const exportSource = hasFilters ? filteredEntries : entries;

  const handleDownload = (format: TranscriptExportFormat) => {
    if (exportSource.length === 0) return;
    const { content, filename, mimeType } = buildTranscriptExport(
      format,
      exportSource,
      sessionTitle,
      { startedAtMs: sessionStartedAt, currentUserId }
    );
    downloadTranscriptFile(content, filename, mimeType);
    onExported?.(format);
  };

  const handleCopy = async () => {
    if (exportSource.length === 0) return;
    const { content } = buildTranscriptExport('txt', exportSource, sessionTitle, {
      startedAtMs: sessionStartedAt,
      currentUserId,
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

  const activeInterims = useMemo<InterimCaptionItem[]>(() => {
    const items: InterimCaptionItem[] = [];
    if (localInterimText.trim()) {
      items.push({
        senderId: currentUserId,
        senderName: 'You',
        text: localInterimText.trim(),
      });
    }
    for (const remote of remoteInterims) {
      if (remote.text.trim()) {
        items.push(remote);
      }
    }
    return items;
  }, [localInterimText, remoteInterims, currentUserId]);

  const statusText = !supported
    ? 'Live mic transcription unavailable in this browser'
    : !enabled
    ? 'Captions paused'
    : !audioEnabled
    ? 'Paused while muted'
    : listening
    ? 'Listening live'
    : 'Starting speech recognition…';

  const targetOption = getCaptionTranslationOption(translationLanguage);
  const translationActive = targetOption.code !== 'off';

  return (
    <div className="flex h-full flex-col">
      {/* Header */}
      <div className="space-y-2.5 border-b border-white/10 px-4 py-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h3 className="font-display text-sm font-semibold text-slate-100">
                Live Transcript
              </h3>
              <span
                className={`h-2 w-2 shrink-0 rounded-full ${
                  listening && audioEnabled && enabled
                    ? 'bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.75)]'
                    : enabled && !audioEnabled
                    ? 'bg-amber-400'
                    : 'bg-slate-600'
                }`}
                aria-hidden="true"
              />
            </div>
            <p className="mt-0.5 text-[11px] text-slate-400">{statusText}</p>
          </div>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close transcript panel"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* View Mode Switcher: Live Feed vs Speaker Stats */}
        <div
          role="tablist"
          aria-label="Transcript panel view"
          className="grid grid-cols-2 gap-1 rounded-xl border border-white/10 bg-[#080B15] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'feed'}
            onClick={() => setViewMode('feed')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              viewMode === 'feed'
                ? 'bg-[#17203A] text-slate-100 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <Subtitles className="h-3.5 w-3.5" />
            <span>Live Feed</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'stats'}
            onClick={() => setViewMode('stats')}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
              viewMode === 'stats'
                ? 'bg-[#17203A] text-cyan-200 shadow-sm'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <BarChart2 className="h-3.5 w-3.5" />
            <span>Speaker Stats</span>
          </button>
        </div>

        {/* Toggle + Spoken Language */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleTranscription}
            disabled={!supported}
            className={`inline-flex min-h-[36px] flex-1 items-center justify-center gap-1.5 rounded-xl border px-3 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap ${
              enabled
                ? 'border-cyan-400/40 bg-cyan-500/15 text-cyan-100 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-white/5'
            }`}
          >
            {enabled ? (
              <>
                <Subtitles className="h-3.5 w-3.5" />
                Stop Captions
              </>
            ) : (
              <>
                <Mic className="h-3.5 w-3.5" />
                Start Captions
              </>
            )}
          </button>

          <select
            aria-label="Transcription language"
            value={language}
            disabled={!supported}
            onChange={(e) => onChangeLanguage(e.target.value)}
            className="min-h-[36px] max-w-[126px] rounded-xl border border-white/10 bg-[#12182B] px-2 text-[11px] text-slate-200 focus:border-indigo-500 focus:outline-none disabled:opacity-45"
          >
            {SPEECH_LANGUAGE_OPTIONS.map((opt) => (
              <option key={opt.code} value={opt.code} className="bg-[#0B0F1A] text-slate-100">
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        {/* Live Caption Translation Selector */}
        {onChangeTranslationLanguage && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-white/10 bg-[#101629] px-2.5 py-1.5">
            <label
              htmlFor="caption-translation-select"
              className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 whitespace-nowrap"
            >
              <Languages
                className={`h-3.5 w-3.5 ${translationActive ? 'text-cyan-300' : 'text-slate-400'}`}
              />
              <span>Translate to</span>
              {translating && <Loader2 className="h-3 w-3 animate-spin text-cyan-300" />}
            </label>
            <select
              id="caption-translation-select"
              aria-label="Translate captions to"
              value={translationLanguage}
              onChange={(e) => onChangeTranslationLanguage(e.target.value)}
              className="min-h-[28px] max-w-[140px] rounded-lg border border-white/10 bg-[#0A0F1D] px-2 text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              {CAPTION_TRANSLATION_OPTIONS.map((opt) => (
                <option key={opt.code} value={opt.code} className="bg-[#0B0F1A] text-slate-100">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        )}

        {/* Search & Speaker filter (Feed View) */}
        {viewMode === 'feed' && (
          <div className="space-y-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search transcript..."
                aria-label="Search transcript"
                className="min-h-[36px] w-full rounded-xl border border-white/10 bg-[#12182B] pl-8 pr-8 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear transcript search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-100"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center justify-between gap-2">
              <select
                aria-label="Filter by speaker"
                value={speakerFilter}
                onChange={(e) => setSpeakerFilter(e.target.value)}
                className="min-h-[32px] min-w-0 flex-1 rounded-lg border border-white/10 bg-[#12182B] px-2 text-[11px] text-slate-300 focus:border-indigo-500 focus:outline-none"
              >
                <option value="all" className="bg-[#0B0F1A] text-slate-100">
                  All speakers ({entries.length})
                </option>
                {speakers.map((speaker) => (
                  <option
                    key={speaker.id}
                    value={speaker.id}
                    className="bg-[#0B0F1A] text-slate-100"
                  >
                    {speaker.label}
                  </option>
                ))}
              </select>

              {hasFilters && (
                <span className="shrink-0 font-mono text-[11px] tabular-nums text-cyan-300">
                  {filteredEntries.length} match{filteredEntries.length === 1 ? '' : 'es'}
                </span>
              )}
            </div>
          </div>
        )}

        {/* Notices */}
        {!supported && (
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] leading-relaxed text-amber-200">
            Speech recognition requires Chrome, Edge, or Safari. Live captions sent by other
            participants will still appear here.
          </div>
        )}

        {supported && enabled && !audioEnabled && (
          <div className="flex items-center gap-2 rounded-xl border border-amber-500/25 bg-amber-500/10 px-3 py-1.5 text-[11px] text-amber-200">
            <MicOff className="h-3.5 w-3.5 shrink-0" />
            <span>Unmute your microphone to continue transcribing.</span>
          </div>
        )}

        {(error || translationError) && (
          <div
            role="alert"
            className="rounded-xl border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-[11px] leading-relaxed text-rose-200"
          >
            {error || translationError}
          </div>
        )}
      </div>

      {/* Scrollable Body */}
      {viewMode === 'stats' ? (
        <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-label="Speaker participation statistics">
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-xl border border-white/10 bg-[#12182B]/80 p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Talk Time
              </div>
              <div className="mt-1 font-mono text-base font-semibold text-slate-100 tabular-nums">
                {formatDuration(totalSpeakingSec)}
              </div>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#12182B]/80 p-3">
              <div className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
                Active Speakers
              </div>
              <div className="mt-1 flex items-center gap-1.5 font-mono text-base font-semibold text-cyan-300 tabular-nums">
                <Users className="h-3.5 w-3.5" />
                <span>{speakerStats.filter((s) => s.speakingSec > 0 || s.utteranceCount > 0).length}</span>
              </div>
            </div>
          </div>

          {speakerStats.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-8 text-center">
              <BarChart2 className="h-7 w-7 text-slate-600" />
              <p className="mt-2.5 text-xs font-medium text-slate-300">
                No speaking activity yet
              </p>
              <p className="mt-1 max-w-[210px] text-[11px] leading-relaxed text-slate-500">
                Talk-time share, turns, and word counts update live as participants speak.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {speakerStats.map((stat) => (
                <div
                  key={stat.userId}
                  className="rounded-xl border border-white/10 bg-[#12182B]/90 p-3"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="truncate font-semibold text-slate-100">
                      {stat.name}
                      {stat.isSelf && (
                        <span className="ml-1.5 text-[11px] font-normal text-cyan-300">
                          (You)
                        </span>
                      )}
                    </span>
                    <span className="shrink-0 font-mono text-[11px] font-semibold text-cyan-300 tabular-nums">
                      {stat.sharePct}%
                    </span>
                  </div>

                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        stat.isSelf ? 'bg-cyan-400' : 'bg-indigo-400'
                      }`}
                      style={{ width: `${Math.max(stat.sharePct > 0 ? 4 : 0, stat.sharePct)}%` }}
                    />
                  </div>

                  <div className="mt-2 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                    <span>{formatDuration(stat.speakingSec)}</span>
                    <span>
                      {stat.utteranceCount} turn{stat.utteranceCount === 1 ? '' : 's'} ·{' '}
                      {stat.wordCount} word{stat.wordCount === 1 ? '' : 's'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : (
        <div className="flex-1 space-y-2.5 overflow-y-auto p-4">
          {filteredEntries.length === 0 && activeInterims.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-8 text-center">
              <FileText className="h-7 w-7 text-slate-600" />
              <p className="mt-2.5 text-xs font-medium text-slate-300">
                {hasFilters ? 'No matching lines' : 'No transcript entries yet'}
              </p>
              <p className="mt-1 max-w-[210px] text-[11px] leading-relaxed text-slate-500">
                {hasFilters
                  ? 'Try a different keyword or clear the speaker filter.'
                  : 'Start captions to log spoken dialogue with timestamps and export options.'}
              </p>
            </div>
          ) : (
            <>
              {filteredEntries.map((entry) => {
                const isSelf = entry.senderId === currentUserId;
                const translated = translationActive ? translationsByEntryId[entry.id] : undefined;
                return (
                  <div
                    key={entry.id}
                    className={`rounded-xl border px-3 py-2.5 ${
                      isSelf
                        ? 'border-indigo-500/25 bg-indigo-500/10'
                        : 'border-white/10 bg-[#12182B]/90'
                    }`}
                  >
                    <div className="mb-1 flex items-center justify-between gap-2 text-[11px]">
                      <span
                        className={`truncate font-semibold ${
                          isSelf ? 'text-cyan-300' : 'text-indigo-200'
                        }`}
                      >
                        {isSelf ? 'You' : entry.senderName}
                      </span>
                      <span className="shrink-0 font-mono tabular-nums text-slate-500">
                        {formatTimestamp(entry.timestamp)}
                      </span>
                    </div>
                    <p className="break-words text-xs leading-relaxed text-slate-100">
                      {renderHighlightedText(entry.text, searchQuery)}
                    </p>
                    {translated && (
                      <div className="mt-1.5 border-t border-white/10 pt-1.5 text-xs leading-relaxed text-cyan-100">
                        <span className="mr-1.5 rounded border border-cyan-400/30 bg-cyan-500/15 px-1 py-0.2 font-mono text-[9px] font-semibold text-cyan-200">
                          {targetOption.shortLabel}
                        </span>
                        <span>{renderHighlightedText(translated, searchQuery)}</span>
                      </div>
                    )}
                  </div>
                );
              })}

              {!hasFilters &&
                activeInterims.map((item) => {
                  const isSelf = item.senderId === currentUserId;
                  return (
                    <div
                      key={`interim-${item.senderId}`}
                      className="rounded-xl border border-dashed border-cyan-400/30 bg-cyan-500/5 px-3 py-2"
                    >
                      <div className="mb-0.5 flex items-center justify-between gap-2 text-[10px]">
                        <span className="font-semibold text-cyan-300">
                          {isSelf ? 'You' : item.senderName}
                        </span>
                        <span className="text-cyan-400/80">Speaking…</span>
                      </div>
                      <p className="break-words text-xs italic leading-relaxed text-slate-200/85">
                        {item.text}
                      </p>
                    </div>
                  );
                })}
            </>
          )}
          <div ref={endRef} />
        </div>
      )}

      {/* Footer Export Controls */}
      <div className="space-y-2 border-t border-white/10 p-3">
        <div className="flex items-center justify-between gap-1.5">
          <span className="inline-flex items-center gap-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
            <Download className="h-3 w-3" />
            Export {hasFilters ? 'Filtered' : 'Log'}
          </span>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={handleCopy}
              disabled={exportSource.length === 0}
              aria-label="Copy transcript to clipboard"
              className="inline-flex h-7 items-center gap-1 rounded-lg border border-white/10 bg-[#12182B] px-2 text-[11px] font-medium text-slate-200 hover:bg-white/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 disabled:opacity-40"
            >
              {copied ? (
                <>
                  <Check className="h-3 w-3 text-emerald-400" />
                  Copied
                </>
              ) : (
                <>
                  <Copy className="h-3 w-3" />
                  Copy
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onClearEntries}
              disabled={entries.length === 0}
              aria-label="Clear transcript view"
              title="Clear your local transcript view"
              className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-white/10 bg-[#12182B] text-slate-400 hover:border-rose-400/40 hover:bg-rose-500/10 hover:text-rose-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-rose-400 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-1.5">
          {EXPORT_FORMATS.map(({ format, label }) => (
            <button
              key={format}
              type="button"
              onClick={() => handleDownload(format)}
              disabled={exportSource.length === 0}
              aria-label={`Export transcript as ${label}`}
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
