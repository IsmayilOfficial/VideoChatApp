import React, { useState } from 'react';
import { Lock, ShieldCheck, Video, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useNexora } from '../context/NexoraContext';
import { createMeetingRoom } from '../services/api';

interface CreateRoomModalProps {
  open: boolean;
  onClose: () => void;
}

export const CreateRoomModal: React.FC<CreateRoomModalProps> = ({ open, onClose }) => {
  const { sessionToken, pushToast } = useNexora();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [waitingRoomEnabled, setWaitingRoomEnabled] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [submitting, setSubmitting] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) {
      pushToast({
        type: 'error',
        title: 'Not Ready',
        message: 'Session is still initializing. Please try again in a moment.',
      });
      return;
    }

    setSubmitting(true);
    try {
      const room = await createMeetingRoom(sessionToken, {
        title: title.trim() || undefined,
        waitingRoomEnabled,
        passcode: passcode.trim() || undefined,
      });
      onClose();
      setTitle('');
      setPasscode('');
      setWaitingRoomEnabled(false);
      navigate(`/room/${room.id}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Room Creation Failed',
        message: err instanceof Error ? err.message : 'Unable to create meeting room.',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Create meeting room"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Video className="h-5 w-5 text-indigo-400" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Create Meeting Room
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="room-title" className="mb-1.5 block text-xs font-medium text-slate-300">
              Meeting Title (optional)
            </label>
            <input
              id="room-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Architecture Review"
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="room-passcode"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>Room Passcode (optional)</span>
            </label>
            <input
              id="room-passcode"
              type="password"
              maxLength={32}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Leave empty for open invite link"
              className="w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#12182B]/70 p-3.5">
            <input
              type="checkbox"
              checked={waitingRoomEnabled}
              onChange={(e) => setWaitingRoomEnabled(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-600 focus:ring-indigo-500"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                <span>Enable Waiting Room</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Approve guests individually before they enter the live call.
              </p>
            </div>
          </label>

          <div className="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-white/10 px-4 py-2.5 text-sm font-medium text-slate-300 hover:bg-white/5 transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              {submitting ? 'Creating...' : 'Create & Open Room'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
