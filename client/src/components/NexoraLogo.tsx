import React from 'react';

interface NexoraLogoProps {
  compact?: boolean;
}

export const NexoraLogo: React.FC<NexoraLogoProps> = ({ compact = false }) => {
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0 select-none">
      <svg
        width="28"
        height="28"
        viewBox="0 0 64 64"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="64" height="64" rx="16" fill="#0F1629" />
        <rect
          x="2"
          y="2"
          width="60"
          height="60"
          rx="14"
          stroke="url(#nx-border)"
          strokeWidth="2.5"
        />
        <path
          d="M18 44V20L32 34L46 20V44"
          stroke="url(#nx-stroke)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="46" cy="20" r="3.5" fill="#06B6D4" />
        <defs>
          <linearGradient id="nx-stroke" x1="18" y1="20" x2="46" y2="44" gradientUnits="userSpaceOnUse">
            <stop stopColor="#818CF8" />
            <stop offset="1" stopColor="#06B6D4" />
          </linearGradient>
          <linearGradient id="nx-border" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
            <stop stopColor="#6366F1" stopOpacity="0.6" />
            <stop offset="1" stopColor="#06B6D4" stopOpacity="0.3" />
          </linearGradient>
        </defs>
      </svg>
      {!compact && (
        <span className="font-display text-lg font-bold tracking-tight text-slate-100">
          NEXORA
        </span>
      )}
    </span>
  );
};
