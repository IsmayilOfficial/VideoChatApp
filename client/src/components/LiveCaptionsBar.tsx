import React from 'react';
import { Languages, Subtitles } from 'lucide-react';

export interface ActiveCaptionLine {
  id?: string;
  speakerName: string;
  text: string;
  language?: string;
  translatedText?: string | null;
  translationBadge?: string | null;
  isInterim?: boolean;
  isSelf?: boolean;
}

interface LiveCaptionsBarProps {
  visible: boolean;
  caption: ActiveCaptionLine | null;
  listening?: boolean;
}

export const LiveCaptionsBar: React.FC<LiveCaptionsBarProps> = ({
  visible,
  caption,
  listening = false,
}) => {
  if (!visible || !caption || !caption.text.trim()) {
    return null;
  }

  const hasTranslation = Boolean(caption.translatedText && caption.translatedText.trim());

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label="Live captions"
      className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center px-4 sm:bottom-4"
    >
      <div className="flex max-w-2xl items-start gap-2.5 rounded-2xl border border-white/15 bg-[#070913]/90 px-4 py-2.5 shadow-2xl backdrop-blur-md">
        {hasTranslation ? (
          <Languages
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              listening ? 'text-cyan-400' : 'text-indigo-300'
            }`}
            aria-hidden="true"
          />
        ) : (
          <Subtitles
            className={`mt-0.5 h-4 w-4 shrink-0 ${
              listening ? 'text-cyan-400' : 'text-indigo-300'
            }`}
            aria-hidden="true"
          />
        )}
        <div className="min-w-0">
          <p className="text-xs leading-relaxed text-slate-100 sm:text-sm">
            <span
              className={`mr-1.5 font-semibold ${
                caption.isSelf ? 'text-cyan-300' : 'text-indigo-300'
              }`}
            >
              {caption.speakerName}:
            </span>
            {hasTranslation && caption.translationBadge && (
              <span className="mr-1.5 inline-block rounded border border-cyan-400/35 bg-cyan-500/15 px-1 py-0.2 font-mono text-[10px] font-semibold text-cyan-200 align-middle">
                {caption.translationBadge}
              </span>
            )}
            <span className={caption.isInterim ? 'italic text-slate-200/90' : 'text-slate-100'}>
              {hasTranslation ? caption.translatedText : caption.text}
            </span>
          </p>
          {hasTranslation && (
            <p className="mt-0.5 truncate text-[11px] text-slate-400">
              {caption.text}
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
