import React, { useEffect } from 'react';
import { Sparkles, X } from 'lucide-react';
import { ParticipantStatusBadge, UserAvatarConfig } from '../types/nexora';
import { AvatarEditorContent } from './AvatarEditorContent';

interface AvatarCustomizerPanelProps {
  open: boolean;
  displayName: string;
  avatar: UserAvatarConfig;
  statusBadge: ParticipantStatusBadge;
  onChangeAvatar: (next: UserAvatarConfig) => void;
  onChangeStatusBadge: (next: ParticipantStatusBadge) => void;
  onClose: () => void;
}

export const AvatarCustomizerPanel: React.FC<AvatarCustomizerPanelProps> = ({
  open,
  displayName,
  avatar,
  statusBadge,
  onChangeAvatar,
  onChangeStatusBadge,
  onClose,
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
      aria-label="Avatar and status customizer"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-cyan-300" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Avatar &amp; Live Status Badge
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Customize how you appear to everyone in the room when your camera is off.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close avatar customizer"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5">
          <AvatarEditorContent
            displayName={displayName}
            avatar={avatar}
            statusBadge={statusBadge}
            onChangeAvatar={onChangeAvatar}
            onChangeStatusBadge={onChangeStatusBadge}
            compact
          />
        </div>

        <div className="mt-6 flex justify-end border-t border-white/10 pt-4">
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
