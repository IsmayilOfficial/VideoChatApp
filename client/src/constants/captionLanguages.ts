export interface CaptionTranslationOption {
  code: string;
  label: string;
  shortLabel: string;
}

export const CAPTION_TRANSLATION_OPTIONS: CaptionTranslationOption[] = [
  { code: 'off', label: 'Original Language', shortLabel: 'OFF' },
  { code: 'en', label: 'English', shortLabel: 'EN' },
  { code: 'es', label: 'Spanish', shortLabel: 'ES' },
  { code: 'fr', label: 'French', shortLabel: 'FR' },
  { code: 'de', label: 'German', shortLabel: 'DE' },
  { code: 'pt', label: 'Portuguese', shortLabel: 'PT' },
  { code: 'tr', label: 'Turkish', shortLabel: 'TR' },
  { code: 'ja', label: 'Japanese', shortLabel: 'JA' },
  { code: 'ko', label: 'Korean', shortLabel: 'KO' },
  { code: 'zh', label: 'Chinese', shortLabel: 'ZH' },
  { code: 'ar', label: 'Arabic', shortLabel: 'AR' },
  { code: 'hi', label: 'Hindi', shortLabel: 'HI' },
];

export function normalizeCaptionTranslationLang(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') return 'off';
  const clean = raw.trim().toLowerCase();
  return CAPTION_TRANSLATION_OPTIONS.some((opt) => opt.code === clean) ? clean : 'off';
}

export function getCaptionTranslationOption(code?: string | null): CaptionTranslationOption {
  const normalized = normalizeCaptionTranslationLang(code);
  return (
    CAPTION_TRANSLATION_OPTIONS.find((opt) => opt.code === normalized) ||
    CAPTION_TRANSLATION_OPTIONS[0]
  );
}

export function isSameBaseLanguage(spokenLang?: string | null, targetLang?: string | null): boolean {
  if (!targetLang || targetLang === 'off') return true;
  if (!spokenLang) return false;
  const spokenBase = spokenLang.trim().toLowerCase().split(/[-_]/)[0];
  const targetBase = targetLang.trim().toLowerCase().split(/[-_]/)[0];
  return Boolean(spokenBase && targetBase && spokenBase === targetBase);
}
