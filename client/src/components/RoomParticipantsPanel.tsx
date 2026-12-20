import React from 'react';
import {
  Check,
  Crown,
  Hand,
  Lock,
  Mic,
  MicOff,
  Unlock,
  UserMinus,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { RoomParticipant, WaitingGuest } from '../types/nexora';
import { AnimatedStatusBadge, UserAvatar } from './UserAvatar';

interface RoomParticipantsPanelProps {
  participants: RoomParticipant[];
  waiting: WaitingGuest[];
  currentUserId: string;
  isHost: boolean;
  locked: boolean;
  onToggleLock: () => void;
  onMuteAll?: () => void;
  onLowerAllHands?: () => void;
  onAdmitGuest: (userId: string) => void;
  onDenyGuest: (userId: string) => void;
  onKickParticipant: (userId: string) => void;
  onEndMeetingForAll: () => void;
}

export const RoomParticipantsPanel: React.FC<RoomParticipantsPanelProps> = ({
  participants,
  waiting,
  currentUserId,
  isHost,
  locked,
  onToggleLock,
  onMuteAll,
  onLowerAllHands,
  onAdmitGuest,
  onDenyGuest,
  onKickParticipant,
  onEndMeetingForAll,
}) => {
  const raisedCount = participants.filter((p) => p.handRaised).length;
  const unmutedGuestCount = participants.filter(
    (p) => p.userId !== currentUserId && p.mediaState.audioEnabled
  ).length;

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-white/10 px-4 py-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display text-sm font-semibold text-slate-100">
            Participants ({participants.length})
          </h3>
          {raisedCount > 0 && (
            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-300">
              <Hand className="h-3 w-3" />
              <span>{raisedCount}</span>
            </span>
          )}
        </div>
        <p className="text-[11px] text-slate-400">
          {locked ? 'Room is locked to new guests' : 'Anyone with link can request entry'}
        </p>
      </div>

      <div className="flex-1 space-y-5 overflow-y-auto p-4">
        {isHost && waiting.length > 0 && (
          <div className="space-y-2.5">
            <p className="text-xs font-medium text-cyan-300">
              Waiting Room ({waiting.length})
            </p>
            <div className="space-y-2">
              {waiting.map((guest) => (
                <div
                  key={guest.userId}
                  className="flex items-center justify-between gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/5 p-2.5"
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <UserAvatar
                      name={guest.displayName}
                      avatar={guest.avatar}
                      statusBadge={guest.statusBadge}
                      size="xs"
                      animatedRing={false}
                    />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-100">
                        {guest.displayName}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400">{guest.userId}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onAdmitGuest(guest.userId)}
                      aria-label={`Admit ${guest.displayName}`}
                      className="rounded-lg bg-emerald-600 p-1.5 text-white hover:bg-emerald-500 transition-colors"
                    >
                      <Check className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onDenyGuest(guest.userId)}
                      aria-label={`Deny ${guest.displayName}`}
                      className="rounded-lg bg-rose-600/80 p-1.5 text-white hover:bg-rose-500 transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-2">
          {participants.map((p) => {
            const isSelf = p.userId === currentUserId;
            return (
              <div
                key={p.userId}
                className="flex items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#12182B] p-2.5"
              >
                <div className="flex min-w-0 items-center gap-2.5">
                  <UserAvatar
                    name={p.displayName}
                    avatar={p.avatar}
                    statusBadge={p.statusBadge}
                    size="xs"
                    handRaised={p.handRaised}
                    showStatusDot
                    animatedRing={false}
                  />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-xs font-medium text-slate-100">
                        {p.displayName}
                        {isSelf ? ' (You)' : ''}
                      </p>
                      {p.isHost && (
                        <Crown className="h-3 w-3 shrink-0 text-amber-400" aria-label="Host" />
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-1.5">
                      <p className="truncate font-mono text-[10px] text-slate-500">{p.userId}</p>
                      {!p.mediaState.videoEnabled && p.statusBadge && p.statusBadge !== 'active' && (
                        <AnimatedStatusBadge
                          statusBadge={p.statusBadge}
                          audioEnabled={p.mediaState.audioEnabled}
                          handRaised={p.handRaised}
                          compact
                          className="px-1.5 py-0 text-[10px]"
                        />
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  {p.handRaised && (
                    <span
                      title="Hand raised"
                      aria-label={`${p.displayName} raised hand`}
                      className="text-amber-300"
                    >
                      <Hand className="h-3.5 w-3.5" />
                    </span>
                  )}
                  <span
                    className={
                      p.mediaState.audioEnabled ? 'text-slate-300' : 'text-rose-400'
                    }
                  >
                    {p.mediaState.audioEnabled ? (
                      <Mic className="h-3.5 w-3.5" />
                    ) : (
                      <MicOff className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span
                    className={
                      p.mediaState.videoEnabled ? 'text-slate-300' : 'text-rose-400'
                    }
                  >
                    {p.mediaState.videoEnabled ? (
                      <Video className="h-3.5 w-3.5" />
                    ) : (
                      <VideoOff className="h-3.5 w-3.5" />
                    )}
                  </span>
                  {isHost && !isSelf && (
                    <button
                      type="button"
                      onClick={() => onKickParticipant(p.userId)}
                      title="Remove participant"
                      aria-label={`Remove ${p.displayName}`}
                      className="ml-1 rounded-lg p-1 text-slate-400 hover:bg-rose-500/20 hover:text-rose-300 transition-colors"
                    >
                      <UserMinus className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {isHost && (
        <div className="space-y-2 border-t border-white/10 p-3">
          {(onMuteAll || onLowerAllHands) && (
            <div className="grid grid-cols-2 gap-2">
              {onMuteAll && (
                <button
                  type="button"
                  onClick={onMuteAll}
                  disabled={unmutedGuestCount === 0}
                  title={
                    unmutedGuestCount > 0
                      ? 'Mute all other participants'
                      : 'All other participants are already muted'
                  }
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <MicOff className="h-3.5 w-3.5 text-rose-300" />
                  <span>Mute All</span>
                </button>
              )}

              {onLowerAllHands && (
                <button
                  type="button"
                  onClick={onLowerAllHands}
                  disabled={raisedCount === 0}
                  title={
                    raisedCount > 0
                      ? 'Lower all raised hands'
                      : 'No raised hands right now'
                  }
                  className="flex min-h-[36px] items-center justify-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
                >
                  <Hand className="h-3.5 w-3.5 text-amber-300" />
                  <span>Lower Hands</span>
                </button>
              )}
            </div>
          )}

          <button
            type="button"
            onClick={onToggleLock}
            className="flex min-h-[38px] w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors"
          >
            {locked ? (
              <>
                <Unlock className="h-3.5 w-3.5 text-cyan-400" />
                <span>Unlock Meeting Room</span>
              </>
            ) : (
              <>
                <Lock className="h-3.5 w-3.5 text-amber-400" />
                <span>Lock Meeting Room</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onEndMeetingForAll}
            className="flex min-h-[38px] w-full items-center justify-center rounded-xl bg-rose-600/20 px-3 py-2 text-xs font-medium text-rose-300 hover:bg-rose-600/30 transition-colors"
          >
            End Meeting for All
          </button>
        </div>
      )}
    </div>
  );
};
