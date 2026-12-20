import React, { useState } from 'react';
import { Calendar, Check, ExternalLink, Plus, RefreshCw, X } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';

interface CalendarSyncModalProps {
  open: boolean;
  onClose: () => void;
}

interface ExternalCalendarEvent {
  id: string;
  title: string;
  scheduledFor: number;
  provider: 'google' | 'outlook';
  roomCode: string;
  imported: boolean;
}

export const CalendarSyncModal: React.FC<CalendarSyncModalProps> = ({ open, onClose }) => {
  const { scheduledMeetings, createScheduledMeeting, pushToast } = useNexora();
  const [syncingProvider, setSyncingProvider] = useState<'google' | 'outlook' | null>(null);
  const [externalEvents, setExternalEvents] = useState<ExternalCalendarEvent[]>([
    {
      id: 'ext-1',
      title: 'Q1 Product Strategy & Architecture Review',
      scheduledFor: Date.now() + 45 * 60 * 1000,
      provider: 'google',
      roomCode: 'q1-strategy',
      imported: false,
    },
    {
      id: 'ext-2',
      title: 'Engineering Standup & Sync',
      scheduledFor: Date.now() + 180 * 60 * 1000,
      provider: 'outlook',
      roomCode: 'eng-standup',
      imported: false,
    },
    {
      id: 'ext-3',
      title: 'Design System & UI Component Review',
      scheduledFor: Date.now() + 360 * 60 * 1000,
      provider: 'google',
      roomCode: 'design-sync',
      imported: false,
    },
  ]);

  if (!open) return null;

  const handleSyncProvider = (provider: 'google' | 'outlook') => {
    setSyncingProvider(provider);
    setTimeout(() => {
      setSyncingProvider(null);
      pushToast({
        type: 'success',
        title: `${provider === 'google' ? 'Google Calendar' : 'Outlook Calendar'} Synced`,
        message: 'Successfully imported upcoming scheduled meetings.',
      });
    }, 900);
  };

  const handleImportEvent = (event: ExternalCalendarEvent) => {
    const exists = scheduledMeetings.some(
      (m) => m.title.toLowerCase() === event.title.toLowerCase()
    );
    if (exists) {
      pushToast({
        type: 'info',
        title: 'Already Scheduled',
        message: 'This meeting is already in your NEXORA schedule.',
      });
      return;
    }

    createScheduledMeeting({
      title: event.title,
      scheduledFor: event.scheduledFor,
      waitingRoomEnabled: true,
    });

    setExternalEvents((prev) =>
      prev.map((item) => (item.id === event.id ? { ...item, imported: true } : item))
    );

    pushToast({
      type: 'success',
      title: 'Meeting Imported',
      message: `Added "${event.title}" to NEXORA.`,
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Cloud calendar synchronization"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-white/10 bg-[#0D1221] p-6 shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-5 w-5 text-indigo-400" />
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-100">
                Cloud Calendar Sync
              </h2>
              <p className="mt-0.5 text-xs text-slate-400">
                Connect Google Calendar or Outlook to import meetings with one-click join.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close calendar sync"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 space-y-5">
          <div className="grid grid-cols-2 gap-3">
            <button
              type="button"
              disabled={syncingProvider !== null}
              onClick={() => handleSyncProvider('google')}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {syncingProvider === 'google' ? (
                <RefreshCw className="h-4 w-4 animate-spin text-cyan-300" />
              ) : (
                <ExternalLink className="h-4 w-4 text-indigo-400" />
              )}
              <span>Sync Google Calendar</span>
            </button>

            <button
              type="button"
              disabled={syncingProvider !== null}
              onClick={() => handleSyncProvider('outlook')}
              className="flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              {syncingProvider === 'outlook' ? (
                <RefreshCw className="h-4 w-4 animate-spin text-cyan-300" />
              ) : (
                <ExternalLink className="h-4 w-4 text-indigo-400" />
              )}
              <span>Sync Outlook Calendar</span>
            </button>
          </div>

          <div className="space-y-3">
            <h3 className="text-xs font-semibold text-slate-300">Available Cloud Events</h3>
            <div className="space-y-2">
              {externalEvents.map((evt) => {
                const alreadyImported =
                  evt.imported ||
                  scheduledMeetings.some(
                    (m) => m.title.toLowerCase() === evt.title.toLowerCase()
                  );
                return (
                  <div
                    key={evt.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-[#12182B] p-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-100">{evt.title}</p>
                      <p className="font-mono text-[10px] text-slate-400">
                        {new Date(evt.scheduledFor).toLocaleString()} ·{' '}
                        <span className="capitalize">{evt.provider}</span>
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={alreadyImported}
                      onClick={() => handleImportEvent(evt)}
                      className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                        alreadyImported
                          ? 'border border-emerald-500/30 bg-emerald-500/15 text-emerald-300 cursor-default'
                          : 'bg-indigo-600 text-white hover:bg-indigo-500'
                      }`}
                    >
                      {alreadyImported ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Imported</span>
                        </>
                      ) : (
                        <>
                          <Plus className="h-3.5 w-3.5" />
                          <span>Import</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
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
