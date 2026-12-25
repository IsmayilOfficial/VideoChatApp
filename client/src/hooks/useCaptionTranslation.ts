import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  isSameBaseLanguage,
  normalizeCaptionTranslationLang,
} from '../constants/captionLanguages';
import { translateCaptionApi } from '../services/api';
import { TranscriptEntry } from '../types/nexora';

interface UseCaptionTranslationOptions {
  sessionToken: string | null;
  targetLanguage: string;
  entries: TranscriptEntry[];
  onChangeTargetLanguage?: (lang: string) => void;
}

export interface UseCaptionTranslationResult {
  targetLanguage: string;
  setTargetLanguage: (lang: string) => void;
  translationsByEntryId: Record<string, string>;
  translating: boolean;
  error: string | null;
  getTranslatedForText: (id: string, text: string, sourceLang?: string) => string | null;
}

export function useCaptionTranslation({
  sessionToken,
  targetLanguage,
  entries,
  onChangeTargetLanguage,
}: UseCaptionTranslationOptions): UseCaptionTranslationResult {
  const normalizedTarget = normalizeCaptionTranslationLang(targetLanguage);
  const [cache, setCache] = useState<Record<string, string>>({});
  const [translatingCount, setTranslatingCount] = useState(0);
  const [error, setError] = useState<string | null>(null);

  const inFlightRef = useRef<Set<string>>(new Set());
  const cacheRef = useRef<Record<string, string>>(cache);
  cacheRef.current = cache;

  const setTargetLanguage = useCallback(
    (lang: string) => {
      const next = normalizeCaptionTranslationLang(lang);
      setError(null);
      onChangeTargetLanguage?.(next);
    },
    [onChangeTargetLanguage]
  );

  useEffect(() => {
    if (normalizedTarget === 'off' || !sessionToken) {
      return;
    }

    const candidates = entries
      .filter((entry) => entry.isFinal && entry.text.trim().length > 0)
      .slice(-25);

    for (const entry of candidates) {
      if (isSameBaseLanguage(entry.language, normalizedTarget)) continue;
      const cacheKey = `${normalizedTarget}::${entry.id}`;
      if (cacheRef.current[cacheKey] !== undefined || inFlightRef.current.has(cacheKey)) {
        continue;
      }

      inFlightRef.current.add(cacheKey);
      setTranslatingCount((c) => c + 1);

      void translateCaptionApi(sessionToken, {
        text: entry.text,
        targetLanguage: normalizedTarget,
        sourceLanguage: entry.language,
      })
        .then((res) => {
          setError(null);
          setCache((prev) => ({
            ...prev,
            [cacheKey]: res.translatedText,
          }));
        })
        .catch((err) => {
          setError(
            err instanceof Error
              ? err.message
              : 'Live caption translation unavailable right now.'
          );
        })
        .finally(() => {
          inFlightRef.current.delete(cacheKey);
          setTranslatingCount((c) => Math.max(0, c - 1));
        });
    }
  }, [entries, normalizedTarget, sessionToken]);

  const translationsByEntryId = useMemo(() => {
    if (normalizedTarget === 'off') return {};
    const prefix = `${normalizedTarget}::`;
    const map: Record<string, string> = {};
    for (const [key, value] of Object.entries(cache)) {
      if (key.startsWith(prefix)) {
        map[key.slice(prefix.length)] = value;
      }
    }
    return map;
  }, [cache, normalizedTarget]);

  const getTranslatedForText = useCallback(
    (id: string, _text: string, sourceLang?: string): string | null => {
      if (normalizedTarget === 'off') return null;
      if (isSameBaseLanguage(sourceLang, normalizedTarget)) return null;
      return cacheRef.current[`${normalizedTarget}::${id}`] || null;
    },
    [normalizedTarget]
  );

  return {
    targetLanguage: normalizedTarget,
    setTargetLanguage,
    translationsByEntryId,
    translating: translatingCount > 0,
    error,
    getTranslatedForText,
  };
}
