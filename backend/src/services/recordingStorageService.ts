import fs from 'fs';
import path from 'path';
import { RecordingTranscriptEntry, StoredRecordingMetadata } from '../types/signaling';

const RECORDINGS_DIR = path.resolve(process.cwd(), 'data', 'recordings');

function ensureDirectoryExists(): void {
  try {
    if (!fs.existsSync(RECORDINGS_DIR)) {
      fs.mkdirSync(RECORDINGS_DIR, { recursive: true });
    }
  } catch {
    // Ignore in read-only setups
  }
}

function sanitizeSlug(value: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return clean || 'nexora-meeting';
}

function padTwo(n: number): string {
  return n.toString().padStart(2, '0');
}

function padThree(n: number): string {
  return n.toString().padStart(3, '0');
}

export function formatVttTime(offsetMs: number): string {
  const safe = Math.max(0, Math.floor(offsetMs));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${padTwo(hours)}:${padTwo(minutes)}:${padTwo(seconds)}.${padThree(millis)}`;
}

export function formatSrtTime(offsetMs: number): string {
  const safe = Math.max(0, Math.floor(offsetMs));
  const hours = Math.floor(safe / 3_600_000);
  const minutes = Math.floor((safe % 3_600_000) / 60_000);
  const seconds = Math.floor((safe % 60_000) / 1000);
  const millis = safe % 1000;
  return `${padTwo(hours)}:${padTwo(minutes)}:${padTwo(seconds)},${padThree(millis)}`;
}

export function generateVttTranscript(entries: RecordingTranscriptEntry[], startedAtMs?: number): string {
  if (!entries || entries.length === 0) {
    return 'WEBVTT\n\nNOTE No spoken dialogue recorded in this meeting session.\n';
  }
  const baseMs = startedAtMs ?? entries[0].timestamp;
  const lines: string[] = ['WEBVTT', ''];

  entries.forEach((entry, idx) => {
    const startOffset = Math.max(0, entry.timestamp - baseMs);
    const estimatedDuration = Math.min(8000, Math.max(2000, entry.text.length * 65));
    const nextTimestamp = entries[idx + 1]?.timestamp;
    const endOffset = nextTimestamp
      ? Math.max(startOffset + 1000, Math.min(nextTimestamp - baseMs - 100, startOffset + estimatedDuration))
      : startOffset + estimatedDuration;

    lines.push(String(idx + 1));
    lines.push(`${formatVttTime(startOffset)} --> ${formatVttTime(endOffset)}`);
    lines.push(`<v ${entry.senderName}> ${entry.text}`);
    lines.push('');
  });

  return lines.join('\n');
}

export function generateSrtTranscript(entries: RecordingTranscriptEntry[], startedAtMs?: number): string {
  if (!entries || entries.length === 0) {
    return '1\n00:00:00,000 --> 00:00:05,000\n[No spoken dialogue recorded in this session]\n';
  }
  const baseMs = startedAtMs ?? entries[0].timestamp;
  const blocks: string[] = [];

  entries.forEach((entry, idx) => {
    const startOffset = Math.max(0, entry.timestamp - baseMs);
    const estimatedDuration = Math.min(8000, Math.max(2000, entry.text.length * 65));
    const nextTimestamp = entries[idx + 1]?.timestamp;
    const endOffset = nextTimestamp
      ? Math.max(startOffset + 1000, Math.min(nextTimestamp - baseMs - 100, startOffset + estimatedDuration))
      : startOffset + estimatedDuration;

    blocks.push([
      String(idx + 1),
      `${formatSrtTime(startOffset)} --> ${formatSrtTime(endOffset)}`,
      `${entry.senderName}: ${entry.text}`,
    ].join('\n'));
  });

  return blocks.join('\n\n') + '\n';
}

export function generateTxtTranscript(entries: RecordingTranscriptEntry[], title: string): string {
  const dateStr = new Date().toISOString();
  const lines: string[] = [
    `NEXORA CLOUD MEETING TRANSCRIPT`,
    `Session: ${title}`,
    `Generated: ${dateStr}`,
    `Total Entries: ${entries.length}`,
    '--------------------------------------------------',
  ];

  if (!entries || entries.length === 0) {
    lines.push('No spoken audio dialogue was transcribed for this meeting.');
  } else {
    entries.forEach((entry) => {
      const timeStr = new Date(entry.timestamp).toLocaleTimeString();
      lines.push(`[${timeStr}] ${entry.senderName}: ${entry.text}`);
    });
  }

  return lines.join('\n');
}

export class RecordingStorageService {
  private inMemoryMetadata = new Map<string, StoredRecordingMetadata>();
  private inMemoryBuffers = new Map<string, Buffer>();

  constructor() {
    ensureDirectoryExists();
    this.loadFromDisk();
  }

  private loadFromDisk(): void {
    try {
      if (!fs.existsSync(RECORDINGS_DIR)) return;
      const files = fs.readdirSync(RECORDINGS_DIR);
      for (const file of files) {
        if (file.endsWith('.meta.json')) {
          const filePath = path.join(RECORDINGS_DIR, file);
          const raw = fs.readFileSync(filePath, 'utf-8');
          const meta = JSON.parse(raw) as StoredRecordingMetadata;
          this.inMemoryMetadata.set(meta.id, meta);
        }
      }
    } catch {
      // Ignore disk load errors
    }
  }

  public saveRecording(input: {
    buffer: Buffer;
    title: string;
    roomId?: string;
    durationSec?: number;
    mimeType?: string;
    uploaderUserId: string;
    uploaderName: string;
    transcriptEntries?: RecordingTranscriptEntry[];
  }): StoredRecordingMetadata {
    ensureDirectoryExists();

    const id = `rec_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const safeTitle = input.title.trim() || 'Meeting Recording';
    const dateStamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
    const filename = `nexora-${sanitizeSlug(safeTitle)}-${dateStamp}.webm`;
    const mimeType = input.mimeType || 'video/webm';
    const durationSec = Math.max(0, input.durationSec || 0);
    const transcriptEntries = input.transcriptEntries || [];
    const size = input.buffer.length;
    const createdAt = Date.now();
    const roomId = input.roomId || 'general';

    const metadata: StoredRecordingMetadata = {
      id,
      roomId,
      title: safeTitle,
      filename,
      mimeType,
      size,
      durationSec,
      createdAt,
      uploaderUserId: input.uploaderUserId,
      uploaderName: input.uploaderName,
      transcriptEntries,
      hasTranscript: transcriptEntries.length > 0,
      streamUrl: `/api/recordings/${id}/stream`,
      downloadUrl: `/api/recordings/${id}/download`,
      transcriptDownloadUrl: `/api/recordings/${id}/transcript`,
    };

    // Keep in-memory cache for fast response and fallback
    this.inMemoryMetadata.set(id, metadata);
    this.inMemoryBuffers.set(id, input.buffer);

    // Persist to disk
    try {
      const videoPath = path.join(RECORDINGS_DIR, `${id}.webm`);
      const metaPath = path.join(RECORDINGS_DIR, `${id}.meta.json`);
      const vttPath = path.join(RECORDINGS_DIR, `${id}.vtt`);
      const srtPath = path.join(RECORDINGS_DIR, `${id}.srt`);
      const txtPath = path.join(RECORDINGS_DIR, `${id}.txt`);

      fs.writeFileSync(videoPath, input.buffer);
      fs.writeFileSync(metaPath, JSON.stringify(metadata, null, 2), 'utf-8');
      fs.writeFileSync(vttPath, generateVttTranscript(transcriptEntries, createdAt), 'utf-8');
      fs.writeFileSync(srtPath, generateSrtTranscript(transcriptEntries, createdAt), 'utf-8');
      fs.writeFileSync(txtPath, generateTxtTranscript(transcriptEntries, safeTitle), 'utf-8');
    } catch {
      // In container with read-only files, in-memory buffers handle serving
    }

    return metadata;
  }

  public listRecordings(filter?: { roomId?: string }): StoredRecordingMetadata[] {
    const all = Array.from(this.inMemoryMetadata.values());
    const filtered = filter?.roomId ? all.filter((r) => r.roomId === filter.roomId) : all;
    return filtered.sort((a, b) => b.createdAt - a.createdAt);
  }

  public getRecording(id: string): StoredRecordingMetadata | null {
    return this.inMemoryMetadata.get(id) || null;
  }

  public getRecordingBuffer(id: string): Buffer | null {
    if (this.inMemoryBuffers.has(id)) {
      return this.inMemoryBuffers.get(id)!;
    }
    const videoPath = path.join(RECORDINGS_DIR, `${id}.webm`);
    try {
      if (fs.existsSync(videoPath)) {
        const buf = fs.readFileSync(videoPath);
        this.inMemoryBuffers.set(id, buf);
        return buf;
      }
    } catch {
      return null;
    }
    return null;
  }

  public getRecordingFilePath(id: string): string | null {
    const videoPath = path.join(RECORDINGS_DIR, `${id}.webm`);
    if (fs.existsSync(videoPath)) {
      return videoPath;
    }
    return null;
  }

  public getTranscriptAttachment(
    id: string,
    format: 'vtt' | 'srt' | 'txt' | 'json' = 'vtt'
  ): { content: string; mimeType: string; filename: string } | null {
    const recording = this.getRecording(id);
    if (!recording) return null;

    const baseName = `transcript-${sanitizeSlug(recording.title)}-${recording.id}`;
    const entries = recording.transcriptEntries || [];

    switch (format) {
      case 'srt':
        return {
          content: generateSrtTranscript(entries, recording.createdAt),
          mimeType: 'application/x-subrip; charset=utf-8',
          filename: `${baseName}.srt`,
        };
      case 'txt':
        return {
          content: generateTxtTranscript(entries, recording.title),
          mimeType: 'text/plain; charset=utf-8',
          filename: `${baseName}.txt`,
        };
      case 'json':
        return {
          content: JSON.stringify(
            {
              recordingId: recording.id,
              title: recording.title,
              roomId: recording.roomId,
              createdAt: recording.createdAt,
              entries,
            },
            null,
            2
          ),
          mimeType: 'application/json; charset=utf-8',
          filename: `${baseName}.json`,
        };
      case 'vtt':
      default:
        return {
          content: generateVttTranscript(entries, recording.createdAt),
          mimeType: 'text/vtt; charset=utf-8',
          filename: `${baseName}.vtt`,
        };
    }
  }

  public deleteRecording(id: string): boolean {
    const exists = this.inMemoryMetadata.has(id);
    this.inMemoryMetadata.delete(id);
    this.inMemoryBuffers.delete(id);

    try {
      const exts = ['.webm', '.meta.json', '.vtt', '.srt', '.txt'];
      for (const ext of exts) {
        const filePath = path.join(RECORDINGS_DIR, `${id}${ext}`);
        if (fs.existsSync(filePath)) {
          fs.unlinkSync(filePath);
        }
      }
    } catch {
      // Ignore disk delete errors
    }

    return exists;
  }

  public clearAll(): void {
    const ids = Array.from(this.inMemoryMetadata.keys());
    ids.forEach((id) => this.deleteRecording(id));
  }
}

export const recordingStorageService = new RecordingStorageService();
