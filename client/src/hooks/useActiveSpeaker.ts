import { useCallback, useEffect, useRef, useState } from 'react';

interface SpeakerActivitySample {
  level: number;
  isSpeaking: boolean;
  lastSpokeAt: number;
}

const SPEAKER_HOLD_MS = 1400;
const SPEAKER_SWITCH_MARGIN = 0.08;

export function useActiveSpeaker(activeUserIds: string[]) {
  const [activeSpeakerId, setActiveSpeakerId] = useState<string | null>(null);
  const samplesRef = useRef<Map<string, SpeakerActivitySample>>(new Map());
  const activeSpeakerRef = useRef<string | null>(null);
  const activeIdsKey = activeUserIds.join('|');

  activeSpeakerRef.current = activeSpeakerId;

  const evaluateActiveSpeaker = useCallback((allowedIds?: Set<string>) => {
    const now = Date.now();
    const samples = samplesRef.current;

    let bestSpeakingId: string | null = null;
    let bestSpeakingLevel = 0;

    for (const [uid, sample] of samples.entries()) {
      if (allowedIds && !allowedIds.has(uid)) {
        samples.delete(uid);
        continue;
      }
      if (sample.isSpeaking && sample.level > bestSpeakingLevel) {
        bestSpeakingLevel = sample.level;
        bestSpeakingId = uid;
      }
    }

    const currentId = activeSpeakerRef.current;
    const currentSample = currentId ? samples.get(currentId) : undefined;
    const currentStillHolding =
      Boolean(currentId) &&
      (!allowedIds || allowedIds.has(currentId!)) &&
      Boolean(currentSample) &&
      (currentSample!.isSpeaking || now - currentSample!.lastSpokeAt < SPEAKER_HOLD_MS);

    if (bestSpeakingId) {
      if (
        !currentStillHolding ||
        bestSpeakingId === currentId ||
        bestSpeakingLevel > (currentSample?.level ?? 0) + SPEAKER_SWITCH_MARGIN
      ) {
        if (currentId !== bestSpeakingId) {
          setActiveSpeakerId(bestSpeakingId);
        }
        return;
      }
    }

    if (!currentStillHolding && currentId !== null) {
      setActiveSpeakerId(null);
    }
  }, []);

  useEffect(() => {
    const allowed = new Set(activeUserIds);
    evaluateActiveSpeaker(allowed);
  }, [activeIdsKey, activeUserIds, evaluateActiveSpeaker]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      evaluateActiveSpeaker();
    }, 350);
    return () => window.clearInterval(timer);
  }, [evaluateActiveSpeaker]);

  const reportAudioActivity = useCallback(
    (userId: string, level: number, isSpeaking: boolean) => {
      const prev = samplesRef.current.get(userId);
      const now = Date.now();
      samplesRef.current.set(userId, {
        level,
        isSpeaking,
        lastSpokeAt: isSpeaking ? now : prev?.lastSpokeAt ?? 0,
      });
      evaluateActiveSpeaker();
    },
    [evaluateActiveSpeaker]
  );

  return {
    activeSpeakerId,
    reportAudioActivity,
  };
}
