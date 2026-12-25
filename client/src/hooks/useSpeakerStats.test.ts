import { describe, expect, it } from 'vitest';
import { buildSpeakerStats } from './useSpeakerStats';
import { TranscriptEntry } from '../types/nexora';

const baseEntries: TranscriptEntry[] = [
  {
    id: 'e1',
    roomId: 'room-1',
    senderId: 'NX-SELF',
    senderName: 'Jordan',
    text: 'Welcome everyone to our design checkpoint today.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_000_000,
  },
  {
    id: 'e2',
    roomId: 'room-1',
    senderId: 'NX-PEER',
    senderName: 'Maya',
    text: 'Thanks Jordan let us review the live captions and rollout schedule.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_005_000,
  },
  {
    id: 'e3',
    roomId: 'room-1',
    senderId: 'NX-PEER',
    senderName: 'Maya',
    text: 'Everything is ready.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_009_000,
  },
];

describe('buildSpeakerStats', () => {
  it('combines measured audio talk time with transcript turn and word counts', () => {
    const { stats, totalSpeakingSec } = buildSpeakerStats({
      currentUserId: 'NX-SELF',
      participants: [
        { userId: 'NX-SELF', displayName: 'Jordan' },
        { userId: 'NX-PEER', displayName: 'Maya' },
      ],
      entries: baseEntries,
      speakingMsByUser: {
        'NX-SELF': 12_000,
        'NX-PEER': 18_000,
      },
    });

    expect(totalSpeakingSec).toBe(30);
    expect(stats).toHaveLength(2);
    expect(stats[0]).toMatchObject({
      userId: 'NX-PEER',
      name: 'Maya',
      speakingSec: 18,
      sharePct: 60,
      utteranceCount: 2,
      wordCount: 14,
      isSelf: false,
    });
    expect(stats[1]).toMatchObject({
      userId: 'NX-SELF',
      name: 'Jordan',
      speakingSec: 12,
      sharePct: 40,
      utteranceCount: 1,
      wordCount: 7,
      isSelf: true,
    });
  });

  it('falls back cleanly to word-based timing when audio sampling is zero', () => {
    const { stats, totalSpeakingSec } = buildSpeakerStats({
      currentUserId: 'NX-SELF',
      participants: [
        { userId: 'NX-SELF', displayName: 'Jordan' },
        { userId: 'NX-QUIET', displayName: 'Sam' },
      ],
      entries: baseEntries,
      speakingMsByUser: {},
    });

    expect(totalSpeakingSec).toBeGreaterThan(0);
    const maya = stats.find((s) => s.userId === 'NX-PEER');
    const sam = stats.find((s) => s.userId === 'NX-QUIET');
    expect(maya?.utteranceCount).toBe(2);
    expect(maya?.speakingSec).toBeGreaterThan(0);
    expect(sam?.speakingSec).toBe(0);
    expect(sam?.sharePct).toBe(0);
  });

  it('handles completely silent calls without NaN shares', () => {
    const { stats, totalSpeakingSec } = buildSpeakerStats({
      currentUserId: 'NX-SELF',
      participants: [{ userId: 'NX-SELF', displayName: 'Jordan' }],
      entries: [],
      speakingMsByUser: {},
    });

    expect(totalSpeakingSec).toBe(0);
    expect(stats).toHaveLength(1);
    expect(stats[0].sharePct).toBe(0);
  });
});
