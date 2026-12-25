import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useCaptionTranslation } from './useCaptionTranslation';
import * as api from '../services/api';
import { TranscriptEntry } from '../types/nexora';

vi.mock('../services/api', async () => {
  const actual = await vi.importActual<typeof import('../services/api')>('../services/api');
  return {
    ...actual,
    translateCaptionApi: vi.fn(),
  };
});

const mockedTranslate = vi.mocked(api.translateCaptionApi);

const sampleEntries: TranscriptEntry[] = [
  {
    id: 'cap-1',
    roomId: 'room-1',
    senderId: 'NX-PEER-1',
    senderName: 'Elena',
    text: 'Hello everyone, let us begin.',
    isFinal: true,
    language: 'en-US',
    timestamp: 1_700_000_000_000,
  },
  {
    id: 'cap-2',
    roomId: 'room-1',
    senderId: 'NX-PEER-2',
    senderName: 'Carlos',
    text: 'Hola equipo.',
    isFinal: true,
    language: 'es-ES',
    timestamp: 1_700_000_002_000,
  },
];

describe('useCaptionTranslation', () => {
  beforeEach(() => {
    mockedTranslate.mockReset();
  });

  it('does not call API when targetLanguage is off', () => {
    const { result } = renderHook(() =>
      useCaptionTranslation({
        sessionToken: 'tok-123',
        targetLanguage: 'off',
        entries: sampleEntries,
      })
    );

    expect(result.current.targetLanguage).toBe('off');
    expect(result.current.translationsByEntryId).toEqual({});
    expect(mockedTranslate).not.toHaveBeenCalled();
  });

  it('translates only entries in different base languages and caches results', async () => {
    mockedTranslate.mockResolvedValue({
      translatedText: 'Hola a todos, comencemos.',
      targetLanguage: 'es',
      cached: false,
    });

    const { result, rerender } = renderHook(
      ({ targetLanguage, entries }) =>
        useCaptionTranslation({
          sessionToken: 'tok-123',
          targetLanguage,
          entries,
        }),
      {
        initialProps: { targetLanguage: 'es', entries: sampleEntries },
      }
    );

    await waitFor(() => {
      expect(result.current.translationsByEntryId['cap-1']).toBe('Hola a todos, comencemos.');
    });

    // Should translate cap-1 (en-US -> es) and skip cap-2 (already es-ES)
    expect(mockedTranslate).toHaveBeenCalledTimes(1);
    expect(mockedTranslate).toHaveBeenCalledWith('tok-123', {
      text: 'Hello everyone, let us begin.',
      targetLanguage: 'es',
      sourceLanguage: 'en-US',
    });
    expect(result.current.translationsByEntryId['cap-2']).toBeUndefined();

    // Re-render with same entries should hit cache rather than refetching
    rerender({ targetLanguage: 'es', entries: [...sampleEntries] });
    expect(mockedTranslate).toHaveBeenCalledTimes(1);
  });

  it('normalizes target language and calls onChangeTargetLanguage', () => {
    const onChange = vi.fn();
    const { result } = renderHook(() =>
      useCaptionTranslation({
        sessionToken: 'tok-123',
        targetLanguage: 'off',
        entries: [],
        onChangeTargetLanguage: onChange,
      })
    );

    act(() => {
      result.current.setTargetLanguage('FR');
    });
    expect(onChange).toHaveBeenCalledWith('fr');

    act(() => {
      result.current.setTargetLanguage('unsupported-lang');
    });
    expect(onChange).toHaveBeenCalledWith('off');
  });
});
