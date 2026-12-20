import React from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { FloatingReaction } from '../types/nexora';

export const REACTION_CHOICES: Array<{ emoji: string; label: string }> = [
  { emoji: '👍', label: 'Thumbs up' },
  { emoji: '👏', label: 'Applaud' },
  { emoji: '❤️', label: 'Love' },
  { emoji: '😂', label: 'Laugh' },
  { emoji: '🎉', label: 'Celebrate' },
  { emoji: '🤔', label: 'Thinking' },
];

interface ReactionsOverlayProps {
  reactions: FloatingReaction[];
}

export const ReactionsOverlay: React.FC<ReactionsOverlayProps> = ({ reactions }) => {
  const prefersReducedMotion = useReducedMotion();

  return (
    <div
      aria-live="polite"
      aria-label="Participant reactions"
      className="pointer-events-none absolute inset-0 z-20 overflow-hidden"
    >
      <AnimatePresence>
        {reactions.map((reaction) => (
          <motion.div
            key={reaction.id}
            initial={
              prefersReducedMotion
                ? { opacity: 0, y: 0, scale: 0.96 }
                : { opacity: 0, y: 12, scale: 0.8 }
            }
            animate={
              prefersReducedMotion
                ? { opacity: 1, y: 0, scale: 1 }
                : { opacity: [0, 1, 1, 0], y: -210, scale: [0.85, 1.12, 1, 0.94] }
            }
            exit={{ opacity: 0 }}
            transition={{
              duration: prefersReducedMotion ? 0.35 : 3.1,
              ease: 'easeOut',
            }}
            style={{ left: `${reaction.xPercent}%` }}
            className="absolute bottom-6 -translate-x-1/2 flex flex-col items-center gap-1"
          >
            <span className="text-3xl sm:text-4xl drop-shadow-[0_4px_12px_rgba(0,0,0,0.65)]">
              {reaction.emoji}
            </span>
            <span className="max-w-[120px] truncate rounded-md bg-black/70 px-2 py-0.5 text-[11px] font-medium text-slate-100 backdrop-blur-sm">
              {reaction.senderName}
            </span>
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
};
