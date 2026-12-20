import React, { useState } from 'react';
import {
  ArrowRight,
  Check,
  Clock,
  Copy,
  Link2,
  Phone,
  PhoneIncoming,
  PhoneOutgoing,
  Shield,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { ContactsCard } from '../components/ContactsCard';
import { CreateRoomModal } from '../components/CreateRoomModal';
import { ScheduledMeetingsCard } from '../components/ScheduledMeetingsCard';
import { useNexora } from '../context/NexoraContext';
import { createMeetingRoom } from '../services/api';
import {
  copyTextToClipboard,
  extractRoomCode,
  formatDuration,
  formatRelativeDate,
} from '../utils/formatters';

export const DashboardPage: React.FC = () => {
  const {
    preferences,
    updatePreferences,
    userId,
    sessionToken,
    iceConfig,
    history,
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
  const [roomInput, setRoomInput] = useState('');
  const [directIdInput, setDirectIdInput] = useState('');
  const [copiedId, setCopiedId] = useState(false);
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [startingInstant, setStartingInstant] = useState(false);

  const handleInstantMeeting = async () => {
    if (!sessionToken) return;
    setStartingInstant(true);
    try {
      const room = await createMeetingRoom(sessionToken, {
        title: `${preferences.displayName}'s Instant Room`,
      });
      navigate(`/room/${room.id}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Unable to Create Room',
        message: err instanceof Error ? err.message : 'Please try again.',
      });
    } finally {
      setStartingInstant(false);
    }
  };

  const handleJoinRoom = (e: React.FormEvent) => {
    e.preventDefault();
    const code = extractRoomCode(roomInput);
    if (!code) {
      pushToast({
        type: 'warning',
        title: 'Invalid Room Code',
        message: 'Paste a valid NEXORA invitation link or room code (e.g. abc-def-ghi).',
      });
      return;
    }
    navigate(`/room/${code}`);
  };

  const handleDirectCall = async (e: React.FormEvent) => {
    e.preventDefault();
    await initiateDirectCall(directIdInput);
  };

  const handleCopyId = async () => {
    if (!userId) return;
    const ok = await copyTextToClipboard(userId);
    if (ok) {
      setCopiedId(true);
      setTimeout(() => setCopiedId(false), 2000);
    }
  };

  const recentItems = history.slice(0, 5);

  return (
    <div className="space-y-8">
      {/* Dismissible Interactive Onboarding */}
      {!preferences.onboardingDismissed && (
        <section className="flex flex-col gap-4 rounded-2xl border border-indigo-500/25 bg-[#0D1326] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1">
            <p className="text-xs font-medium text-indigo-300">Welcome to NEXORA</p>
            <h2 className="font-display text-base font-semibold text-slate-100">
              Connect Beyond Distance with encrypted peer-to-peer rooms and direct calls
            </h2>
            <p className="text-xs text-slate-400">
              Start an instant room to share a meeting link, or exchange NEXORA Call IDs for one-to-one calls.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void updatePreferences({ onboardingDismissed: true })}
            aria-label="Dismiss welcome guide"
            className="inline-flex shrink-0 items-center gap-1.5 self-start rounded-xl border border-white/10 px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-white/5 sm:self-center transition-colors"
          >
            <X className="h-3.5 w-3.5" />
            <span>Dismiss</span>
          </button>
        </section>
      )}

      {/* Primary Hero Workspace Split */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
        {/* Left Focal Anchor: Instant Meeting + Join Room */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0D1221] p-6 sm:p-8 lg:col-span-7">
          <div>
            <p className="text-xs font-medium text-indigo-300">
              Signed in as {preferences.displayName}
            </p>
            <h2 className="mt-2 font-display text-2xl sm:text-3xl font-semibold tracking-tight text-slate-50">
              Launch a meeting or join a conversation
            </h2>
            <p className="mt-2 max-w-xl text-sm text-slate-400">
              Host structured rooms with waiting rooms, passcodes, screen sharing, and session chat—or dial peers directly.
            </p>

            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={startingInstant}
                onClick={() => void handleInstantMeeting()}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap"
              >
                <Video className="h-4 w-4" />
                <span>{startingInstant ? 'Launching...' : 'Start Instant Meeting'}</span>
              </button>

              <button
                type="button"
                onClick={() => setCreateModalOpen(true)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-5 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
              >
                <Shield className="h-4 w-4 text-cyan-400" />
                <span>Configure Secured Room</span>
              </button>
            </div>
          </div>

          <form onSubmit={handleJoinRoom} className="mt-8 border-t border-white/10 pt-6">
            <label htmlFor="join-room-input" className="mb-2 block text-xs font-medium text-slate-300">
              Join with Room Code or Invitation Link
            </label>
            <div className="flex flex-col gap-2.5 sm:flex-row">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-slate-500" />
                <input
                  id="join-room-input"
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value)}
                  placeholder="Paste meeting link or code (e.g. k8m-p2x-9qr)"
                  className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#12182B] pr-3.5 pl-10 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-indigo-500/40 bg-indigo-500/15 px-5 py-2.5 text-sm font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap shrink-0"
              >
                <span>Join Room</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </form>
        </div>

        {/* Right Column: Personal Call ID + Direct 1:1 Dialer */}
        <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-[#0D1221] p-6 lg:col-span-5">
          <div>
            <h3 className="font-display text-base font-semibold text-slate-100">
              Direct Peer-to-Peer Calling
            </h3>
            <p className="mt-1 text-xs text-slate-400">
              Share your NEXORA Call ID for instant one-to-one video calls without creating a room.
            </p>

            <div className="mt-5 rounded-xl border border-white/10 bg-[#12182B] p-4">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs text-slate-400">Your NEXORA Call ID</p>
                  <p className="mt-1 truncate font-mono text-base font-semibold tracking-wider text-cyan-300">
                    {userId || 'Generating...'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  disabled={!userId}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#182038] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#202B4A] transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedId ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      <span>Copy ID</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            <form onSubmit={(e) => void handleDirectCall(e)} className="mt-5 space-y-2.5">
              <label htmlFor="direct-call-id" className="block text-xs font-medium text-slate-300">
                Call a Peer by NEXORA ID
              </label>
              <div className="flex flex-col gap-2.5 sm:flex-row">
                <input
                  id="direct-call-id"
                  type="text"
                  value={directIdInput}
                  onChange={(e) => setDirectIdInput(e.target.value.toUpperCase())}
                  placeholder="NX-XXXX-XXXX"
                  className="min-h-[44px] flex-1 rounded-xl border border-white/10 bg-[#12182B] px-3.5 font-mono text-sm uppercase text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-violet-500 transition-colors whitespace-nowrap shrink-0"
                >
                  <Phone className="h-4 w-4" />
                  <span>Call</span>
                </button>
              </div>
            </form>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 border-t border-white/10 pt-4 text-xs text-slate-400">
            <span>WebRTC ICE: {iceConfig.turnConfigured ? 'STUN + TURN Relay' : 'STUN Direct'}</span>
            <span aria-hidden="true">·</span>
            <Link to="/settings" className="text-indigo-300 hover:text-indigo-200 transition-colors">
              Test Camera & Mic
            </Link>
          </div>
        </div>
      </section>

      {/* Dedicated Contacts & Scheduled Meetings */}
      <section className="grid grid-cols-1 gap-6 lg:grid-cols-2 items-start">
        <ContactsCard
          contacts={contacts}
          presenceMap={presenceMap}
          ownUserId={userId}
          compact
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
          compact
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
      </section>

      {/* Recent Activity Table / List */}
      <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
        <div className="flex items-center justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Recent Calls & Meetings
            </h2>
            <p className="mt-0.5 text-xs text-slate-400">
              Stored locally in your browser for quick rejoin and redial.
            </p>
          </div>
          {history.length > 0 && (
            <Link
              to="/history"
              className="text-xs font-medium text-indigo-300 hover:text-indigo-200 whitespace-nowrap"
            >
              View All ({history.length})
            </Link>
          )}
        </div>

        {recentItems.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-12 text-center">
            <Clock className="h-8 w-8 text-slate-600" />
            <p className="mt-3 text-sm font-medium text-slate-300">No recent calls or meetings yet</p>
            <p className="mt-1 max-w-sm text-xs text-slate-500">
              Start an instant meeting or place a direct call to see your recent activity here.
            </p>
            <button
              type="button"
              onClick={() => void handleInstantMeeting()}
              className="mt-4 inline-flex items-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-4 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors"
            >
              <Video className="h-3.5 w-3.5 text-indigo-400" />
              <span>Start First Meeting</span>
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06]">
            {recentItems.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#12182B] text-slate-300">
                    {item.kind === 'room' ? (
                      <Video className="h-4 w-4 text-indigo-400" />
                    ) : item.direction === 'incoming' ? (
                      <PhoneIncoming className="h-4 w-4 text-cyan-400" />
                    ) : (
                      <PhoneOutgoing className="h-4 w-4 text-violet-400" />
                    )}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-slate-100">{item.title}</p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className="font-mono">{item.targetId}</span>
                      <span aria-hidden="true">·</span>
                      <span className="capitalize">{item.status}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDuration(item.durationSec)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatRelativeDate(item.startedAt)}</span>
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 self-start sm:self-center shrink-0">
                  {item.kind === 'direct' &&
                    !contacts.some((c) => c.userId === item.targetId.toUpperCase()) && (
                      <button
                        type="button"
                        onClick={() => {
                          saveContact({
                            userId: item.targetId,
                            name: item.title || item.targetId,
                          });
                          pushToast({
                            type: 'success',
                            title: 'Contact Saved',
                            message: `${item.title || item.targetId} added to contacts.`,
                          });
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-300 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                      >
                        <UserPlus className="h-3.5 w-3.5 text-cyan-400" />
                        <span>Save</span>
                      </button>
                    )}

                  <button
                    type="button"
                    onClick={() => {
                      if (item.kind === 'room') {
                        navigate(`/room/${item.targetId}`);
                      } else {
                        void initiateDirectCall(item.targetId);
                      }
                    }}
                    className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                  >
                    <span>{item.kind === 'room' ? 'Rejoin' : 'Call Again'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      <CreateRoomModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </div>
  );
};
