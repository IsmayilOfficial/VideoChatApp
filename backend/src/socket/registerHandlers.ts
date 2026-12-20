import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import {
  callIdSchema,
  callInitiateSchema,
  callTranscriptSchema,
  chatSendSchema,
  presenceSubscribeSchema,
  roomBreakoutBroadcastSchema,
  roomBreakoutConfigureSchema,
  roomBreakoutMoveSchema,
  roomBreakoutToggleSchema,
  roomHandSchema,
  roomHostActionSchema,
  roomIdParamSchema,
  roomJoinSchema,
  roomLockSchema,
  roomMediaUpdateSchema,
  roomModerationSchema,
  roomPollCloseSchema,
  roomPollCreateSchema,
  roomPollVoteSchema,
  roomProfileUpdateSchema,
  roomReactionSchema,
  roomTranscriptSchema,
  roomWhiteboardAddSchema,
  roomWhiteboardClearSchema,
  roomWhiteboardDeleteSchema,
  roomWhiteboardUpdateSchema,
  webrtcIceSchema,
  webrtcSdpSchema,
} from '../middleware/validation';
import { callService } from '../services/callService';
import { roomService } from '../services/roomService';
import { verifySessionToken } from '../services/tokenService';

interface AuthenticatedSocket extends Socket {
  data: {
    userId: string;
    displayName: string;
    rateEvents: number[];
    watchedUserIds: Set<string>;
  };
}

const SOCKET_RATE_WINDOW_MS = 10_000;
const SOCKET_RATE_MAX_EVENTS = 120;

export function registerSocketHandlers(io: Server): void {
  const userSockets = new Map<string, Set<string>>();
  const userDisplayNames = new Map<string, string>();
  const watchersByTarget = new Map<string, Set<string>>();

  const addSocketForUser = (userId: string, socketId: string, displayName: string) => {
    let set = userSockets.get(userId);
    if (!set) {
      set = new Set();
      userSockets.set(userId, set);
    }
    set.add(socketId);
    userDisplayNames.set(userId, displayName);
  };

  const removeSocketForUser = (userId: string, socketId: string): boolean => {
    const set = userSockets.get(userId);
    if (!set) return true;
    set.delete(socketId);
    if (set.size === 0) {
      userSockets.delete(userId);
      return true;
    }
    return false;
  };

  const clearSocketWatchers = (socket: AuthenticatedSocket) => {
    if (!socket.data.watchedUserIds) return;
    for (const targetId of socket.data.watchedUserIds) {
      const set = watchersByTarget.get(targetId);
      if (set) {
        set.delete(socket.id);
        if (set.size === 0) {
          watchersByTarget.delete(targetId);
        }
      }
    }
    socket.data.watchedUserIds.clear();
  };

  const computePresence = (
    targetUserId: string
  ): { status: 'online' | 'in_call' | 'offline'; displayName?: string } => {
    const online = userSockets.has(targetUserId);
    if (!online) {
      return { status: 'offline' };
    }
    const busy =
      callService.isUserBusy(targetUserId) || roomService.isUserInAnyRoom(targetUserId);
    return {
      status: busy ? 'in_call' : 'online',
      displayName: userDisplayNames.get(targetUserId),
    };
  };

  const notifyPresenceWatchers = (targetUserId: string) => {
    const watchers = watchersByTarget.get(targetUserId);
    if (!watchers || watchers.size === 0) return;
    const state = computePresence(targetUserId);
    for (const sid of watchers) {
      io.to(sid).emit('presence:update', {
        userId: targetUserId,
        status: state.status,
        displayName: state.displayName,
      });
    }
  };

  const emitToUser = (userId: string, event: string, payload: unknown) => {
    const sockets = userSockets.get(userId);
    if (!sockets) return;
    for (const sid of sockets) {
      io.to(sid).emit(event, payload);
    }
  };

  const checkRateLimit = (socket: AuthenticatedSocket): boolean => {
    const now = Date.now();
    const recent = socket.data.rateEvents.filter((ts) => now - ts < SOCKET_RATE_WINDOW_MS);
    recent.push(now);
    socket.data.rateEvents = recent;
    return recent.length <= SOCKET_RATE_MAX_EVENTS;
  };

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (typeof token !== 'string') {
      next(new Error('Unauthorized: missing session token'));
      return;
    }
    const session = verifySessionToken(token);
    if (!session) {
      next(new Error('Unauthorized: invalid or expired session token'));
      return;
    }

    socket.data.userId = session.userId;
    socket.data.displayName = session.displayName;
    socket.data.rateEvents = [];
    socket.data.watchedUserIds = new Set();
    next();
  });

  io.on('connection', (rawSocket: Socket) => {
    const socket = rawSocket as AuthenticatedSocket;
    const { userId, displayName } = socket.data;

    addSocketForUser(userId, socket.id, displayName);
    notifyPresenceWatchers(userId);

    socket.emit('session:ready', {
      userId,
      displayName,
    });

    // Live Contact Presence Subscription
    socket.on('presence:subscribe', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = presenceSubscribeSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid presence subscription list.' });
        return;
      }

      clearSocketWatchers(socket);
      const statuses: Record<
        string,
        { status: 'online' | 'in_call' | 'offline'; displayName?: string }
      > = {};

      for (const targetId of parsed.data.userIds) {
        socket.data.watchedUserIds.add(targetId);
        let set = watchersByTarget.get(targetId);
        if (!set) {
          set = new Set();
          watchersByTarget.set(targetId, set);
        }
        set.add(socket.id);
        statuses[targetId] = computePresence(targetId);
      }

      ack?.({ ok: true, statuses });
    });

    // Direct 1:1 Call Signaling
    socket.on('call:initiate', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded. Slow down.' });
        return;
      }

      const parsed = callInitiateSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid NEXORA ID format.' });
        return;
      }

      const { targetUserId, avatar, statusBadge } = parsed.data;
      if (!userSockets.has(targetUserId)) {
        ack?.({ ok: false, code: 'offline', error: 'Recipient is currently offline or unreachable.' });
        return;
      }

      const result = callService.initiateCall({
        callerId: userId,
        callerName: displayName,
        callerAvatar: avatar,
        callerStatusBadge: statusBadge,
        calleeId: targetUserId,
        calleeName: targetUserId,
        onTimeout: (record) => {
          emitToUser(record.callerId, 'call:timeout', { callId: record.callId });
          emitToUser(record.calleeId, 'call:timeout', { callId: record.callId });
          notifyPresenceWatchers(record.callerId);
          notifyPresenceWatchers(record.calleeId);
        },
      });

      if (!result.ok) {
        if (result.code === 'callee_busy') {
          emitToUser(targetUserId, 'call:missed', {
            fromUserId: userId,
            fromName: displayName,
            timestamp: Date.now(),
          });
        }
        ack?.({ ok: false, code: result.code, error: result.message });
        return;
      }

      emitToUser(targetUserId, 'call:incoming', {
        callId: result.record.callId,
        fromUserId: userId,
        fromName: displayName,
        fromAvatar: avatar,
        fromStatusBadge: statusBadge,
        createdAt: result.record.createdAt,
      });
      notifyPresenceWatchers(userId);
      notifyPresenceWatchers(targetUserId);

      ack?.({
        ok: true,
        callId: result.record.callId,
        targetUserId,
      });
    });

    socket.on('call:accept', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) return;
      const parsed = callIdSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid call ID.' });
        return;
      }

      const result = callService.acceptCall(parsed.data.callId, userId);
      if (!result.ok) {
        ack?.({ ok: false, error: result.message });
        return;
      }

      emitToUser(result.record.callerId, 'call:accepted', {
        callId: result.record.callId,
        byUserId: userId,
        byName: displayName,
        byAvatar: parsed.data.avatar,
        byStatusBadge: parsed.data.statusBadge,
      });
      notifyPresenceWatchers(result.record.callerId);
      notifyPresenceWatchers(result.record.calleeId);

      ack?.({ ok: true, callId: result.record.callId });
    });

    socket.on('call:reject', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = callIdSchema.safeParse(payload);
      if (!parsed.success) return;

      const record = callService.rejectCall(parsed.data.callId, userId);
      if (!record) return;

      emitToUser(record.callerId, 'call:rejected', {
        callId: record.callId,
        byUserId: userId,
      });
      notifyPresenceWatchers(record.callerId);
      notifyPresenceWatchers(record.calleeId);
    });

    socket.on('call:cancel', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = callIdSchema.safeParse(payload);
      if (!parsed.success) return;

      const record = callService.cancelCall(parsed.data.callId, userId);
      if (!record) return;

      emitToUser(record.calleeId, 'call:cancelled', {
        callId: record.callId,
        byUserId: userId,
      });
      notifyPresenceWatchers(record.callerId);
      notifyPresenceWatchers(record.calleeId);
    });

    socket.on('call:end', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = callIdSchema.safeParse(payload);
      if (!parsed.success) return;

      const record = callService.endCall(parsed.data.callId, userId);
      if (!record) return;

      const peerId = record.callerId === userId ? record.calleeId : record.callerId;
      emitToUser(peerId, 'call:ended', {
        callId: record.callId,
        byUserId: userId,
      });
      notifyPresenceWatchers(record.callerId);
      notifyPresenceWatchers(record.calleeId);
    });

    // Authorized WebRTC Offer / Answer / ICE Relay
    socket.on('webrtc:offer', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = webrtcSdpSchema.safeParse(payload);
      if (!parsed.success) return;

      const { targetUserId, callId, roomId, sdp } = parsed.data;
      const authorized =
        (callId && callService.canRelayCallSignal(callId, userId, targetUserId)) ||
        (roomId && roomService.areUsersInSameRoom(roomId, userId, targetUserId));

      if (!authorized) return;

      emitToUser(targetUserId, 'webrtc:offer', {
        fromUserId: userId,
        fromName: displayName,
        callId,
        roomId,
        sdp,
      });
    });

    socket.on('webrtc:answer', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = webrtcSdpSchema.safeParse(payload);
      if (!parsed.success) return;

      const { targetUserId, callId, roomId, sdp } = parsed.data;
      const authorized =
        (callId && callService.canRelayCallSignal(callId, userId, targetUserId)) ||
        (roomId && roomService.areUsersInSameRoom(roomId, userId, targetUserId));

      if (!authorized) return;

      emitToUser(targetUserId, 'webrtc:answer', {
        fromUserId: userId,
        callId,
        roomId,
        sdp,
      });
    });

    socket.on('webrtc:ice-candidate', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = webrtcIceSchema.safeParse(payload);
      if (!parsed.success) return;

      const { targetUserId, callId, roomId, candidate } = parsed.data;
      const authorized =
        (callId && callService.canRelayCallSignal(callId, userId, targetUserId)) ||
        (roomId && roomService.areUsersInSameRoom(roomId, userId, targetUserId));

      if (!authorized) return;

      emitToUser(targetUserId, 'webrtc:ice-candidate', {
        fromUserId: userId,
        callId,
        roomId,
        candidate,
      });
    });

    // Meeting Rooms
    socket.on('room:join', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }

      const parsed = roomJoinSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid room join request.' });
        return;
      }

      const result = roomService.joinRoom({
        roomId: parsed.data.roomId,
        userId,
        socketId: socket.id,
        displayName,
        passcode: parsed.data.passcode,
        mediaState: parsed.data.mediaState,
        avatar: parsed.data.avatar,
        statusBadge: parsed.data.statusBadge,
      });

      if (result.status === 'error') {
        ack?.({ ok: false, error: result.message });
        return;
      }

      if (result.status === 'waiting') {
        socket.join(`waiting:${result.room.id}`);
        emitToUser(result.room.hostId, 'room:waiting-updated', {
          roomId: result.room.id,
          waiting: roomService.serializeWaiting(result.room),
        });
        ack?.({
          ok: true,
          status: 'waiting',
          room: roomService.getPublicSummary(result.room.id),
        });
        return;
      }

      const { room, participant } = result;
      socket.leave(`waiting:${room.id}`);
      socket.join(`room:${room.id}`);
      notifyPresenceWatchers(userId);

      socket.to(`room:${room.id}`).emit('room:participant-joined', {
        roomId: room.id,
        participant,
      });

      ack?.({
        ok: true,
        status: 'joined',
        room: roomService.getPublicSummary(room.id),
        hostId: room.hostId,
        participants: roomService.serializeParticipants(room),
        waiting: participant.isHost ? roomService.serializeWaiting(room) : [],
        messages: room.messages,
        polls: room.polls,
        transcript: room.transcript,
        whiteboard: room.whiteboard,
        breakoutOpen: room.breakoutOpen,
        breakoutRooms: room.breakoutRooms,
      });
    });

    socket.on('room:admit', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomHostActionSchema.safeParse(payload);
      if (!parsed.success) return;

      const admitted = roomService.admitWaitingGuest(
        parsed.data.roomId,
        userId,
        parsed.data.targetUserId
      );
      if (!admitted) return;

      const { room, participant } = admitted;
      const guestSocket = io.sockets.sockets.get(participant.socketId);
      if (guestSocket) {
        guestSocket.leave(`waiting:${room.id}`);
        guestSocket.join(`room:${room.id}`);
      }

      emitToUser(participant.userId, 'room:admitted', {
        roomId: room.id,
        room: roomService.getPublicSummary(room.id),
        hostId: room.hostId,
        participants: roomService.serializeParticipants(room),
        messages: room.messages,
        polls: room.polls,
        transcript: room.transcript,
        whiteboard: room.whiteboard,
        breakoutOpen: room.breakoutOpen,
        breakoutRooms: room.breakoutRooms,
      });

      socket.to(`room:${room.id}`).emit('room:participant-joined', {
        roomId: room.id,
        participant,
      });

      emitToUser(room.hostId, 'room:waiting-updated', {
        roomId: room.id,
        waiting: roomService.serializeWaiting(room),
      });
      notifyPresenceWatchers(participant.userId);
    });

    socket.on('room:deny-waiting', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomHostActionSchema.safeParse(payload);
      if (!parsed.success) return;

      const denied = roomService.denyWaitingGuest(
        parsed.data.roomId,
        userId,
        parsed.data.targetUserId
      );
      if (!denied) return;

      emitToUser(denied.userId, 'room:denied', {
        roomId: parsed.data.roomId,
        reason: 'The host declined your request to join this meeting.',
      });

      const room = roomService.getRoom(parsed.data.roomId);
      if (room) {
        emitToUser(room.hostId, 'room:waiting-updated', {
          roomId: room.id,
          waiting: roomService.serializeWaiting(room),
        });
      }
    });

    socket.on('room:kick', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomHostActionSchema.safeParse(payload);
      if (!parsed.success) return;

      const kicked = roomService.kickParticipant(
        parsed.data.roomId,
        userId,
        parsed.data.targetUserId
      );
      if (!kicked) return;

      const targetSocket = io.sockets.sockets.get(kicked.socketId);
      targetSocket?.leave(`room:${parsed.data.roomId}`);

      emitToUser(kicked.userId, 'room:kicked', {
        roomId: parsed.data.roomId,
        reason: 'You were removed from the meeting by the host.',
      });

      io.to(`room:${parsed.data.roomId}`).emit('room:participant-left', {
        roomId: parsed.data.roomId,
        userId: kicked.userId,
      });
      notifyPresenceWatchers(kicked.userId);
    });

    socket.on('room:lock', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomLockSchema.safeParse(payload);
      if (!parsed.success) return;

      const room = roomService.setRoomLock(parsed.data.roomId, userId, parsed.data.locked);
      if (!room) return;

      io.to(`room:${room.id}`).emit('room:lock-changed', {
        roomId: room.id,
        locked: room.locked,
      });
    });

    socket.on('room:media-state', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomMediaUpdateSchema.safeParse(payload);
      if (!parsed.success) return;

      const updated = roomService.updateMediaState(
        parsed.data.roomId,
        userId,
        parsed.data.mediaState
      );
      if (!updated) return;

      socket.to(`room:${parsed.data.roomId}`).emit('room:participant-media', {
        roomId: parsed.data.roomId,
        userId,
        mediaState: updated.mediaState,
      });
    });

    socket.on('room:profile-update', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomProfileUpdateSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid avatar or status badge update.' });
        return;
      }

      const updated = roomService.updateParticipantProfile(parsed.data.roomId, userId, {
        avatar: parsed.data.avatar,
        statusBadge: parsed.data.statusBadge,
      });
      if (!updated) {
        ack?.({ ok: false, error: 'You must be an active participant in this room.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:participant-profile', {
        roomId: parsed.data.roomId,
        userId,
        avatar: updated.avatar,
        statusBadge: updated.statusBadge,
      });
      ack?.({ ok: true, avatar: updated.avatar, statusBadge: updated.statusBadge });
    });

    socket.on('room:hand', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomHandSchema.safeParse(payload);
      if (!parsed.success) return;

      const updated = roomService.setHandRaised(
        parsed.data.roomId,
        userId,
        parsed.data.raised
      );
      if (!updated) return;

      io.to(`room:${parsed.data.roomId}`).emit('room:hand-updated', {
        roomId: parsed.data.roomId,
        userId,
        raised: Boolean(updated.handRaised),
      });
    });

    socket.on('room:reaction', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomReactionSchema.safeParse(payload);
      if (!parsed.success) return;

      const participant = roomService.getParticipant(parsed.data.roomId, userId);
      if (!participant) return;

      io.to(`room:${parsed.data.roomId}`).emit('room:reaction', {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        roomId: parsed.data.roomId,
        senderId: participant.userId,
        senderName: participant.displayName,
        emoji: parsed.data.emoji,
        timestamp: Date.now(),
      });
    });

    socket.on('room:mute-all', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomModerationSchema.safeParse(payload);
      if (!parsed.success) return;

      const mutedIds = roomService.muteAllParticipants(parsed.data.roomId, userId);
      if (!mutedIds) return;

      io.to(`room:${parsed.data.roomId}`).emit('room:muted-all', {
        roomId: parsed.data.roomId,
        byHostId: userId,
        mutedUserIds: mutedIds,
      });
    });

    socket.on('room:lower-all-hands', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomModerationSchema.safeParse(payload);
      if (!parsed.success) return;

      const loweredIds = roomService.lowerAllHands(parsed.data.roomId, userId);
      if (!loweredIds) return;

      io.to(`room:${parsed.data.roomId}`).emit('room:all-hands-lowered', {
        roomId: parsed.data.roomId,
        byHostId: userId,
        loweredUserIds: loweredIds,
      });
    });

    socket.on('room:leave', (payload) => {
      const parsedId = roomIdParamSchema.safeParse(payload?.roomId);
      if (!parsedId.success) return;

      const res = roomService.leaveRoom(parsedId.data, userId);
      socket.leave(`room:${parsedId.data}`);
      socket.leave(`waiting:${parsedId.data}`);

      if (res.removedParticipant) {
        io.to(`room:${parsedId.data}`).emit('room:participant-left', {
          roomId: parsedId.data,
          userId,
        });
        notifyPresenceWatchers(userId);
      }

      if (res.removedWaiting && res.room) {
        emitToUser(res.room.hostId, 'room:waiting-updated', {
          roomId: parsedId.data,
          waiting: roomService.serializeWaiting(res.room),
        });
      }

      if (res.newHostId) {
        io.to(`room:${parsedId.data}`).emit('room:host-changed', {
          roomId: parsedId.data,
          hostId: res.newHostId,
        });
      }
    });

    socket.on('room:end-all', (payload) => {
      const parsedId = roomIdParamSchema.safeParse(payload?.roomId);
      if (!parsedId.success) return;

      const existing = roomService.getRoom(parsedId.data);
      const participantIds = existing ? Array.from(existing.participants.keys()) : [];

      const endedRoom = roomService.endMeetingForAll(parsedId.data, userId);
      if (!endedRoom) return;

      io.to(`room:${endedRoom.id}`).emit('room:ended', {
        roomId: endedRoom.id,
        reason: 'Meeting ended by the host.',
      });
      io.to(`waiting:${endedRoom.id}`).emit('room:ended', {
        roomId: endedRoom.id,
        reason: 'Meeting ended by the host.',
      });
      io.in(`room:${endedRoom.id}`).socketsLeave(`room:${endedRoom.id}`);
      io.in(`waiting:${endedRoom.id}`).socketsLeave(`waiting:${endedRoom.id}`);

      for (const pid of participantIds) {
        notifyPresenceWatchers(pid);
      }
    });

    // Live Room Chat & Attachments
    socket.on('chat:send', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }

      const parsed = chatSendSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid chat message or attachment.' });
        return;
      }

      const message = roomService.addChatMessage(
        parsed.data.roomId,
        userId,
        parsed.data.text,
        parsed.data.attachment
      );
      if (!message) {
        ack?.({ ok: false, error: 'You must be an active participant in this room to chat.' });
        return;
      }

      const room = roomService.getRoom(parsed.data.roomId);
      if (room?.breakoutOpen) {
        const sender = room.participants.get(userId);
        const senderScope = sender?.breakoutRoomId || null;
        for (const peer of room.participants.values()) {
          if ((peer.breakoutRoomId || null) === senderScope) {
            emitToUser(peer.userId, 'chat:message', message);
          }
        }
      } else {
        io.to(`room:${parsed.data.roomId}`).emit('chat:message', message);
      }
      ack?.({ ok: true, message });
    });

    // Live Room Polls
    socket.on('room:poll-create', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomPollCreateSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid poll details.' });
        return;
      }

      const poll = roomService.createPoll(
        parsed.data.roomId,
        userId,
        parsed.data.question,
        parsed.data.options,
        parsed.data.allowMultiple
      );
      if (!poll) {
        ack?.({ ok: false, error: 'Must be an active room participant to create a poll.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:poll-created', poll);
      ack?.({ ok: true, poll });
    });

    socket.on('room:poll-vote', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomPollVoteSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid poll vote.' });
        return;
      }

      const poll = roomService.votePoll(
        parsed.data.roomId,
        userId,
        parsed.data.pollId,
        parsed.data.optionId
      );
      if (!poll) {
        ack?.({ ok: false, error: 'Poll is closed or unavailable.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:poll-updated', poll);
      ack?.({ ok: true, poll });
    });

    socket.on('room:poll-close', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomPollCloseSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid poll close request.' });
        return;
      }

      const poll = roomService.closePoll(parsed.data.roomId, userId, parsed.data.pollId);
      if (!poll) {
        ack?.({ ok: false, error: 'Only the poll creator or room host can close this poll.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:poll-closed', poll);
      ack?.({ ok: true, poll });
    });

    // Collaborative Room Whiteboard
    socket.on('room:whiteboard-add', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomWhiteboardAddSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid whiteboard element.' });
        return;
      }

      const element = roomService.addWhiteboardElement(
        parsed.data.roomId,
        userId,
        parsed.data.element
      );
      if (!element) {
        ack?.({ ok: false, error: 'Must be an active room participant to draw.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:whiteboard-added', element);
      ack?.({ ok: true, element });
    });

    socket.on('room:whiteboard-update', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomWhiteboardUpdateSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid whiteboard update.' });
        return;
      }

      const element = roomService.updateWhiteboardElement(
        parsed.data.roomId,
        userId,
        parsed.data.elementId,
        parsed.data.patch
      );
      if (!element) {
        ack?.({ ok: false, error: 'Whiteboard element unavailable.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:whiteboard-updated', element);
      ack?.({ ok: true, element });
    });

    socket.on('room:whiteboard-delete', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomWhiteboardDeleteSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid whiteboard delete request.' });
        return;
      }

      const removed = roomService.deleteWhiteboardElement(
        parsed.data.roomId,
        userId,
        parsed.data.elementId
      );
      if (!removed) {
        ack?.({ ok: false, error: 'Whiteboard element not found.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:whiteboard-deleted', {
        roomId: parsed.data.roomId,
        elementId: parsed.data.elementId,
      });
      ack?.({ ok: true, elementId: parsed.data.elementId });
    });

    socket.on('room:whiteboard-clear', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomWhiteboardClearSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid whiteboard clear request.' });
        return;
      }

      const cleared = roomService.clearWhiteboard(parsed.data.roomId, userId);
      if (!cleared) {
        ack?.({ ok: false, error: 'Must be an active room participant to clear the board.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('room:whiteboard-cleared', cleared);
      ack?.({ ok: true, ...cleared });
    });

    // Breakout Rooms
    socket.on('room:breakout-configure', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomBreakoutConfigureSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid breakout rooms configuration.' });
        return;
      }

      const room = roomService.configureBreakoutRooms(parsed.data.roomId, userId, {
        rooms: parsed.data.rooms,
        autoAssign: parsed.data.autoAssign,
      });
      if (!room) {
        ack?.({ ok: false, error: 'Only the host can configure breakout rooms.' });
        return;
      }

      const statePayload = {
        roomId: room.id,
        open: room.breakoutOpen,
        rooms: room.breakoutRooms,
        participants: roomService.serializeParticipants(room),
      };
      io.to(`room:${room.id}`).emit('room:breakout-state', statePayload);
      ack?.({ ok: true, ...statePayload });
    });

    socket.on('room:breakout-toggle', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomBreakoutToggleSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid breakout toggle request.' });
        return;
      }

      const room = roomService.setBreakoutOpen(parsed.data.roomId, userId, parsed.data.open);
      if (!room) {
        ack?.({ ok: false, error: 'Only the host can open or close breakout rooms.' });
        return;
      }

      const statePayload = {
        roomId: room.id,
        open: room.breakoutOpen,
        rooms: room.breakoutRooms,
        participants: roomService.serializeParticipants(room),
      };
      io.to(`room:${room.id}`).emit('room:breakout-state', statePayload);
      ack?.({ ok: true, ...statePayload });
    });

    socket.on('room:breakout-move', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomBreakoutMoveSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid participant move request.' });
        return;
      }

      const room = roomService.moveParticipantBreakout(
        parsed.data.roomId,
        userId,
        parsed.data.targetUserId,
        parsed.data.breakoutRoomId
      );
      if (!room) {
        ack?.({ ok: false, error: 'Unable to move participant.' });
        return;
      }

      const statePayload = {
        roomId: room.id,
        open: room.breakoutOpen,
        rooms: room.breakoutRooms,
        participants: roomService.serializeParticipants(room),
      };
      io.to(`room:${room.id}`).emit('room:breakout-state', statePayload);
      ack?.({ ok: true, ...statePayload });
    });

    socket.on('room:breakout-broadcast', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }
      const parsed = roomBreakoutBroadcastSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Broadcast message must be 1 to 300 characters.' });
        return;
      }

      const room = roomService.getRoom(parsed.data.roomId);
      if (!room || room.hostId !== userId) {
        ack?.({ ok: false, error: 'Only the host can broadcast to breakout rooms.' });
        return;
      }

      const cleanMessage = parsed.data.message
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 300);
      if (!cleanMessage) {
        ack?.({ ok: false, error: 'Broadcast message cannot be empty.' });
        return;
      }

      const broadcastPayload = {
        id: crypto.randomUUID(),
        roomId: room.id,
        senderName: displayName,
        message: cleanMessage,
        timestamp: Date.now(),
      };
      io.to(`room:${room.id}`).emit('room:breakout-broadcast', broadcastPayload);
      ack?.({ ok: true, broadcast: broadcastPayload });
    });

    // Live Speech-to-Text Transcript Relay (Rooms & 1:1 Calls)
    socket.on('room:transcript', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = roomTranscriptSchema.safeParse(payload);
      if (!parsed.success) return;

      const entry = roomService.addTranscriptEntry(
        parsed.data.roomId,
        userId,
        parsed.data.text,
        parsed.data.isFinal,
        parsed.data.language
      );
      if (!entry) return;

      if (entry.isFinal) {
        io.to(`room:${parsed.data.roomId}`).emit('room:transcript', entry);
      } else {
        socket.to(`room:${parsed.data.roomId}`).emit('room:transcript', entry);
      }
    });

    socket.on('call:transcript', (payload) => {
      if (!checkRateLimit(socket)) return;
      const parsed = callTranscriptSchema.safeParse(payload);
      if (!parsed.success) return;

      const { callId, targetUserId, text, isFinal, language } = parsed.data;
      if (!callService.canRelayCallSignal(callId, userId, targetUserId)) return;

      const cleanText = text
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .trim()
        .slice(0, 1000);
      if (!cleanText) return;

      const cleanLang = language
        ? language.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 16)
        : undefined;

      const entry = {
        id: crypto.randomUUID(),
        callId,
        senderId: userId,
        senderName: displayName,
        text: cleanText,
        isFinal,
        language: cleanLang || undefined,
        timestamp: Date.now(),
      };

      emitToUser(targetUserId, 'call:transcript', entry);
    });

    // Clean Scoped Disconnect Handling
    socket.on('disconnect', () => {
      clearSocketWatchers(socket);
      const noRemainingSockets = removeSocketForUser(userId, socket.id);
      if (!noRemainingSockets) return;

      const activeCall = callService.getActiveCallForUser(userId);
      if (activeCall) {
        const ended = callService.endCall(activeCall.callId, userId);
        if (ended) {
          const peerId = ended.callerId === userId ? ended.calleeId : ended.callerId;
          emitToUser(peerId, 'call:ended', {
            callId: ended.callId,
            byUserId: userId,
            reason: 'peer_disconnected',
          });
          notifyPresenceWatchers(peerId);
        }
      }

      const leftRooms = roomService.removeUserFromAllRooms(userId);
      for (const entry of leftRooms) {
        if (entry.removedParticipant) {
          io.to(`room:${entry.roomId}`).emit('room:participant-left', {
            roomId: entry.roomId,
            userId,
          });
        }
        if (entry.removedWaiting && entry.room) {
          emitToUser(entry.room.hostId, 'room:waiting-updated', {
            roomId: entry.roomId,
            waiting: roomService.serializeWaiting(entry.room),
          });
        }
        if (entry.newHostId) {
          io.to(`room:${entry.roomId}`).emit('room:host-changed', {
            roomId: entry.roomId,
            hostId: entry.newHostId,
          });
        }
      }

      notifyPresenceWatchers(userId);
    });
  });
}
