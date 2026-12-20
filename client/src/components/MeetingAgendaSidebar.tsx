import React, { useEffect, useState } from 'react';
import { Clock, ListOrdered, X } from 'lucide-react';

interface MeetingAgendaSidebarProps {
  open: boolean;
  meetingTitle: string;
  onClose: () => void;
}

export const MeetingAgendaSidebar: React.FC<MeetingAgendaSidebarProps> = ({
  open,
  meetingTitle,
  onClose,
}) => {
  const [timeLeftSec, setTimeLeftSec] = useState(45 * 60);

  useEffect(() => {
    if (!open) return;
    const timer = setInterval(() => {
      setTimeLeftSec((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => clearInterval(timer);
  }, [open]);

  if (!open) return null;

  const minutes = Math.floor(timeLeftSec / 60);
  const seconds = timeLeftSec % 60;
  const timeFormatted = `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;

  const agendaItems = [
    { id: '1', title: 'Introductions & Objectives', duration: '5 min', completed: true },
    { id: '2', title: 'Core Topic Review & Demo', duration: '20 min', completed: false },
    { id: '3', title: 'Q&A and Open Discussion', duration: '15 min', completed: false },
    { id: '4', title: 'Action Items & Next Steps', duration: '5 min', completed: false },
  ];

  return (
    <aside
      aria-label="Meeting agenda and countdown"
      className="fixed inset-y-14 right-0 z-30 flex w-full max-w-xs flex-col border-l border-white/10 bg-[#0B0F1A]/95 shadow-2xl backdrop-blur-md sm:w-80"
    >
      <div className="flex items-center justify-between border-b border-white/10 p-4">
        <div className="flex items-center gap-2">
          <ListOrdered className="h-4 w-4 text-indigo-400" />
          <h3 className="font-display text-sm font-semibold text-slate-100">Meeting Agenda</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close agenda sidebar"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="border-b border-white/10 bg-[#12182B]/60 p-4 text-center">
        <div className="flex items-center justify-center gap-1.5 text-xs text-indigo-300">
          <Clock className="h-3.5 w-3.5" />
          <span>Remaining Time</span>
        </div>
        <p className="mt-1 font-mono text-3xl font-semibold text-slate-100 tabular-nums">
          {timeFormatted}
        </p>
        <p className="mt-1 truncate text-xs text-slate-400">{meetingTitle}</p>
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto p-4">
        {agendaItems.map((item, idx) => (
          <div
            key={item.id}
            className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition-colors ${
              item.completed
                ? 'border-emerald-500/25 bg-emerald-500/5 text-slate-300'
                : idx === 1
                  ? 'border-cyan-400/40 bg-cyan-500/10 text-slate-100'
                  : 'border-white/10 bg-[#12182B] text-slate-300'
            }`}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-white/20 bg-black/40 font-mono text-[10px]">
                {idx + 1}
              </span>
              <div className="min-w-0">
                <p className="text-xs font-medium leading-snug">{item.title}</p>
                <p className="font-mono text-[10px] text-slate-400">{item.duration}</p>
              </div>
            </div>
            {idx === 1 && (
              <span className="shrink-0 rounded-md border border-cyan-400/40 bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-medium text-cyan-200">
                Active
              </span>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
};
