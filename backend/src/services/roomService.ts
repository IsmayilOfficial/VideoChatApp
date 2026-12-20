import crypto from 'crypto';
import { MAX_CHAT_ATTACHMENT_BYTES } from '../middleware/validation';
import {
  BreakoutRoom,
  ChatAttachment,
  ChatMessage,
  MediaState,
  ParticipantStatusBadge,
  Room,
  RoomParticipant,
  RoomPoll,
  RoomPublicSummary,
  TranscriptEntry,
  UserAvatarConfig,
  WaitingGuest,
  WhiteboardElement,
  WhiteboardPoint,
} from '../types/signaling';
import { hashRoomPasscode, sanitizeDisplayName, verifyRoomPasscode } from './tokenService';

const ROOM_ALPHABET = 'abcdefghjkmnpqrstuvwxyz23456789';
const MAX_ROOM_MESSAGES = 200;
const MAX_ROOM_POLLS = 30;
const MAX_ROOM_TRANSCRIPTS = 500;
const MAX_ROOM_WHITEBOARD_ELEMENTS = 250;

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
      whiteboard: [],
      breakoutOpen: false,
      breakoutRooms: [],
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
    avatar?: UserAvatarConfig;
    statusBadge?: ParticipantStatusBadge;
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
      if (params.avatar !== undefined) {
        existingParticipant.avatar = params.avatar;
      }
      if (params.statusBadge !== undefined) {
        existingParticipant.statusBadge = params.statusBadge;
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
        avatar: params.avatar,
        statusBadge: params.statusBadge,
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
      breakoutRoomId: null,
      avatar: params.avatar,
      statusBadge: params.statusBadge ?? 'active',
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
      breakoutRoomId: null,
      avatar: guest.avatar,
      statusBadge: guest.statusBadge ?? 'active',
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

  updateParticipantProfile(
    roomId: string,
    userId: string,
    profile: { avatar?: UserAvatarConfig; statusBadge?: ParticipantStatusBadge }
  ): RoomParticipant | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(userId);
    if (!participant) return null;
    if (profile.avatar !== undefined) {
      participant.avatar = profile.avatar;
    }
    if (profile.statusBadge !== undefined) {
      participant.statusBadge = profile.statusBadge;
    }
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

  addWhiteboardElement(
    roomId: string,
    authorId: string,
    input:
      | {
          id: string;
          kind: 'pen';
          points: WhiteboardPoint[];
          color: string;
          strokeWidth: number;
        }
      | {
          id: string;
          kind: 'rect' | 'ellipse' | 'line';
          x: number;
          y: number;
          width: number;
          height: number;
          color: string;
          strokeWidth: number;
        }
      | {
          id: string;
          kind: 'sticky';
          x: number;
          y: number;
          width: number;
          height: number;
          text: string;
          color: string;
        }
  ): WhiteboardElement | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(authorId);
    if (!participant) return null;

    const existing = room.whiteboard.find((el) => el.id === input.id);
    if (existing) {
      return existing;
    }

    const now = Date.now();
    let element: WhiteboardElement;

    if (input.kind === 'pen') {
      element = {
        id: input.id,
        kind: 'pen',
        points: input.points.slice(0, 600).map((pt) => ({
          x: Math.round(pt.x * 10) / 10,
          y: Math.round(pt.y * 10) / 10,
        })),
        color: input.color,
        strokeWidth: input.strokeWidth,
        authorId: participant.userId,
        authorName: participant.displayName,
        createdAt: now,
        updatedAt: now,
      };
    } else if (input.kind === 'sticky') {
      const cleanText = input.text
        .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
        .slice(0, 280);
      element = {
        id: input.id,
        kind: 'sticky',
        x: Math.round(input.x * 10) / 10,
        y: Math.round(input.y * 10) / 10,
        width: Math.max(80, Math.min(600, Math.round(input.width * 10) / 10)),
        height: Math.max(60, Math.min(500, Math.round(input.height * 10) / 10)),
        text: cleanText,
        color: input.color,
        authorId: participant.userId,
        authorName: participant.displayName,
        createdAt: now,
        updatedAt: now,
      };
    } else {
      element = {
        id: input.id,
        kind: input.kind,
        x: Math.round(input.x * 10) / 10,
        y: Math.round(input.y * 10) / 10,
        width: Math.round(input.width * 10) / 10,
        height: Math.round(input.height * 10) / 10,
        color: input.color,
        strokeWidth: input.strokeWidth,
        authorId: participant.userId,
        authorName: participant.displayName,
        createdAt: now,
        updatedAt: now,
      };
    }

    room.whiteboard.push(element);
    if (room.whiteboard.length > MAX_ROOM_WHITEBOARD_ELEMENTS) {
      room.whiteboard.shift();
    }
    return element;
  }

  updateWhiteboardElement(
    roomId: string,
    actorId: string,
    elementId: string,
    patch: {
      x?: number;
      y?: number;
      width?: number;
      height?: number;
      text?: string;
      color?: string;
    }
  ): WhiteboardElement | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    if (!room.participants.has(actorId)) return null;

    const index = room.whiteboard.findIndex((el) => el.id === elementId);
    if (index === -1) return null;

    const current = room.whiteboard[index];
    const now = Date.now();

    if (current.kind === 'pen') {
      const updated: WhiteboardElement = {
        ...current,
        ...(patch.color ? { color: patch.color } : {}),
        updatedAt: now,
      };
      room.whiteboard[index] = updated;
      return updated;
    }

    if (current.kind === 'sticky') {
      const cleanText =
        patch.text !== undefined
          ? patch.text
              .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
              .slice(0, 280)
          : current.text;
      const updated: WhiteboardElement = {
        ...current,
        x: patch.x !== undefined ? Math.round(patch.x * 10) / 10 : current.x,
        y: patch.y !== undefined ? Math.round(patch.y * 10) / 10 : current.y,
        width:
          patch.width !== undefined
            ? Math.max(80, Math.min(600, Math.round(patch.width * 10) / 10))
            : current.width,
        height:
          patch.height !== undefined
            ? Math.max(60, Math.min(500, Math.round(patch.height * 10) / 10))
            : current.height,
        text: cleanText,
        color: patch.color ?? current.color,
        updatedAt: now,
      };
      room.whiteboard[index] = updated;
      return updated;
    }

    const updated: WhiteboardElement = {
      ...current,
      x: patch.x !== undefined ? Math.round(patch.x * 10) / 10 : current.x,
      y: patch.y !== undefined ? Math.round(patch.y * 10) / 10 : current.y,
      width: patch.width !== undefined ? Math.round(patch.width * 10) / 10 : current.width,
      height: patch.height !== undefined ? Math.round(patch.height * 10) / 10 : current.height,
      color: patch.color ?? current.color,
      updatedAt: now,
    };
    room.whiteboard[index] = updated;
    return updated;
  }

  deleteWhiteboardElement(roomId: string, actorId: string, elementId: string): boolean {
    const room = this.getRoom(roomId);
    if (!room) return false;
    if (!room.participants.has(actorId)) return false;

    const prevLength = room.whiteboard.length;
    room.whiteboard = room.whiteboard.filter((el) => el.id !== elementId);
    return room.whiteboard.length !== prevLength;
  }

  clearWhiteboard(
    roomId: string,
    actorId: string
  ): { roomId: string; clearedBy: string; clearedByName: string } | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const participant = room.participants.get(actorId);
    if (!participant) return null;

    room.whiteboard = [];
    return {
      roomId: room.id,
      clearedBy: participant.userId,
      clearedByName: participant.displayName,
    };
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
    for (const br of room.breakoutRooms) {
      br.assignedUserIds = br.assignedUserIds.filter((id) => id !== userId);
    }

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

  configureBreakoutRooms(
    roomId: string,
    hostId: string,
    input: {
      rooms: Array<{ id?: string; name: string; assignedUserIds?: string[] }>;
      autoAssign?: boolean;
    }
  ): Room | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;

    const usedIds = new Set<string>();
    const nextRooms: BreakoutRoom[] = input.rooms.slice(0, 6).map((r, idx) => {
      let id = r.id?.trim() || `br-${idx + 1}`;
      if (usedIds.has(id)) {
        id = `br-${idx + 1}-${Math.random().toString(36).slice(2, 5)}`;
      }
      usedIds.add(id);
      const cleanName = sanitizeDisplayName(r.name) || `Room ${idx + 1}`;
      return {
        id,
        name: cleanName.slice(0, 40),
        assignedUserIds: [],
      };
    });

    if (input.autoAssign) {
      const assignable = Array.from(room.participants.values()).filter(
        (p) => p.userId !== room.hostId
      );
      assignable.forEach((p, idx) => {
        const targetRoom = nextRooms[idx % nextRooms.length];
        targetRoom.assignedUserIds.push(p.userId);
      });
    } else {
      const assignedGlobal = new Set<string>();
      input.rooms.slice(0, nextRooms.length).forEach((rawRoom, idx) => {
        for (const uid of rawRoom.assignedUserIds || []) {
          if (room.participants.has(uid) && !assignedGlobal.has(uid)) {
            assignedGlobal.add(uid);
            nextRooms[idx].assignedUserIds.push(uid);
          }
        }
      });
    }

    room.breakoutRooms = nextRooms;

    if (room.breakoutOpen) {
      const assignmentMap = new Map<string, string>();
      for (const br of nextRooms) {
        for (const uid of br.assignedUserIds) {
          assignmentMap.set(uid, br.id);
        }
      }
      for (const participant of room.participants.values()) {
        participant.breakoutRoomId = assignmentMap.get(participant.userId) ?? null;
      }
    }

    return room;
  }

  setBreakoutOpen(roomId: string, hostId: string, open: boolean): Room | null {
    const room = this.getRoom(roomId);
    if (!room || room.hostId !== hostId) return null;

    if (open) {
      if (room.breakoutRooms.length === 0) {
        this.configureBreakoutRooms(roomId, hostId, {
          rooms: [{ name: 'Breakout 1' }, { name: 'Breakout 2' }],
          autoAssign: true,
        });
      }
      room.breakoutOpen = true;
      const assignmentMap = new Map<string, string>();
      for (const br of room.breakoutRooms) {
        for (const uid of br.assignedUserIds) {
          assignmentMap.set(uid, br.id);
        }
      }
      for (const participant of room.participants.values()) {
        participant.breakoutRoomId = assignmentMap.get(participant.userId) ?? null;
      }
    } else {
      room.breakoutOpen = false;
      for (const participant of room.participants.values()) {
        participant.breakoutRoomId = null;
      }
    }

    return room;
  }

  moveParticipantBreakout(
    roomId: string,
    actorId: string,
    targetUserId: string,
    breakoutRoomId: string | null
  ): Room | null {
    const room = this.getRoom(roomId);
    if (!room) return null;
    const isHost = room.hostId === actorId;
    const isSelfReturningToMain = actorId === targetUserId && breakoutRoomId === null;
    if (!isHost && !isSelfReturningToMain) return null;

    const target = room.participants.get(targetUserId);
    if (!target) return null;

    if (breakoutRoomId !== null && !room.breakoutRooms.some((br) => br.id === breakoutRoomId)) {
      return null;
    }

    for (const br of room.breakoutRooms) {
      br.assignedUserIds = br.assignedUserIds.filter((id) => id !== targetUserId);
      if (br.id === breakoutRoomId) {
        br.assignedUserIds.push(targetUserId);
      }
    }

    if (room.breakoutOpen) {
      target.breakoutRoomId = breakoutRoomId;
    }

    return room;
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
    const pA = room.participants.get(userA);
    const pB = room.participants.get(userB);
    if (!pA || !pB) return false;
    if (room.breakoutOpen) {
      return (pA.breakoutRoomId || null) === (pB.breakoutRoomId || null);
    }
    return true;
  }

  serializeParticipants(room: Room): RoomParticipant[] {
    return Array.from(room.participants.values());
  }

  serializeWaiting(room: Room): WaitingGuest[] {
    return Array.from(room.waiting.values());
  }
}

export const roomService = new RoomService();
