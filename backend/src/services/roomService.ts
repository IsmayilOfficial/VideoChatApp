import crypto from 'crypto';
import { MAX_CHAT_ATTACHMENT_BYTES } from '../middleware/validation';
import {
  ChatAttachment,
  ChatMessage,
  MediaState,
  Room,
  RoomParticipant,
  RoomPoll,
  RoomPublicSummary,
  TranscriptEntry,
  WaitingGuest,
} from '../types/signaling';
import { hashRoomPasscode, sanitizeDisplayName, verifyRoomPasscode } from './tokenService';

const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const MAX_ROOM_MESSAGES = 200;
const MAX_ROOM_POLLS = 30;
const MAX_ROOM_TRANSCRIPTS = 500;

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(9);
  let code = '';
  for (let i = 0; i < 9; i++) {
    if (i === 3 || i === 6) code += '-';
    code += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return code;
}

export class RoomService {
  private rooms = new Map<string, Room>();

  createRoom(options: {
    hostId: string;
    title?: string;
    waitingRoomEnabled?: boolean;
    passcode?: string;
    customRoomId?: string;
  }): Room {
    let id = options.customRoomId?.toLowerCase().trim() || generateRoomCode();
    while (this.rooms.has(id) && !options.customRoomId) {
      id = generateRoomCode();
    }

    const existing = this.rooms.get(id);
    if (existing) {
      if (existing.hostId === options.hostId) {
        return existing;
      }
      id = generateRoomCode();
      while (this.rooms.has(id)) {
        id = generateRoomCode();
      }
    }

    const cleanTitle = options.title ? sanitizeDisplayName(options.title) : '';
    const room: Room = {
      id,
      title: cleanTitle || `Nexora Room ${id.toUpperCase()}`,
      hostId: options.hostId,
      waitingRoomEnabled: Boolean(options.waitingRoomEnabled),
      passcodeHash: options.passcode ? hashRoomPasscode(options.passcode) : null,
      locked: false,
      createdAt: Date.now(),
      participants: new Map(),
      waiting: new Map(),
      messages: [],
      polls: [],
      transcript: [],
    };

    this.rooms.set(id, room);
    return room;
  }

  getRoom(roomId: string): Room | undefined {
    return this.rooms.get(roomId.toLowerCase().trim());
  }

  getPublicSummary(roomId: string): RoomPublicSummary | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    return {
      id: room.id,
      title: room.title,
      waitingRoomEnabled: room.waitingRoomEnabled,
      requiresPasscode: Boolean(room.passcodeHash),
      locked: room.locked,
      participantCount: room.participants.size,
      active: true,
      createdAt: room.createdAt,
    };
  }

  verifyAccess(roomId: string, passcode?: string): { ok: boolean; reason?: string } {
    const room = this.getRoom(roomId);
    if (!room) {
      return { ok: false, reason: 'Meeting room not found or has ended.' };
    }
    if (room.locked) {
      return { ok: false, reason: 'This meeting room is currently locked by the host.' };
    }
    if (room.passcodeHash) {
      if (!passcode || !verifyRoomPasscode(passcode, room.passcodeHash)) {
        return { ok: false, reason: 'Invalid room passcode.' };
      }
    }
    return { ok: true };
  }

  joinRoom(params: {
    roomId: string;
    userId: string;
    socketId: string;
    displayName: string;
    passcode?: string;
    mediaState?: MediaState;
  }):
    | { status: 'joined'; room: Room; participant: RoomParticipant }
    | { status: 'waiting'; room: Room; guest: WaitingGuest }
    | { status: 'error'; message: string } {
    const room = this.getRoom(params.roomId);
    if (!room) {
      return { status: 'error', message: 'Meeting room not found or has ended.' };
    }

    const isHost = room.hostId === params.userId;

    // Already in room (e.g., reconnect/refresh socket)
    const existingParticipant = room.participants.get(params.userId);
    if (existingParticipant) {
      existingParticipant.socketId = params.socketId;
      existingParticipant.displayName = sanitizeDisplayName(params.displayName) || existingParticipant.displayName;
      if (params.mediaState) {
        existingParticipant.mediaState = params.mediaState;
      }
      return { status: 'joined', room, participant: existingParticipant };
    }

    if (!isHost && room.locked) {
      return { status: 'error', message: 'This meeting room is locked by the host.' };
    }

    if (!isHost && room.passcodeHash) {
      if (!params.passcode || !verifyRoomPasscode(params.passcode, room.passcodeHash)) {
        return { status: 'error', message: 'Incorrect room passcode.' };
      }
    }

    const cleanName = sanitizeDisplayName(params.displayName) || 'Participant';

    if (!isHost && room.waitingRoomEnabled && room.participants.size > 0) {
      const guest: WaitingGuest = {
        userId: params.userId,
        socketId: params.socketId,
        displayName: cleanName,
        requestedAt: Date.now(),
      };
      room.waiting.set(params.userId, guest);
      return { status: 'waiting', room, guest };
    }

    const participant: RoomParticipant = {
      userId: params.userId,
      socketId: params.socketId,
      displayName: cleanName,
      isHost,
      joinedAt: Date.now(),
      mediaState: params.mediaState ?? {
        audioEnabled: true,
        videoEnabled: true,
        screenSharing: false,
      },
      handRaised: false,
    };
    room.participants.set(params.userId, participant);
    return { status: 'joined', room, participant };
  }

  admitWaitingGuest(roomId: string, hostId: string, guestUserId: string): {
    room: Room;
    participant: RoomParticipant;
  } | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    const guest = room.waiting.get(guestUserId);
    if (!guest) return null;

    room.waiting.delete(guestUserId);
    const participant: RoomParticipant = {
      userId: guest.userId,
      socketId: guest.socketId,
      displayName: guest.displayName,
      isHost: false,
      joinedAt: Date.now(),
      mediaState: {
        audioEnabled: true,
        videoEnabled: true,
        screenSharing: false,
      },
      handRaised: false,
    };
    room.participants.set(guest.userId, participant);
    return { room, participant };
  }

  denyWaitingGuest(roomId: string, hostId: string, guestUserId: string): WaitingGuest | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    const guest = room.waiting.get(guestUserId);
    if (!guest) return null;
    room.waiting.delete(guestUserId);
    return guest;
  }

  kickParticipant(roomId: string, hostId: string, targetUserId: string): RoomParticipant | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId || targetUserId === hostId) return null;
    const target = room.participants.get(targetUserId);
    if (!target) return null;
    room.participants.delete(targetUserId);
    return target;
  }

  setRoomLock(roomId: string, hostId: string, locked: boolean): Room | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    room.locked = locked;
    return room;
  }

  updateMediaState(roomId: string, userId: string, mediaState: MediaState): RoomParticipant | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(userId);
    if (!participant) return null;
    participant.mediaState = mediaState;
    return participant;
  }

  setHandRaised(roomId: string, userId: string, raised: boolean): RoomParticipant | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(userId);
    if (!participant) return null;
    participant.handRaised = raised;
    return participant;
  }

  muteAllParticipants(roomId: string, hostId: string): string[] | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    const mutedIds: string[] = [];
    for (const participant of room.participants.values()) {
      if (participant.userId === hostId) continue;
      participant.mediaState = {
        ...participant.mediaState,
        audioEnabled: false,
      };
      mutedIds.push(participant.userId);
    }
    return mutedIds;
  }

  lowerAllHands(roomId: string, hostId: string): string[] | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    const loweredIds: string[] = [];
    for (const participant of room.participants.values()) {
      if (participant.handRaised) {
        participant.handRaised = false;
        loweredIds.push(participant.userId);
      }
    }
    return loweredIds;
  }

  isUserInAnyRoom(userId: string): boolean {
    for (const room of this.rooms.values()) {
      if (room.participants.has(userId)) {
        return true;
      }
    }
    return false;
  }

  getParticipant(roomId: string, userId: string): RoomParticipant | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    return room.participants.get(userId) || null;
  }

  addChatMessage(
    roomId: string,
    senderId: string,
    text: string,
    attachmentInput?: Omit<ChatAttachment, 'id'>
  ): ChatMessage | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(senderId);
    if (!participant) return null;

    const cleanText = text
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 1000);

    let attachment: ChatAttachment | undefined;
    if (attachmentInput) {
      const byteLength = Buffer.from(attachmentInput.dataBase64, 'base64').byteLength;
      if (byteLength <= 0 || byteLength > MAX_CHAT_ATTACHMENT_BYTES) {
        return null;
      }
      const safeName = attachmentInput.name
        .replace(/[/\\<>:"|?*\u0000-\u001F\u007F]/g, '_')
        .trim()
        .slice(0, 120);
      if (!safeName) return null;

      attachment = {
        id: crypto.randomUUID(),
        name: safeName,
        mimeType: attachmentInput.mimeType,
        size: byteLength,
        dataBase64: attachmentInput.dataBase64,
      };
    }

    if (!cleanText && !attachment) return null;

    const msg: ChatMessage = {
      id: crypto.randomUUID(),
      roomId: room.id,
      senderId: participant.userId,
      senderName: participant.displayName,
      text: cleanText,
      ...(attachment ? { attachment } : {}),
      timestamp: Date.now(),
    };
    room.messages.push(msg);
    if (room.messages.length > MAX_ROOM_MESSAGES) {
      room.messages.shift();
    }
    return msg;
  }

  createPoll(
    roomId: string,
    creatorId: string,
    question: string,
    optionTexts: string[],
    allowMultiple = false
  ): RoomPoll | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(creatorId);
    if (!participant) return null;

    const cleanQuestion = question
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 200);
    if (!cleanQuestion) return null;

    const cleanOptions = optionTexts
      .map((opt) =>
        opt
          .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
          .trim()
          .slice(0, 80)
      )
      .filter(Boolean);
    if (cleanOptions.length < 2) return null;

    const poll: RoomPoll = {
      id: crypto.randomUUID(),
      roomId: room.id,
      question: cleanQuestion,
      options: cleanOptions.slice(0, 6).map((optText, idx) => ({
        id: `opt-${idx}`,
        text: optText,
        voterIds: [],
      })),
      allowMultiple: Boolean(allowMultiple),
      createdBy: participant.userId,
      createdByName: participant.displayName,
      createdAt: Date.now(),
      closed: false,
    };

    room.polls.push(poll);
    if (room.polls.length > MAX_ROOM_POLLS) {
      room.polls.shift();
    }
    return poll;
  }

  votePoll(roomId: string, userId: string, pollId: string, optionId: string): RoomPoll | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (!room.participants.has(userId)) return null;

    const poll = room.polls.find((p) => p.id === pollId);
    if (!poll || poll.closed) return null;

    const targetOption = poll.options.find((opt) => opt.id === optionId);
    if (!targetOption) return null;

    const alreadySelected = targetOption.voterIds.includes(userId);
    if (!poll.allowMultiple) {
      for (const opt of poll.options) {
        opt.voterIds = opt.voterIds.filter((id) => id !== userId);
      }
      if (!alreadySelected) {
        targetOption.voterIds.push(userId);
      }
    } else {
      if (alreadySelected) {
        targetOption.voterIds = targetOption.voterIds.filter((id) => id !== userId);
      } else {
        targetOption.voterIds.push(userId);
      }
    }

    return poll;
  }

  closePoll(roomId: string, actorId: string, pollId: string): RoomPoll | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (!room.participants.has(actorId)) return null;

    const poll = room.polls.find((p) => p.id === pollId);
    if (!poll) return null;
    if (poll.createdBy !== actorId && room.hostId !== actorId) return null;

    poll.closed = true;
    return poll;
  }

  addTranscriptEntry(
    roomId: string,
    senderId: string,
    text: string,
    isFinal: boolean,
    language?: string
  ): TranscriptEntry | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(senderId);
    if (!participant) return null;

    const cleanText = text
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
      .trim()
      .slice(0, 1000);
    if (!cleanText) return null;

    const cleanLang = language
      ? language.replace(/[^a-zA-Z0-9-]/g, '').slice(0, 16)
      : undefined;

    const entry: TranscriptEntry = {
      id: crypto.randomUUID(),
      roomId: room.id,
      senderId: participant.userId,
      senderName: participant.displayName,
      text: cleanText,
      isFinal,
      language: cleanLang || undefined,
      timestamp: Date.now(),
    };

    if (isFinal) {
      room.transcript.push(entry);
      if (room.transcript.length > MAX_ROOM_TRANSCRIPTS) {
        room.transcript.shift();
      }
    }
    return entry;
  }

  leaveRoom(roomId: string, userId: string): {
    room: Room | null;
    removedParticipant: RoomParticipant | null;
    removedWaiting: WaitingGuest | null;
    newHostId: string | null;
    roomDeleted: boolean;
  } {
    const room = this.getRoom(roomId);
    if (!room) {
      return {
        room: null,
        removedParticipant: null,
        removedWaiting: null,
        newHostId: null,
        roomDeleted: false,
      };
    }

    const removedParticipant = room.participants.get(userId) || null;
    const removedWaiting = room.waiting.get(userId) || null;

    room.participants.delete(userId);
    room.waiting.delete(userId);

    let newHostId: string | null = null;
    if (room.hostId === userId && room.participants.size > 0) {
      const nextParticipant = room.participants.values().next().value as RoomParticipant;
      nextParticipant.isHost = true;
      room.hostId = nextParticipant.userId;
      newHostId = nextParticipant.userId;
    }

    let roomDeleted = false;
    if (room.participants.size === 0 && room.waiting.size === 0) {
      this.rooms.delete(room.id);
      roomDeleted = true;
    }

    return { room, removedParticipant, removedWaiting, newHostId, roomDeleted };
  }

  removeUserFromAllRooms(userId: string): Array<{
    roomId: string;
    room: Room | null;
    removedParticipant: RoomParticipant | null;
    removedWaiting: WaitingGuest | null;
    newHostId: string | null;
    roomDeleted: boolean;
  }> {
    const results: Array<{
      roomId: string;
      room: Room | null;
      removedParticipant: RoomParticipant | null;
      removedWaiting: WaitingGuest | null;
      newHostId: string | null;
      roomDeleted: boolean;
    }> = [];

    for (const roomId of Array.from(this.rooms.keys())) {
      const room = this.rooms.get(roomId);
      if (!room) continue;
      if (room.participants.has(userId) || room.waiting.has(userId)) {
        const res = this.leaveRoom(roomId, userId);
        results.push({ roomId, ...res });
      }
    }

    return results;
  }

  endMeetingForAll(roomId: string, hostId: string): Room | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;
    this.rooms.delete(room.id);
    return room;
  }

  areUsersInSameRoom(roomId: string, userA: string, userB: string): boolean {
    const room = this.getRoom(roomId);
    if (!room) return false;
    return room.participants.has(userA) && room.participants.has(userB);
  }

  serializeParticipants(room: Room): RoomParticipant[] {
    return Array.from(room.participants.values());
  }

  serializeWaiting(room: Room): WaitingGuest[] {
    return Array.from(room.waiting.values());
  }
}

export const roomService = new RoomService();
