export type SocketConnectionStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export type DirectCallPhase =
  | 'idle'
  | 'outgoing_ringing'
  | 'incoming_ringing'
  | 'connecting'
  | 'connected';

export type ConnectionQualityTier = 'excellent' | 'good' | 'fair' | 'poor' | 'unknown';

export interface ConnectionQualityMetrics {
  tier: ConnectionQualityTier;
  rttMs: number | null;
  packetLossPct: number | null;
  bitrateKbps: number | null;
}

export interface MediaState {
  audioEnabled: boolean;
  videoEnabled: boolean;
  screenSharing: boolean;
}

export interface IceServerEntry {
  urls: string | string[];
  username?: string;
  credential?: string;
}

export interface IceConfiguration {
  iceServers: IceServerEntry[];
  iceTransportPolicy: 'all' | 'relay';
  turnConfigured: boolean;
}

export interface SessionInfo {
  token: string;
  userId: string;
  displayName: string;
  expiresAt: number;
}

export type NoiseSuppressionMode = 'off' | 'light' | 'balanced' | 'aggressive';

export type RoomAccentPresetId =
  | 'midnight-indigo'
  | 'cyan-aurora'
  | 'emerald-studio'
  | 'amber-ember'
  | 'rose-quartz'
  | 'violet-nebula'
  | 'custom';

export type RoomWallpaperId =
  | 'none'
  | 'midnight-lounge'
  | 'architectural-slate'
  | 'minimal-studio'
  | 'botanical-glass'
  | 'obsidian-mesh'
  | 'aurora-horizon'
  | 'custom';

export interface RoomThemeConfig {
  accentId: RoomAccentPresetId;
  customStartColor: string;
  customEndColor: string;
  wallpaperId: RoomWallpaperId;
  customWallpaperUrl: string | null;
  customWallpaperName: string | null;
  backdropDimPct: number;
  backdropBlurPx: number;
}

export type AvatarStyle = 'initials' | 'badge-icon' | 'custom';

export type AvatarGradientId =
  | 'indigo-violet'
  | 'cyan-ocean'
  | 'emerald-mint'
  | 'amber-solar'
  | 'rose-crimson'
  | 'slate-obsidian'
  | 'aurora-prism';

export type AvatarIconId =
  | 'sparkles'
  | 'headphones'
  | 'code'
  | 'compass'
  | 'palette'
  | 'shield'
  | 'zap'
  | 'flame';

export type AvatarFrameRing = 'none' | 'aurora' | 'pulse' | 'prism';

export type ParticipantStatusBadge =
  | 'active'
  | 'focus'
  | 'listening'
  | 'brb'
  | 'presenting';

export interface UserAvatarConfig {
  style: AvatarStyle;
  gradientId: AvatarGradientId;
  iconId: AvatarIconId;
  frameRing: AvatarFrameRing;
  customImageUrl?: string | null;
}

export interface UserPreferences {
  userId?: string;
  displayName: string;
  preferredAudioInput?: string;
  preferredVideoInput?: string;
  preferredAudioOutput?: string;
  noiseSuppression: boolean;
  noiseSuppressionMode?: NoiseSuppressionMode;
  echoCancellation: boolean;
  soundCuesEnabled?: boolean;
  roomTheme?: RoomThemeConfig;
  avatar?: UserAvatarConfig;
  statusBadge?: ParticipantStatusBadge;
  virtualBackground?: VirtualBackgroundConfig;
  preferredCaptionTranslationLang?: string;
  onboardingDismissed: boolean;
}

export interface CallHistoryEntry {
  id: string;
  kind: 'direct' | 'room';
  targetId: string;
  title: string;
  direction: 'outgoing' | 'incoming' | 'hosted' | 'joined';
  status: 'completed' | 'missed' | 'rejected' | 'cancelled' | 'timeout';
  startedAt: number;
  durationSec: number;
}

export interface RoomSummary {
  id: string;
  title: string;
  waitingRoomEnabled: boolean;
  requiresPasscode: boolean;
  locked: boolean;
  participantCount: number;
  active: boolean;
  createdAt: number;
}

export interface RoomParticipant {
  userId: string;
  socketId: string;
  displayName: string;
  isHost: boolean;
  joinedAt: number;
  mediaState: MediaState;
  handRaised?: boolean;
  breakoutRoomId?: string | null;
  avatar?: UserAvatarConfig;
  statusBadge?: ParticipantStatusBadge;
}

export interface WaitingGuest {
  userId: string;
  socketId: string;
  displayName: string;
  requestedAt: number;
  avatar?: UserAvatarConfig;
  statusBadge?: ParticipantStatusBadge;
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

export interface IncomingCallPayload {
  callId: string;
  fromUserId: string;
  fromName: string;
  fromAvatar?: UserAvatarConfig;
  fromStatusBadge?: ParticipantStatusBadge;
  createdAt: number;
}

export interface ToastItem {
  id: string;
  type: 'info' | 'success' | 'warning' | 'error';
  title: string;
  message?: string;
}

export type BackgroundEffectMode = 'none' | 'blur' | 'image';

export interface BackgroundPreset {
  id: string;
  label: string;
  subtitle: string;
  url: string;
  fallbackGradient: string;
}

export interface VirtualBackgroundConfig {
  mode: BackgroundEffectMode;
  blurIntensity: number;
  presetId: string | null;
  imageUrl: string | null;
  customImageName: string | null;
}

export type MeetingLayoutMode = 'gallery' | 'spotlight';

export interface FloatingReaction {
  id: string;
  roomId: string;
  senderId: string;
  senderName: string;
  emoji: string;
  timestamp: number;
  xPercent: number;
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

export type TranscriptExportFormat = 'txt' | 'md' | 'json' | 'srt';

export interface MeetingDecisionItem {
  decision: string;
  context?: string;
}

export interface MeetingActionItem {
  id: string;
  task: string;
  owner?: string;
  priority: 'high' | 'medium' | 'low';
  dueHint?: string;
  completed?: boolean;
}

export interface GeneratedMeetingNotes {
  overview: string;
  keyDecisions: MeetingDecisionItem[];
  actionItems: MeetingActionItem[];
  topics: string[];
  followUpQuestions: string[];
  generatedAt: number;
  model: string;
}

export type NotesExportFormat = 'md' | 'txt' | 'json';

export interface SpeakerStatEntry {
  userId: string;
  name: string;
  speakingSec: number;
  sharePct: number;
  utteranceCount: number;
  wordCount: number;
  isSelf?: boolean;
}

export interface SavedMeetingRecord {
  historyId: string;
  kind: 'room' | 'direct';
  targetId: string;
  title: string;
  startedAt: number;
  updatedAt: number;
  durationSec: number;
  participants: string[];
  transcriptEntries: TranscriptEntry[];
  notes: GeneratedMeetingNotes | null;
  speakerStats?: SpeakerStatEntry[];
}

export interface CloudRecording {
  id: string;
  roomId: string;
  title: string;
  filename: string;
  mimeType: string;
  size: number;
  durationSec: number;
  createdAt: number;
  uploaderUserId: string;
  uploaderName: string;
  transcriptEntries: TranscriptEntry[];
  hasTranscript: boolean;
  streamUrl: string;
  downloadUrl: string;
  transcriptDownloadUrl: string;
}

export type PresenceStatus = 'online' | 'in_call' | 'offline';

export interface PresenceInfo {
  status: PresenceStatus;
  displayName?: string;
}

export interface ContactEntry {
  userId: string;
  name: string;
  note?: string;
  favorite?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface ScheduledMeeting {
  id: string;
  roomCode: string;
  title: string;
  scheduledFor: number;
  waitingRoomEnabled: boolean;
  passcode?: string;
  createdAt: number;
}

export type WhiteboardTool = 'select' | 'pen' | 'rect' | 'ellipse' | 'line' | 'sticky';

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

export type WhiteboardElementInput =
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
    };

export interface WhiteboardElementPatch {
  x?: number;
  y?: number;
  width?: number;
  height?: number;
  text?: string;
  color?: string;
}

export interface SavedWhiteboardSnapshot {
  id: string;
  roomId: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  elements: WhiteboardElement[];
}

export interface BreakoutRoom {
  id: string;
  name: string;
  assignedUserIds: string[];
}

export interface BreakoutBroadcastMessage {
  id: string;
  roomId: string;
  senderName: string;
  message: string;
  timestamp: number;
}

export interface NexoraWorkspaceBackup {
  app: 'NEXORA';
  version: 1;
  exportedAt: number;
  data: {
    preferences?: Partial<UserPreferences>;
    contacts: ContactEntry[];
    scheduledMeetings: ScheduledMeeting[];
    history: CallHistoryEntry[];
    savedRecords: Record<string, SavedMeetingRecord>;
    whiteboards?: SavedWhiteboardSnapshot[];
  };
}


