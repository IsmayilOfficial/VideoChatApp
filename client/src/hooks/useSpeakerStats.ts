import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { SpeakerStatEntry, TranscriptEntry } from '../types/nexora';

export interface SpeakerParticipantInput {
  userId: string;
  displayName: string;
}

interface UseSpeakerStatsOptions {
  active: boolean;
  currentUserId: string;
  participants: SpeakerParticipantInput[];
  entries: TranscriptEntry[];
}

export interface UseSpeakerStatsResult {
  stats: SpeakerStatEntry[];
  totalSpeakingSec: number;
  reportSpeaking: (userId: string, isSpeaking: boolean) => void;
  resetStats: () => void;
}

const SAMPLE_INTERVAL_MS = 500;
const AVG_WORDS_PER_SEC = 2.4;

export function buildSpeakerStats(options: {
  currentUserId: string;
  participants: SpeakerParticipantInput[];
  entries: TranscriptEntry[];
  speakingMsByUser: Record<string, number>;
}): { stats: SpeakerStatEntry[]; totalSpeakingSec: number } {
  const { currentUserId, participants, entries, speakingMsByUser } = options;

  const byUser = new Map<
    string,
    {
      userId: string;
      name: string;
      utteranceCount: number;
      wordCount: number;
      measuredSec: number;
    }
  >();

  for (const p of participants) {
    byUser.set(p.userId, {
      userId: p.userId,
      name: p.displayName,
      utteranceCount: 0,
      wordCount: 0,
      measuredSec: Math.round((speakingMsByUser[p.userId] || 0) / 1000),
    });
  }

  for (const [uid, ms] of Object.entries(speakingMsByUser)) {
    if (!byUser.has(uid) && ms > 0) {
      byUser.set(uid, {
        userId: uid,
        name: uid === currentUserId ? 'You' : uid,
        utteranceCount: 0,
        wordCount: 0,
        measuredSec: Math.round(ms / 1000),
      });
    }
  }

  for (const entry of entries) {
    if (!entry.isFinal) continue;
    const words = entry.text.trim() ? entry.text.trim().split(/\s+/).length : 0;
    const existing = byUser.get(entry.senderId);
    if (existing) {
      existing.utteranceCount += 1;
      existing.wordCount += words;
      if (!existing.name && entry.senderName) {
        existing.name = entry.senderName;
      }
    } else {
      byUser.set(entry.senderId, {
        userId: entry.senderId,
        name: entry.senderName || entry.senderId,
        utteranceCount: 1,
        wordCount: words,
        measuredSec: Math.round((speakingMsByUser[entry.senderId] || 0) / 1000),
      });
    }
  }

  const rows = Array.from(byUser.values()).map((item) => {
    const estimatedFromWords =
      item.wordCount > 0 ? Math.max(1, Math.round(item.wordCount / AVG_WORDS_PER_SEC)) : 0;
    const speakingSec = Math.max(item.measuredSec, estimatedFromWords);
    return {
      userId: item.userId,
      name: item.name,
      speakingSec,
      utteranceCount: item.utteranceCount,
      wordCount: item.wordCount,
      isSelf: item.userId === currentUserId,
    };
  });

  const totalSpeakingSec = rows.reduce((sum, r) => sum + r.speakingSec, 0);
  const totalWords = rows.reduce((sum, r) => sum + r.wordCount, 0);

  const stats: SpeakerStatEntry[] = rows
    .filter((r) => r.speakingSec > 0 || r.utteranceCount > 0 || participants.some((p) => p.userId === r.userId))
    .map((r) => {
      let sharePct = 0;
      if (totalSpeakingSec > 0) {
        sharePct = Math.round((r.speakingSec / totalSpeakingSec) * 100);
      } else if (totalWords > 0) {
        sharePct = Math.round((r.wordCount / totalWords) * 100);
      }
      return {
        ...r,
        sharePct,
      };
    })
    .sort((a, b) => {
      if (b.speakingSec !== a.speakingSec) return b.speakingSec - a.speakingSec;
      if (b.wordCount !== a.wordCount) return b.wordCount - a.wordCount;
      return a.name.localeCompare(b.name);
    });

  return { stats, totalSpeakingSec };
}

export function useSpeakerStats({
  active,
  currentUserId,
  participants,
  entries,
}: UseSpeakerStatsOptions): UseSpeakerStatsResult {
  const speakingStateRef = useRef<Record<string, boolean>>({});
  const [speakingMsByUser, setSpeakingMsByUser] = useState<Record<string, number>>({});

  const reportSpeaking = useCallback((userId: string, isSpeaking: boolean) => {
    if (!userId) return;
    speakingStateRef.current[userId] = isSpeaking;
  }, []);

  const resetStats = useCallback(() => {
    speakingStateRef.current = {};
    setSpeakingMsByUser({});
  }, []);

  useEffect(() => {
    if (!active) {
      speakingStateRef.current = {};
      return;
    }

    const timer = window.setInterval(() => {
      const activeSpeakers = Object.entries(speakingStateRef.current)
        .filter(([, speaking]) => speaking)
        .map(([uid]) => uid);

      if (activeSpeakers.length === 0) return;

      setSpeakingMsByUser((prev) => {
        const next = { ...prev };
        for (const uid of activeSpeakers) {
          next[uid] = (next[uid] || 0) + SAMPLE_INTERVAL_MS;
        }
        return next;
      });
    }, SAMPLE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [active]);

  const { stats, totalSpeakingSec } = useMemo(
    () =>
      buildSpeakerStats({
        currentUserId,
        participants,
        entries,
        speakingMsByUser,
      }),
    [currentUserId, entries, participants, speakingMsByUser]
  );

  return {
    stats,
    totalSpeakingSec,
    reportSpeaking,
    resetStats,
  };
}
