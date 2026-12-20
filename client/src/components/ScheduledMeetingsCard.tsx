import React, { useState } from 'react';
import {
  Calendar,
  CalendarPlus,
  Check,
  Copy,
  Lock,
  Play,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { ScheduledMeeting } from '../types/nexora';
import { copyTextToClipboard } from '../utils/formatters';

interface ScheduledMeetingsCardProps {
  meetings: ScheduledMeeting[];
  onCreate: (input: {
    title: string;
    scheduledFor: number;
    waitingRoomEnabled?: boolean;
    passcode?: string;
  }) => void;
  onLaunch: (meeting: ScheduledMeeting) => Promise<void>;
  onDelete: (id: string) => void;
  compact?: boolean;
}

function defaultDateTimeLocal(): string {
  const d = new Date(Date.now() + 30 * 60_000);
  const mins = d.getMinutes();
  d.setMinutes(mins < 30 ? 30 : 60, 0, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

function formatScheduledDateTime(ts: number): string {
  return new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(ts));
}

function formatCountdownLabel(ts: number): { label: string; isSoon: boolean } {
  const diffMin = Math.round((ts - Date.now()) / 60_000);
  if (diffMin <= -15) return { label: 'Past slot', isSoon: false };
  if (diffMin <= 5) return { label: 'Ready now', isSoon: true };
  if (diffMin < 60) return { label: `In ${diffMin}m`, isSoon: diffMin <= 15 };
  const diffHours = Math.round(diffMin / 60);
  if (diffHours < 24) return { label: `In ${diffHours}h`, isSoon: false };
  const diffDays = Math.round(diffHours / 24);
  return { label: `In ${diffDays}d`, isSoon: false };
}

export const ScheduledMeetingsCard: React.FC<ScheduledMeetingsCardProps> = ({
  meetings,
  onCreate,
  onLaunch,
  onDelete,
  compact = false,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [dateTimeValue, setDateTimeValue] = useState(defaultDateTimeLocal);
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedTime = new Date(dateTimeValue).getTime();
    if (!title.trim()) {
      setFormError('Enter a meeting title.');
      return;
    }
    if (Number.isNaN(parsedTime)) {
      setFormError('Choose a valid date and time.');
      return;
    }

    onCreate({
      title: title.trim(),
      scheduledFor: parsedTime,
      waitingRoomEnabled: waitingRoom,
      passcode: passcode.trim() || undefined,
    });
    setTitle('');
    setPasscode('');
    setWaitingRoom(false);
    setDateTimeValue(defaultDateTimeLocal());
    setFormError(null);
    setFormOpen(false);
  };

  const handleCopyInvite = async (meeting: ScheduledMeeting) => {
    const link = `${window.location.origin}/room/${meeting.roomCode}`;
    const ok = await copyTextToClipboard(link);
    if (ok) {
      setCopiedId(meeting.id);
      setTimeout(() => setCopiedId((prev) => (prev === meeting.id ? null : prev)), 1800);
    }
  };

  const handleLaunchClick = async (meeting: ScheduledMeeting) => {
    setLaunchingId(meeting.id);
    try {
      await onLaunch(meeting);
    } finally {
      setLaunchingId(null);
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Calendar className="h-4 w-4 text-indigo-400" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Scheduled Meetings
            </h2>
            {meetings.length > 0 && (
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                ({meetings.length})
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            Reserve reusable room links in advance and launch as host with one click.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((open) => !open);
            setFormError(null);
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap shrink-0"
        >
          {formOpen ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Schedule Meeting</span>
            </>
          )}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#12182B] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="schedule-title-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Meeting Title
              </label>
              <input
                id="schedule-title-input"
                type="text"
                maxLength={80}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Quarterly Architecture Review"
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="schedule-time-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Date &amp; Time
              </label>
              <input
                id="schedule-time-input"
                type="datetime-local"
                value={dateTimeValue}
                onChange={(e) => setDateTimeValue(e.target.value)}
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 items-center">
            <div>
              <label
                htmlFor="schedule-passcode-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Optional Passcode
              </label>
              <input
                id="schedule-passcode-input"
                type="password"
                maxLength={32}
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Leave blank for open link"
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <label className="mt-4 flex cursor-pointer items-center gap-2.5 text-xs text-slate-200 sm:mt-5">
              <input
                type="checkbox"
                checked={waitingRoom}
                onChange={(e) => setWaitingRoom(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-600"
              />
              <span>Enable Waiting Room</span>
            </label>
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-300">
              {formError}
            </p>
          )}

          <div className="flex justify-end">
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              <span>Save Schedule</span>
            </button>
          </div>
        </form>
      )}

      {meetings.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Calendar className="h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">No upcoming meetings scheduled</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Create a scheduled meeting to share the room link ahead of time and open it when ready.
          </p>
        </div>
      ) : (
        <div
          className={`mt-2 divide-y divide-white/[0.06] ${
            compact ? 'max-h-[340px] overflow-y-auto pr-1' : ''
          }`}
        >
          {meetings.map((meeting) => {
            const countdown = formatCountdownLabel(meeting.scheduledFor);
            const isLaunching = launchingId === meeting.id;

            return (
              <div
                key={meeting.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-slate-100">{meeting.title}</p>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                    <span className="font-mono tabular-nums text-slate-200">
                      {formatScheduledDateTime(meeting.scheduledFor)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={countdown.isSoon ? 'text-cyan-300 font-medium' : 'text-slate-400'}>
                      {countdown.label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{meeting.roomCode}</span>
                    {meeting.waitingRoomEnabled && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-cyan-300">
                          <ShieldCheck className="h-3 w-3" />
                          <span>Waiting room</span>
                        </span>
                      </>
                    )}
                    {meeting.passcode && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 text-amber-300">
                          <Lock className="h-3 w-3" />
                          <span>Passcode</span>
                        </span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopyInvite(meeting)}
                    aria-label={`Copy invite link for ${meeting.title}`}
                    title="Copy room link"
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                  >
                    {copiedId === meeting.id ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        <span>Link</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(meeting.id)}
                    aria-label={`Delete scheduled meeting ${meeting.title}`}
                    title="Delete scheduled meeting"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#12182B] text-slate-400 hover:border-rose-500/30 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    disabled={isLaunching}
                    onClick={() => void handleLaunchClick(meeting)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-indigo-600 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
                  >
                    <Play className="h-3.5 w-3.5" />
                    <span>{isLaunching ? 'Opening...' : 'Start'}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
