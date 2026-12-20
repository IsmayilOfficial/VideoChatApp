import { describe, expect, it } from 'vitest';
import { TranscriptEntry } from '../types/nexora';
import {
  buildTranscriptExport,
  filterTranscriptEntries,
  formatSrtTime,
  formatTranscriptJson,
  formatTranscriptMarkdown,
  formatTranscriptSrt,
  formatTranscriptTxt,
  getUniqueTranscriptSpeakers,
} from './transcriptExport';

const sampleEntries: TranscriptEntry[] = [
  {
    id: 'e-1',
    roomId: 'abc-def-ghi',
    senderId: 'NX-AAAA-1111',
    senderName: 'Alex Rivera',
    text: 'Welcome everyone to the Q4 roadmap sync.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_000_000,
  },
  {
    id: 'e-2',
    roomId: 'abc-def-ghi',
    senderId: 'NX-BBBB-2222',
    senderName: 'Samira Chen',
    text: 'Let us review the WebRTC latency milestones first.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_005_000,
  },
  {
    id: 'e-3',
    roomId: 'abc-def-ghi',
    senderId: 'NX-AAAA-1111',
    senderName: 'Alex Rivera',
    text: 'Latency dropped under 45 milliseconds after our TURN tweak.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_012_500,
  },
];

describe('transcriptExport utils', () => {
  it('collects unique speakers with You label for current user', () => {
    const speakers = getUniqueTranscriptSpeakers(sampleEntries, 'NX-AAAA-1111');
    expect(speakers).toEqual([
      { id: 'NX-AAAA-1111', label: 'You' },
      { id: 'NX-BBBB-2222', label: 'Samira Chen' },
    ]);
  });

  it('filters entries by search query and speaker id', () => {
    expect(filterTranscriptEntries(sampleEntries, 'latency', 'all')).toHaveLength(2);
    expect(filterTranscriptEntries(sampleEntries, 'latency', 'NX-AAAA-1111')).toHaveLength(1);
    expect(filterTranscriptEntries(sampleEntries, 'samira', 'all')).toHaveLength(1);
    expect(filterTranscriptEntries(sampleEntries, 'nonexistent', 'all')).toHaveLength(0);
  });

  it('formats SRT timestamps with milliseconds', () => {
    expect(formatSrtTime(0)).toBe('00:00:00,000');
    expect(formatSrtTime(5_250)).toBe('00:00:05,250');
    expect(formatSrtTime(3_723_045)).toBe('01:02:03,045');
  });

  it('exports TXT, Markdown, JSON, and SRT formats accurately', () => {
    const txt = formatTranscriptTxt(sampleEntries, 'Roadmap Sync', 'NX-AAAA-1111');
    expect(txt).toContain('Roadmap Sync — Transcript');
    expect(txt).toContain('You: Welcome everyone');
    expect(txt).toContain('Samira Chen: Let us review');

    const md = formatTranscriptMarkdown(sampleEntries, 'Roadmap Sync', 'NX-AAAA-1111');
    expect(md).toContain('# Roadmap Sync — Transcript');
    expect(md).toContain('You:** Welcome everyone');

    const json = JSON.parse(formatTranscriptJson(sampleEntries, 'Roadmap Sync', 'NX-AAAA-1111'));
    expect(json.title).toBe('Roadmap Sync');
    expect(json.entryCount).toBe(3);
    expect(json.entries[0].senderName).toBe('You');
    expect(json.entries[1].senderName).toBe('Samira Chen');

    const srt = formatTranscriptSrt(sampleEntries, 1_700_000_000_000, 'NX-AAAA-1111');
    expect(srt).toContain('1\n00:00:00,000 -->');
    expect(srt).toContain('2\n00:00:05,000 -->');
    expect(srt).toContain('3\n00:00:12,500 -->');
    expect(srt).toContain('You: Welcome everyone');
  });

  it('builds safe download filenames and MIME types', () => {
    const md = buildTranscriptExport('md', sampleEntries, 'Q4 Roadmap / Sync!');
    expect(md.filename).toMatch(/^q4-roadmap-sync-transcript-\d{4}-\d{2}-\d{2}\.md$/);
    expect(md.mimeType).toContain('text/markdown');

    const srt = buildTranscriptExport('srt', sampleEntries, 'Demo');
    expect(srt.filename.endsWith('.srt')).toBe(true);
    expect(srt.mimeType).toContain('x-subrip');
  });
});
