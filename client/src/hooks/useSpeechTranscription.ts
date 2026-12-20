import { useCallback, useEffect, useRef, useState } from 'react';

export interface SpeechLanguageOption {
  code: string;
  label: string;
}

export const SPEECH_LANGUAGE_OPTIONS: SpeechLanguageOption[] = [
  { code: 'en-US', label: 'English (US)' },
  { code: 'en-GB', label: 'English (UK)' },
  { code: 'es-ES', label: 'Spanish' },
  { code: 'fr-FR', label: 'French' },
  { code: 'de-DE', label: 'German' },
  { code: 'pt-BR', label: 'Portuguese (BR)' },
  { code: 'tr-TR', label: 'Turkish' },
  { code: 'ja-JP', label: 'Japanese' },
];

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  readonly isFinal: boolean;
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  readonly length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike {
  readonly error: string;
  readonly message?: string;
}

interface SpeechRecognitionInstance {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstance;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionCtor() !== null;
}

interface UseSpeechTranscriptionOptions {
  active: boolean;
  audioEnabled: boolean;
  defaultLanguage?: string;
  onFinalTranscript: (text: string, language: string) => void;
  onInterimTranscript?: (text: string, language: string) => void;
}

export interface UseSpeechTranscriptionResult {
  supported: boolean;
  enabled: boolean;
  listening: boolean;
  language: string;
  interimText: string;
  error: string | null;
  setEnabled: (enabled: boolean) => void;
  toggle: () => void;
  setLanguage: (lang: string) => void;
}

const INTERIM_THROTTLE_MS = 280;
const RESTART_DELAY_MS = 350;

export function useSpeechTranscription({
  active,
  audioEnabled,
  defaultLanguage = 'en-US',
  onFinalTranscript,
  onInterimTranscript,
}: UseSpeechTranscriptionOptions): UseSpeechTranscriptionResult {
  const [supported] = useState<boolean>(() => isSpeechRecognitionSupported());
  const [enabled, setEnabledState] = useState(false);
  const [listening, setListening] = useState(false);
  const [language, setLanguage] = useState(defaultLanguage);
  const [interimText, setInterimText] = useState('');
  const [error, setError] = useState<string | null>(null);

  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const shouldListenRef = useRef(false);
  const fatalErrorRef = useRef(false);
  const restartTimerRef = useRef<number | null>(null);
  const lastInterimEmitRef = useRef(0);
  const onFinalRef = useRef(onFinalTranscript);
  const onInterimRef = useRef(onInterimTranscript);

  onFinalRef.current = onFinalTranscript;
  onInterimRef.current = onInterimTranscript;

  const clearRestartTimer = useCallback(() => {
    if (restartTimerRef.current !== null) {
      window.clearTimeout(restartTimerRef.current);
      restartTimerRef.current = null;
    }
  }, []);

  const stopRecognition = useCallback(() => {
    clearRestartTimer();
    const instance = recognitionRef.current;
    recognitionRef.current = null;
    if (instance) {
      instance.onstart = null;
      instance.onend = null;
      instance.onresult = null;
      instance.onerror = null;
      try {
        instance.stop();
      } catch {
        // Ignore invalid state errors when stopping an already stopped instance.
      }
    }
    setListening(false);
    setInterimText('');
  }, [clearRestartTimer]);

  const setEnabled = useCallback((next: boolean) => {
    fatalErrorRef.current = false;
    setError(null);
    setEnabledState(next);
  }, []);

  const toggle = useCallback(() => {
    setEnabledState((prev) => {
      fatalErrorRef.current = false;
      setError(null);
      return !prev;
    });
  }, []);

  useEffect(() => {
    const shouldRun = supported && active && enabled && audioEnabled && !fatalErrorRef.current;
    shouldListenRef.current = shouldRun;

    if (!shouldRun) {
      stopRecognition();
      return;
    }

    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;

    const startInstance = () => {
      if (!shouldListenRef.current || fatalErrorRef.current) return;
      clearRestartTimer();

      const instance = new Ctor();
      instance.continuous = true;
      instance.interimResults = true;
      instance.lang = language;
      instance.maxAlternatives = 1;

      instance.onstart = () => {
        setListening(true);
        setError(null);
      };

      instance.onresult = (event) => {
        let latestInterim = '';
        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript?.trim();
          if (!text) continue;

          if (result.isFinal) {
            setInterimText('');
            onFinalRef.current(text.slice(0, 1000), language);
            if (onInterimRef.current) {
              onInterimRef.current('', language);
            }
          } else {
            latestInterim = latestInterim ? `${latestInterim} ${text}` : text;
          }
        }

        if (latestInterim) {
          const clipped = latestInterim.slice(0, 1000);
          setInterimText(clipped);
          const now = Date.now();
          if (onInterimRef.current && now - lastInterimEmitRef.current >= INTERIM_THROTTLE_MS) {
            lastInterimEmitRef.current = now;
            onInterimRef.current(clipped, language);
          }
        }
      };

      instance.onerror = (event) => {
        const code = event.error;
        if (code === 'no-speech' || code === 'aborted') {
          return;
        }
        if (code === 'not-allowed' || code === 'service-not-allowed') {
          fatalErrorRef.current = true;
          shouldListenRef.current = false;
          setError('Microphone permission denied for live transcription.');
          setEnabledState(false);
          stopRecognition();
          return;
        }
        if (code === 'audio-capture') {
          fatalErrorRef.current = true;
          shouldListenRef.current = false;
          setError('No microphone detected for live transcription.');
          setEnabledState(false);
          stopRecognition();
          return;
        }
        if (code === 'network') {
          setError('Speech service unavailable right now. Retrying…');
          return;
        }
        setError(`Transcription paused (${code}).`);
      };

      instance.onend = () => {
        setListening(false);
        setInterimText('');
        if (recognitionRef.current === instance) {
          recognitionRef.current = null;
        }
        if (shouldListenRef.current && !fatalErrorRef.current) {
          restartTimerRef.current = window.setTimeout(() => {
            startInstance();
          }, RESTART_DELAY_MS);
        }
      };

      recognitionRef.current = instance;
      try {
        instance.start();
      } catch {
        // Retry once if browser throws InvalidStateError during rapid toggle.
        restartTimerRef.current = window.setTimeout(() => {
          if (shouldListenRef.current && !fatalErrorRef.current) {
            startInstance();
          }
        }, RESTART_DELAY_MS);
      }
    };

    startInstance();

    return () => {
      shouldListenRef.current = false;
      stopRecognition();
    };
  }, [supported, active, enabled, audioEnabled, language, clearRestartTimer, stopRecognition]);

  return {
    supported,
    enabled,
    listening,
    language,
    interimText,
    error,
    setEnabled,
    toggle,
    setLanguage,
  };
}
