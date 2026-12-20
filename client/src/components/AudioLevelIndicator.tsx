import React from 'react';

interface AudioLevelIndicatorProps {
  /** Normalized level in [0, 1]. */
  level: number;
  /** Optional peak-hold level in [0, 1] (used in meter variant). */
  peakLevel?: number;
  /** Whether the microphone is currently active/unmuted. */
  active?: boolean;
  /** Visual presentation mode. */
  variant?: 'bars' | 'meter';
  /** Number of equalizer bars in `bars` variant. */
  barCount?: number;
  /** Optional compact label for `meter` variant. */
  label?: string;
  /** Optional dBFS readout displayed alongside `meter` variant. */
  db?: number;
  className?: string;
}

const BAR_WEIGHTS = [0.68, 1.0, 0.84, 0.56, 0.76];

export const AudioLevelIndicator: React.FC<AudioLevelIndicatorProps> = ({
  level,
  peakLevel = 0,
  active = true,
  variant = 'bars',
  barCount = 4,
  label = 'Audio level',
  db,
  className = '',
}) => {
  const clamped = active ? Math.max(0, Math.min(1, level)) : 0;
  const clampedPeak = active ? Math.max(clamped, Math.min(1, peakLevel)) : 0;
  const pct = Math.round(clamped * 100);
  const peakPct = Math.round(clampedPeak * 100);

  if (variant === 'meter') {
    const segCount = 16;
    const filledSegments = Math.round(clamped * segCount);
    const peakIndex = peakPct > 4 ? Math.min(segCount - 1, Math.floor(clampedPeak * segCount)) : -1;

    return (
      <div className={`w-full ${className}`}>
        {(label || typeof db === 'number') && (
          <div className="mb-1.5 flex items-center justify-between text-[11px] text-slate-400">
            <span>{label}</span>
            <span className="font-mono tabular-nums text-slate-300">
              {!active
                ? 'Muted'
                : typeof db === 'number'
                  ? `${db} dB`
                  : `${pct}%`}
            </span>
          </div>
        )}
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={pct}
          className="relative flex h-2 w-full items-center gap-[3px]"
        >
          {Array.from({ length: segCount }).map((_, idx) => {
            const lit = active && idx < filledSegments;
            const isPeak = active && idx === peakIndex && !lit;
            const colorClass = lit
              ? idx >= 13
                ? 'bg-amber-400'
                : idx >= 9
                  ? 'bg-cyan-400'
                  : 'bg-indigo-400'
              : isPeak
                ? 'bg-cyan-300/75'
                : 'bg-[#171E33]';

            return (
              <span
                key={idx}
                className={`h-full flex-1 rounded-[2px] transition-colors duration-75 motion-reduce:transition-none ${colorClass}`}
              />
            );
          })}
        </div>
      </div>
    );
  }

  const count = Math.max(3, Math.min(5, barCount));

  return (
    <span
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className={`inline-flex h-4 items-center gap-[2px] ${className}`}
    >
      {Array.from({ length: count }).map((_, idx) => {
        const weight = BAR_WEIGHTS[idx % BAR_WEIGHTS.length];
        const barHeightPct = active
          ? Math.max(22, Math.min(100, Math.round(clamped * 100 * weight + 18)))
          : 22;
        const lit = active && clamped > 0.04;

        return (
          <span
            key={idx}
            className={`w-[3px] rounded-full transition-[height,background-color] duration-75 motion-reduce:transition-none ${
              lit ? 'bg-cyan-300' : active ? 'bg-slate-400/60' : 'bg-rose-400/60'
            }`}
            style={{ height: `${barHeightPct}%` }}
          />
        );
      })}
    </span>
  );
};
