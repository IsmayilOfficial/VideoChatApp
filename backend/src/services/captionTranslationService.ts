import { GoogleGenAI } from '@google/genai';

export interface CaptionTranslationInput {
  text: string;
  targetLanguage: string;
  sourceLanguage?: string;
}

export interface CaptionTranslationResult {
  translatedText: string;
  targetLanguage: string;
  cached: boolean;
}

export class CaptionTranslationError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'CaptionTranslationError';
    this.statusCode = statusCode;
  }
}

const TRANSLATION_MODEL = 'gemini-helium';
const MAX_CACHE_ENTRIES = 400;
const translationCache = new Map<string, string>();

const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  es: 'Spanish',
  fr: 'French',
  de: 'German',
  pt: 'Portuguese',
  tr: 'Turkish',
  ja: 'Japanese',
  ko: 'Korean',
  zh: 'Simplified Chinese',
  ar: 'Arabic',
  hi: 'Hindi',
};

let cachedAi: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new CaptionTranslationError(
      'Live caption translation is unavailable because GEMINI_API_KEY is not configured.',
      503
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

function setCachedTranslation(key: string, value: string): void {
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }
  translationCache.set(key, value);
}

export async function translateCaptionLine(
  input: CaptionTranslationInput
): Promise<CaptionTranslationResult> {
  const cleanText = input.text.trim();
  const targetCode = input.targetLanguage.trim().toLowerCase();
  const targetName = LANGUAGE_NAMES[targetCode] || targetCode;

  if (!cleanText) {
    return {
      translatedText: '',
      targetLanguage: targetCode,
      cached: true,
    };
  }

  const cacheKey = `${targetCode}::${cleanText}`;
  const cachedHit = translationCache.get(cacheKey);
  if (cachedHit !== undefined) {
    return {
      translatedText: cachedHit,
      targetLanguage: targetCode,
      cached: true,
    };
  }

  const ai = getGeminiClient();

  try {
    const sourceHint = input.sourceLanguage ? ` from ${input.sourceLanguage}` : '';
    const interaction = await ai.interactions.create({
      model: TRANSLATION_MODEL,
      input: `Translate the following spoken meeting caption${sourceHint} into natural ${targetName}. Return only the translated caption text with no quotes, labels, or commentary.\n\n${cleanText}`,
      system_instruction:
        'You are a real-time conference caption translator. Preserve speaker intent, technical terms, and punctuation concisely. Output only the translated text.',
      store: false,
    });

    const translatedText = interaction.output_text?.trim() || cleanText;
    setCachedTranslation(cacheKey, translatedText);

    return {
      translatedText,
      targetLanguage: targetCode,
      cached: false,
    };
  } catch (err) {
    if (err instanceof CaptionTranslationError) throw err;
    const rawMessage = err instanceof Error ? err.message : 'Unable to translate caption.';
    const status =
      (err as { status?: number; statusCode?: number })?.status ??
      (err as { status?: number; statusCode?: number })?.statusCode;

    if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
      throw new CaptionTranslationError(
        'Gemini API credentials were rejected. Check GEMINI_API_KEY in Settings > Secrets.',
        403
      );
    }
    if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
      throw new CaptionTranslationError(
        'Translation service is temporarily busy. Please retry shortly.',
        429
      );
    }
    throw new CaptionTranslationError(
      rawMessage,
      status && status >= 400 && status < 600 ? status : 502
    );
  }
}
