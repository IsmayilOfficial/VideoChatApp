import crypto from 'crypto';
import { Server, Socket } from 'socket.io';
import {
  callIdSchema,
  callInitiateSchema,
  callTranscriptSchema,
  chatSendSchema,
  roomHandSchema,
  roomHostActionSchema,
  roomIdParamSchema,
  roomJoinSchema,
  roomLockSchema,
  roomMediaUpdateSchema,
  roomReactionSchema,
  roomTranscriptSchema,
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
  };
}

const SOCKET_RATE_WINDOW_MS = 10_000;
const SOCKET_RATE_MAX_EVENTS = 120;

export function registerSocketHandlers(io: Server): void {
  const userSockets = new Map<string, Set<string>>();

  const addSocketForUser = (userId: string, socketId: string) => {
    let set = userSockets.get(userId);
    if (!set) {
      set = new Set();
      userSockets.set(userId, set);
    }
    set.add(socketId);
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
    next();
  });

  io.on('connection', (rawSocket: Socket) => {
    const socket = rawSocket as AuthenticatedSocket;
    const { userId, displayName } = socket.data;

    addSocketForUser(userId, socket.id);

    socket.emit('session:ready', {
      userId,
      displayName,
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

      const { targetUserId } = parsed.data;
      if (!userSockets.has(targetUserId)) {
        ack?.({ ok: false, code: 'offline', error: 'Recipient is currently offline or unreachable.' });
        return;
      }

      const result = callService.initiateCall({
        callerId: userId,
        callerName: displayName,
        calleeId: targetUserId,
        calleeName: targetUserId,
        onTimeout: (record) => {
          emitToUser(record.callerId, 'call:timeout', { callId: record.callId });
          emitToUser(record.calleeId, 'call:timeout', { callId: record.callId });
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
        createdAt: result.record.createdAt,
      });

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
      });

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
        transcript: room.transcript,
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
        transcript: room.transcript,
      });

      socket.to(`room:${room.id}`).emit('room:participant-joined', {
        roomId: room.id,
        participant,
      });

      emitToUser(room.hostId, 'room:waiting-updated', {
        roomId: room.id,
        waiting: roomService.serializeWaiting(room),
      });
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
    });

    // Live Room Chat
    socket.on('chat:send', (payload, ack?: (res: unknown) => void) => {
      if (!checkRateLimit(socket)) {
        ack?.({ ok: false, error: 'Rate limit exceeded.' });
        return;
      }

      const parsed = chatSendSchema.safeParse(payload);
      if (!parsed.success) {
        ack?.({ ok: false, error: 'Invalid chat message.' });
        return;
      }

      const message = roomService.addChatMessage(
        parsed.data.roomId,
        userId,
        parsed.data.text
      );
      if (!message) {
        ack?.({ ok: false, error: 'You must be an active participant in this room to chat.' });
        return;
      }

      io.to(`room:${parsed.data.roomId}`).emit('chat:message', message);
      ack?.({ ok: true, message });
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
    });
  });
}
