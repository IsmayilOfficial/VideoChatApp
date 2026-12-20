import React, { useState } from 'react';
import { ArrowRight, Calendar, Lock, Phone, Plus, ShieldCheck, Video } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { CalendarSyncModal } from '../components/CalendarSyncModal';
import { ContactsCard } from '../components/ContactsCard';
import { ScheduledMeetingsCard } from '../components/ScheduledMeetingsCard';
import { useNexora } from '../context/NexoraContext';
import { createMeetingRoom, getRoomSummary } from '../services/api';
import { extractRoomCode } from '../utils/formatters';

export const MeetingsPage: React.FC = () => {
  const {
    sessionToken,
    userId,
    contacts,
    presenceMap,
    saveContact,
    removeContact,
    toggleFavoriteContact,
    scheduledMeetings,
    createScheduledMeeting,
    removeScheduledMeeting,
    launchScheduledMeeting,
    initiateDirectCall,
    pushToast,
  } = useNexora();
  const navigate = useNavigate();

  const [title, setTitle] = useState('');
  const [waitingRoom, setWaitingRoom] = useState(false);
  const [passcode, setPasscode] = useState('');
  const [creating, setCreating] = useState(false);

  const [joinInput, setJoinInput] = useState('');
  const [checkingRoom, setCheckingRoom] = useState(false);
  const [peerId, setPeerId] = useState('');
  const [calendarModalOpen, setCalendarModalOpen] = useState(false);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!sessionToken) return;
    setCreating(true);
    try {
      const room = await createMeetingRoom(sessionToken, {
        title: title.trim() || undefined,
        waitingRoomEnabled: waitingRoom,
        passcode: passcode.trim() || undefined,
      });
      navigate(`/room/${room.id}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Room Creation Failed',
        message: err instanceof Error ? err.message : 'Unable to create room.',
      });
    } finally {
      setCreating(false);
    }
  };

  const handleVerifyAndJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractRoomCode(joinInput);
    if (!code) {
      pushToast({
        type: 'warning',
        title: 'Invalid Code',
        message: 'Enter a valid room code or meeting URL.',
      });
      return;
    }

    setCheckingRoom(true);
    try {
      await getRoomSummary(code);
      navigate(`/room/${code}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Room Not Found',
        message: err instanceof Error ? err.message : 'No active room matched that code.',
      });
    } finally {
      setCheckingRoom(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl font-semibold text-slate-100">
            Meetings &amp; Cloud Scheduling
          </h1>
          <p className="text-xs text-slate-400">
            Host meetings, join rooms, dial peers, or sync external cloud calendars.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setCalendarModalOpen(true)}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-xl border border-indigo-400/40 bg-indigo-600/20 px-4 py-2 text-xs font-medium text-indigo-100 hover:bg-indigo-600/30 transition-colors whitespace-nowrap shrink-0"
        >
          <Calendar className="h-4 w-4" />
          <span>Sync Cloud Calendar</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Create Room */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
        <div className="flex items-center gap-2.5">
          <Video className="h-5 w-5 text-indigo-400" />
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Host a New Meeting Room
          </h2>
        </div>
        <p className="mt-1 text-xs text-slate-400">
          Generate an isolated meeting space with optional waiting room admission and passcode protection.
        </p>

        <form onSubmit={(e) => void handleCreateRoom(e)} className="mt-6 space-y-4">
          <div>
            <label htmlFor="meeting-title" className="mb-1.5 block text-xs font-medium text-slate-300">
              Room Title
            </label>
            <input
              id="meeting-title"
              type="text"
              maxLength={80}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Weekly Engineering Sync"
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="meeting-passcode"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-slate-300"
            >
              <Lock className="h-3.5 w-3.5 text-slate-400" />
              <span>Optional Passcode</span>
            </label>
            <input
              id="meeting-passcode"
              type="password"
              maxLength={32}
              value={passcode}
              onChange={(e) => setPasscode(e.target.value)}
              placeholder="Leave blank for open link"
              className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/10 bg-[#12182B]/70 p-3.5">
            <input
              type="checkbox"
              checked={waitingRoom}
              onChange={(e) => setWaitingRoom(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-800 text-indigo-600"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-medium text-slate-200">
                <ShieldCheck className="h-4 w-4 text-cyan-400" />
                <span>Require Host Admission (Waiting Room)</span>
              </div>
              <p className="mt-0.5 text-xs text-slate-400">
                Guests wait in a lobby until you explicitly admit them.
              </p>
            </div>
          </label>

          <button
            type="submit"
            disabled={creating}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors"
          >
            <Plus className="h-4 w-4" />
            <span>{creating ? 'Creating Room...' : 'Create Meeting Room'}</span>
          </button>
        </form>
      </section>

      {/* Join Room & Direct Call */}
      <div className="space-y-6">
        <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Join an Existing Room
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Enter a meeting code or full invitation URL to verify room availability and enter the pre-join lobby.
          </p>

          <form onSubmit={(e) => void handleVerifyAndJoin(e)} className="mt-5 flex flex-col gap-3 sm:flex-row">
            <input
              type="text"
              value={joinInput}
              onChange={(e) => setJoinInput(e.target.value)}
              placeholder="abc-def-ghi or https://.../room/abc-def-ghi"
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#12182B] px-3.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              disabled={checkingRoom}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-5 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-500/25 disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <span>{checkingRoom ? 'Checking...' : 'Join'}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </section>

        <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
          <h2 className="font-display text-lg font-semibold text-slate-100">
            Direct Peer Call
          </h2>
          <p className="mt-1 text-xs text-slate-400">
            Initiate a direct 1:1 call using another online user&apos;s NEXORA Call ID.
          </p>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void initiateDirectCall(peerId);
            }}
            className="mt-5 flex flex-col gap-3 sm:flex-row"
          >
            <input
              type="text"
              value={peerId}
              onChange={(e) => setPeerId(e.target.value.toUpperCase())}
              placeholder="NX-XXXX-XXXX"
              className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#12182B] px-3.5 font-mono text-sm uppercase text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500 transition-colors whitespace-nowrap"
            >
              <Phone className="h-4 w-4" />
              <span>Dial Peer</span>
            </button>
          </form>
        </section>
      </div>
      </div>

      {/* Dedicated Contacts & Scheduled Meetings */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <ContactsCard
          contacts={contacts}
          presenceMap={presenceMap}
          ownUserId={userId}
          onCall={(targetId) => void initiateDirectCall(targetId)}
          onSaveContact={(input) => {
            saveContact(input);
            pushToast({
              type: 'success',
              title: 'Contact Saved',
              message: `${input.name} (${input.userId}) added to your contacts.`,
            });
          }}
          onRemoveContact={removeContact}
          onToggleFavorite={toggleFavoriteContact}
        />

        <ScheduledMeetingsCard
          meetings={scheduledMeetings}
          onCreate={(input) => {
            const created = createScheduledMeeting(input);
            pushToast({
              type: 'success',
              title: 'Meeting Scheduled',
              message: `Room code ${created.roomCode} reserved.`,
            });
          }}
          onLaunch={async (meeting) => {
            const room = await launchScheduledMeeting(meeting);
            if (room) {
              navigate(`/room/${room.id}`);
            }
          }}
          onDelete={removeScheduledMeeting}
        />
      </div>

      <CalendarSyncModal
        open={calendarModalOpen}
        onClose={() => setCalendarModalOpen(false)}
      />
    </div>
  );
};
