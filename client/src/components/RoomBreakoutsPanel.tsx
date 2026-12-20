import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Megaphone,
  Plus,
  Shuffle,
  Split,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { BreakoutRoom, RoomParticipant } from '../types/nexora';

interface RoomBreakoutsPanelProps {
  open: boolean;
  isHost: boolean;
  currentUserId: string;
  breakoutOpen: boolean;
  breakoutRooms: BreakoutRoom[];
  participants: RoomParticipant[];
  onConfigureRooms: (
    rooms: Array<{ id?: string; name: string; assignedUserIds?: string[] }>,
    autoAssign?: boolean
  ) => void;
  onToggleBreakouts: (open: boolean) => void;
  onMoveParticipant: (targetUserId: string, breakoutRoomId: string | null) => void;
  onBroadcast: (message: string) => void;
  onClose: () => void;
}

export const RoomBreakoutsPanel: React.FC<RoomBreakoutsPanelProps> = ({
  open,
  isHost,
  currentUserId,
  breakoutOpen,
  breakoutRooms,
  participants,
  onConfigureRooms,
  onToggleBreakouts,
  onMoveParticipant,
  onBroadcast,
  onClose,
}) => {
  const [broadcastInput, setBroadcastInput] = useState('');
  const [editingRoomNames, setEditingRoomNames] = useState<Record<string, string>>({});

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

  useEffect(() => {
    const nextNames: Record<string, string> = {};
    for (const r of breakoutRooms) {
      nextNames[r.id] = r.name;
    }
    setEditingRoomNames(nextNames);
  }, [breakoutRooms]);

  if (!open) return null;

  const effectiveRooms: BreakoutRoom[] =
    breakoutRooms.length > 0
      ? breakoutRooms
      : [
          { id: 'br-1', name: 'Breakout 1', assignedUserIds: [] },
          { id: 'br-2', name: 'Breakout 2', assignedUserIds: [] },
        ];

  const participantAssignment = (participant: RoomParticipant): string => {
    if (breakoutOpen) {
      return participant.breakoutRoomId || '';
    }
    const found = effectiveRooms.find((r) => r.assignedUserIds.includes(participant.userId));
    return found ? found.id : '';
  };

  const myParticipant = participants.find((p) => p.userId === currentUserId);
  const myBreakoutId = myParticipant?.breakoutRoomId || null;

  const handleAddRoom = () => {
    if (effectiveRooms.length >= 6) return;
    const nextIndex = effectiveRooms.length + 1;
    onConfigureRooms(
      [
        ...effectiveRooms.map((r) => ({
          id: r.id,
          name: editingRoomNames[r.id]?.trim() || r.name,
          assignedUserIds: r.assignedUserIds,
        })),
        { id: `br-${Date.now().toString(36)}`, name: `Breakout ${nextIndex}`, assignedUserIds: [] },
      ],
      false
    );
  };

  const handleRemoveRoom = (roomIdToRemove: string) => {
    if (effectiveRooms.length <= 1) return;
    onConfigureRooms(
      effectiveRooms
        .filter((r) => r.id !== roomIdToRemove)
        .map((r) => ({
          id: r.id,
          name: editingRoomNames[r.id]?.trim() || r.name,
          assignedUserIds: r.assignedUserIds,
        })),
      false
    );
  };

  const handleCommitRoomName = (roomId: string) => {
    const trimmed = editingRoomNames[roomId]?.trim();
    if (!trimmed) return;
    onConfigureRooms(
      effectiveRooms.map((r) => ({
        id: r.id,
        name: r.id === roomId ? trimmed : editingRoomNames[r.id]?.trim() || r.name,
        assignedUserIds: r.assignedUserIds,
      })),
      false
    );
  };

  const handleAutoAssign = () => {
    onConfigureRooms(
      effectiveRooms.map((r) => ({
        id: r.id,
        name: editingRoomNames[r.id]?.trim() || r.name,
        assignedUserIds: [],
      })),
      true
    );
  };

  const handleSelectParticipantRoom = (targetUserId: string, nextRoomId: string) => {
    const normalizedTarget = nextRoomId || null;
    if (breakoutRooms.length === 0) {
      const seeded = effectiveRooms.map((r) => ({
        id: r.id,
        name: editingRoomNames[r.id]?.trim() || r.name,
        assignedUserIds: r.id === normalizedTarget ? [targetUserId] : [],
      }));
      onConfigureRooms(seeded, false);
      return;
    }
    onMoveParticipant(targetUserId, normalizedTarget);
  };

  const handleSendBroadcast = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = broadcastInput.trim();
    if (!clean) return;
    onBroadcast(clean);
    setBroadcastInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Breakout Rooms"
        onClick={(e) => e.stopPropagation()}
        className="flex max-h-[88vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-[#0D1221] shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/35 bg-cyan-500/15 text-cyan-300">
              <Split className="h-4 w-4" />
            </div>
            <div>
              <h2 className="font-display text-base font-semibold text-slate-100">
                Breakout Rooms
              </h2>
              <p className="text-xs text-slate-400">
                {breakoutOpen
                  ? 'Small-group sessions are active with isolated audio, video, and chat.'
                  : 'Split participants into focused small groups and recall them anytime.'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close breakout rooms panel"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-white/10 bg-[#12182B] text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {isHost ? (
            <>
              {/* Quick Actions Bar */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-white/10 bg-[#12182B]/70 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleAutoAssign}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1221] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                  >
                    <Shuffle className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Auto-Assign</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleAddRoom}
                    disabled={effectiveRooms.length >= 6}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#0D1221] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Add Room ({effectiveRooms.length}/6)</span>
                  </button>
                </div>

                {breakoutOpen ? (
                  <button
                    type="button"
                    onClick={() => onToggleBreakouts(false)}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Recall All to Main Stage</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      if (breakoutRooms.length === 0) {
                        onConfigureRooms(
                          effectiveRooms.map((r) => ({
                            id: r.id,
                            name: editingRoomNames[r.id]?.trim() || r.name,
                            assignedUserIds: [],
                          })),
                          true
                        );
                      }
                      onToggleBreakouts(true);
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
                  >
                    <Split className="h-3.5 w-3.5" />
                    <span>Open Breakouts</span>
                  </button>
                )}
              </div>

              {/* Breakout Room Groups Overview */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {effectiveRooms.map((room) => {
                  const members = participants.filter((p) =>
                    breakoutOpen
                      ? p.breakoutRoomId === room.id
                      : room.assignedUserIds.includes(p.userId)
                  );
                  return (
                    <div
                      key={room.id}
                      className="rounded-xl border border-white/10 bg-[#12182B]/80 p-3.5 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <input
                          type="text"
                          value={editingRoomNames[room.id] ?? room.name}
                          maxLength={40}
                          aria-label={`Name for ${room.name}`}
                          onChange={(e) =>
                            setEditingRoomNames((prev) => ({
                              ...prev,
                              [room.id]: e.target.value,
                            }))
                          }
                          onBlur={() => handleCommitRoomName(room.id)}
                          className="min-w-0 flex-1 rounded-lg border border-white/10 bg-[#0B0F1A] px-2.5 py-1.5 text-xs font-medium text-slate-100 focus:border-indigo-500 focus:outline-none"
                        />
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums shrink-0">
                          {members.length} {members.length === 1 ? 'member' : 'members'}
                        </span>
                        {effectiveRooms.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveRoom(room.id)}
                            aria-label={`Remove ${room.name}`}
                            className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>

                      {members.length === 0 ? (
                        <p className="text-[11px] text-slate-500">No participants assigned yet.</p>
                      ) : (
                        <ul className="space-y-1 text-xs text-slate-300">
                          {members.map((m) => (
                            <li key={m.userId} className="flex items-center justify-between gap-2">
                              <span className="truncate">
                                {m.displayName}
                                {m.userId === currentUserId ? ' (You)' : ''}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Manual Participant Move List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Assign or Move Participants
                  </h3>
                  <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                    {participants.length} in meeting
                  </span>
                </div>
                <div className="divide-y divide-white/5 overflow-hidden rounded-xl border border-white/10 bg-[#12182B]/60">
                  {participants.map((p) => {
                    const assignedValue = participantAssignment(p);
                    return (
                      <div
                        key={p.userId}
                        className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                      >
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-slate-100">
                            {p.displayName}
                            {p.userId === currentUserId && (
                              <span className="ml-1.5 text-slate-400">(You)</span>
                            )}
                            {p.isHost && (
                              <span className="ml-1.5 text-indigo-300">· Host</span>
                            )}
                          </p>
                        </div>
                        <select
                          aria-label={`Move ${p.displayName} to room`}
                          value={assignedValue}
                          onChange={(e) =>
                            handleSelectParticipantRoom(p.userId, e.target.value)
                          }
                          className="min-h-[34px] rounded-lg border border-white/10 bg-[#0B0F1A] px-2.5 text-xs text-slate-200 focus:border-indigo-500 focus:outline-none"
                        >
                          <option value="">Main Stage</option>
                          {effectiveRooms.map((r) => (
                            <option key={r.id} value={r.id}>
                              {editingRoomNames[r.id]?.trim() || r.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Broadcast Announcement */}
              <form
                onSubmit={handleSendBroadcast}
                className="space-y-2 rounded-xl border border-white/10 bg-[#12182B]/70 p-3.5"
              >
                <label
                  htmlFor="breakout-broadcast-input"
                  className="flex items-center gap-1.5 text-xs font-medium text-slate-200"
                >
                  <Megaphone className="h-3.5 w-3.5 text-amber-300" />
                  <span>Broadcast Message to All Rooms</span>
                </label>
                <div className="flex gap-2">
                  <input
                    id="breakout-broadcast-input"
                    type="text"
                    maxLength={300}
                    value={broadcastInput}
                    onChange={(e) => setBroadcastInput(e.target.value)}
                    placeholder="Example: 2 minutes left before returning to the main stage"
                    className="min-h-[40px] flex-1 rounded-xl border border-white/10 bg-[#0B0F1A] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!broadcastInput.trim()}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500/20 border border-amber-400/40 px-4 text-xs font-medium text-amber-100 hover:bg-amber-500/30 disabled:opacity-40 transition-colors whitespace-nowrap"
                  >
                    <Megaphone className="h-3.5 w-3.5" />
                    <span>Broadcast</span>
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="space-y-4">
              {myBreakoutId && (
                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-400/35 bg-cyan-500/10 p-3.5">
                  <div>
                    <p className="text-xs font-semibold text-cyan-200">
                      Currently in:{' '}
                      {effectiveRooms.find((r) => r.id === myBreakoutId)?.name || myBreakoutId}
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-300">
                      Need the host? You can return to the Main Stage anytime.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onMoveParticipant(currentUserId, null)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/15 bg-[#0D1221] px-3 py-1.5 text-xs font-medium text-slate-100 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Return to Main Stage</span>
                  </button>
                </div>
              )}

              {effectiveRooms.length === 0 || !breakoutOpen ? (
                <div className="rounded-xl border border-white/10 bg-[#12182B]/60 p-6 text-center">
                  <Users className="mx-auto h-7 w-7 text-slate-400" />
                  <p className="mt-2 text-sm font-medium text-slate-200">
                    Main Stage Active
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    The host has not opened breakout rooms yet.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {effectiveRooms.map((room) => {
                    const members = participants.filter((p) => p.breakoutRoomId === room.id);
                    const isMine = myBreakoutId === room.id;
                    return (
                      <div
                        key={room.id}
                        className={`rounded-xl border p-3.5 ${
                          isMine
                            ? 'border-cyan-400/50 bg-cyan-500/10'
                            : 'border-white/10 bg-[#12182B]/70'
                        }`}
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-100">{room.name}</span>
                          <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {members.length}
                          </span>
                        </div>
                        <ul className="mt-2 space-y-1 text-xs text-slate-300">
                          {members.length === 0 ? (
                            <li className="text-slate-500">Empty</li>
                          ) : (
                            members.map((m) => (
                              <li key={m.userId}>
                                {m.displayName}
                                {m.userId === currentUserId ? ' (You)' : ''}
                              </li>
                            ))
                          )}
                        </ul>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
