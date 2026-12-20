import React, { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

export interface ShortcutEntry {
  keys: string;
  label: string;
}

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
  shortcuts: ShortcutEntry[];
  title?: string;
}

export const KeyboardShortcutsModal: React.FC<KeyboardShortcutsModalProps> = ({
  open,
  onClose,
  shortcuts,
  title = 'Keyboard Shortcuts',
}) => {
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Keyboard className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-slate-100">{title}</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <ul className="mt-4 divide-y divide-white/5">
          {shortcuts.map((item) => (
            <li
              key={item.keys}
              className="flex items-center justify-between gap-4 py-2.5 text-sm"
            >
              <span className="text-slate-300">{item.label}</span>
              <kbd className="inline-flex min-w-[28px] items-center justify-center rounded-md border border-white/15 bg-[#12182B] px-2 py-0.5 font-mono text-xs font-medium text-cyan-200">
                {item.keys}
              </kbd>
            </li>
          ))}
        </ul>

        <p className="mt-4 text-[11px] text-slate-400">
          Shortcuts are automatically paused while typing in chat or form inputs.
        </p>

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] rounded-xl bg-indigo-600 px-5 py-2 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
