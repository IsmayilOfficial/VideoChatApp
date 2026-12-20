import { TranscriptEntry, TranscriptExportFormat } from '../types/nexora';
import { formatTimestamp } from './formatters';

export interface TranscriptSpeakerOption {
  id: string;
  label: string;
}

export function getUniqueTranscriptSpeakers(
  entries: TranscriptEntry[],
  currentUserId: string
): TranscriptSpeakerOption[] {
  const seen = new Map<string, string>();
  for (const entry of entries) {
    if (!seen.has(entry.senderId)) {
      seen.set(
        entry.senderId,
        entry.senderId === currentUserId ? 'You' : entry.senderName
      );
    }
  }
  return Array.from(seen.entries()).map(([id, label]) => ({ id, label }));
}

export function filterTranscriptEntries(
  entries: TranscriptEntry[],
  query: string,
  speakerFilter: string
): TranscriptEntry[] {
  const normalizedQuery = query.trim().toLowerCase();
  return entries.filter((entry) => {
    if (speakerFilter && speakerFilter !== 'all' && entry.senderId !== speakerFilter) {
      return false;
    }
    if (!normalizedQuery) return true;
    return (
      entry.text.toLowerCase().includes(normalizedQuery) ||
      entry.senderName.toLowerCase().includes(normalizedQuery)
    );
  });
}

function resolveSpeakerLabel(entry: TranscriptEntry, currentUserId?: string): string {
  return currentUserId && entry.senderId === currentUserId ? 'You' : entry.senderName;
}

function formatIsoDate(ms: number): string {
  return new Date(ms).toISOString();
}

function padTwo(n: number): string {
  return n.toString().padStart(2, '0');
}

function padThree(n: number): string {
  return n.toString().padStart(3, '0');
}

export function formatSrtTime(offsetMs: number): string {
  const safe = Math.max(0, Math.floor(offsetMs));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${padTwo(hours)}:${padTwo(minutes)}:${padTwo(seconds)},${padThree(millis)}`;
}

export function formatTranscriptTxt(
  entries: TranscriptEntry[],
  title: string,
  currentUserId?: string
): string {
  const lines: string[] = [
    `${title} — Transcript`,
    `Exported: ${formatIsoDate(Date.now())}`,
    `Entries: ${entries.length}`,
    '',
  ];
  for (const entry of entries) {
    const speaker = resolveSpeakerLabel(entry, currentUserId);
    lines.push(`[${formatTimestamp(entry.timestamp)}] ${speaker}: ${entry.text}`);
  }
  return lines.join('\n');
}

export function formatTranscriptMarkdown(
  entries: TranscriptEntry[],
  title: string,
  currentUserId?: string
): string {
  const lines: string[] = [
    `# ${title} — Transcript`,
    '',
    `- **Exported**: ${formatIsoDate(Date.now())}`,
    `- **Entries**: ${entries.length}`,
    '',
    '---',
    '',
  ];
  for (const entry of entries) {
    const speaker = resolveSpeakerLabel(entry, currentUserId);
    const escapedText = entry.text.replace(/\r?\n/g, ' ');
    lines.push(`**[${formatTimestamp(entry.timestamp)}] ${speaker}:** ${escapedText}  `);
  }
  return lines.join('\n');
}

export function formatTranscriptJson(
  entries: TranscriptEntry[],
  title: string,
  currentUserId?: string
): string {
  const payload = {
    title,
    exportedAt: formatIsoDate(Date.now()),
    entryCount: entries.length,
    entries: entries.map((entry) => ({
      id: entry.id,
      senderId: entry.senderId,
      senderName: resolveSpeakerLabel(entry, currentUserId),
      text: entry.text,
      language: entry.language ?? null,
      timestamp: entry.timestamp,
      isoTime: formatIsoDate(entry.timestamp),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function formatTranscriptSrt(
  entries: TranscriptEntry[],
  startedAtMs?: number,
  currentUserId?: string
): string {
  if (entries.length === 0) return '';
  const baseMs = startedAtMs ?? entries[0].timestamp;
  const blocks: string[] = [];

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const startOffset = Math.max(0, entry.timestamp - baseMs);
    const nextTimestamp = entries[i + 1]?.timestamp;
    const estimatedDuration = Math.min(8000, Math.max(2000, entry.text.length * 60));
    const endOffset = nextTimestamp
      ? Math.max(startOffset + 1000, Math.min(nextTimestamp - baseMs - 100, startOffset + estimatedDuration))
      : startOffset + estimatedDuration;

    const speaker = resolveSpeakerLabel(entry, currentUserId);
    blocks.push(
      [
        String(i + 1),
        `${formatSrtTime(startOffset)} --> ${formatSrtTime(endOffset)}`,
        `${speaker}: ${entry.text}`,
      ].join('\n')
    );
  }

  return blocks.join('\n\n') + '\n';
}

export function buildTranscriptExport(
  format: TranscriptExportFormat,
  entries: TranscriptEntry[],
  title: string,
  options?: { startedAtMs?: number; currentUserId?: string }
): { content: string; filename: string; mimeType: string } {
  const safeSlug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'nexora-session';
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = `${safeSlug}-transcript-${dateStamp}`;

  switch (format) {
    case 'md':
      return {
        content: formatTranscriptMarkdown(entries, title, options?.currentUserId),
        filename: `${baseName}.md`,
        mimeType: 'text/markdown;charset=utf-8',
      };
    case 'json':
      return {
        content: formatTranscriptJson(entries, title, options?.currentUserId),
        filename: `${baseName}.json`,
        mimeType: 'application/json;charset=utf-8',
      };
    case 'srt':
      return {
        content: formatTranscriptSrt(entries, options?.startedAtMs, options?.currentUserId),
        filename: `${baseName}.srt`,
        mimeType: 'application/x-subrip;charset=utf-8',
      };
    case 'txt':
    default:
      return {
        content: formatTranscriptTxt(entries, title, options?.currentUserId),
        filename: `${baseName}.txt`,
        mimeType: 'text/plain;charset=utf-8',
      };
  }
}

export function downloadTranscriptFile(
  content: string,
  filename: string,
  mimeType: string
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.rel = 'noopener';
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
