export type CallLifecycleState =
  | 'idle'
  | 'ringing'
  | 'accepted'
  | 'rejected'
  | 'cancelled'
  | 'busy'
  | 'ended'
  | 'timeout';

export interface MediaState {
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export interface SessionPayload {
  userId: string;
  displayName: string;
  iat: number;
  exp: number;
}

export interface RoomParticipant {
  userId: string;
  socketId: string;
  displayName: string;
  isHost: boolean;
  joinedAt: number;
  mediaState: MediaState;
  handRaised?: boolean;
}

export interface WaitingGuest {
  userId: string;
  socketId: string;
  displayName: string;
  requestedAt: number;
}

export interface ChatAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  dataBase64: string;
}

export interface ChatMessage {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  text: string;
  attachment?: ChatAttachment;
  timestamp: number;
}

export interface RoomPollOption {
  id: string;
  text: string;
  voterIds: string[];
}

export interface RoomPoll {
  id: string;
  roomId: string;
  question: string;
  options: RoomPollOption[];
  allowMultiple: boolean;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  closed: boolean;
}

export interface TranscriptEntry {
  id: string;
  roomId?: string;
  callId?: string;
  senderId: string;
  senderName: string;
  text: string;
  isFinal: boolean;
  language?: string;
  timestamp: number;
}

export interface WhiteboardPoint {
  x: number;
  y: number;
}

export interface WhiteboardBaseElement {
  id: string;
  authorId: string;
  authorName: string;
  color: string;
  createdAt: number;
  updatedAt: number;
}

export interface WhiteboardPenElement extends WhiteboardBaseElement {
  kind: 'pen';
  points: WhiteboardPoint[];
  strokeWidth: number;
}

export interface WhiteboardShapeElement extends WhiteboardBaseElement {
  kind: 'rect' | 'ellipse' | 'line';
  x: number;
  y: number;
  width: number;
  height: number;
  strokeWidth: number;
}

export interface WhiteboardStickyElement extends WhiteboardBaseElement {
  kind: 'sticky';
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
}

export type WhiteboardElement =
  | WhiteboardPenElement
  | WhiteboardShapeElement
  | WhiteboardStickyElement;

export interface Room {
  id: string;
  title: string;
  hostId: string;
  waitingRoomEnabled: boolean;
  passcodeHash: string | null;
  locked: boolean;
  createdAt: number;
  participants: Map<string, RoomParticipant>;
  waiting: Map<string, WaitingGuest>;
  messages: ChatMessage[];
  polls: RoomPoll[];
  transcript: TranscriptEntry[];
  whiteboard: WhiteboardElement[];
}

export interface RoomPublicSummary {
  id: string;
  title: string;
  waitingRoomEnabled: boolean;
  requiresPasscode: boolean;
  locked: boolean;
  participantCount: number;
  active: boolean;
  createdAt: number;
}

export interface DirectCallRecord {
  callId: string;
  callerId: string;
  callerName: string;
  calleeId: string;
  calleeName: string;
  state: CallLifecycleState;
  createdAt: number;
  acceptedAt?: number;
  timeoutHandle?: NodeJS.Timeout;
}
