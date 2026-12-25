import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  AudioLines,
  BarChart3,
  Bot,
  Check,
  Circle,
  Cloud,
  Copy,
  FileText,
  Hand,
  Keyboard,
  Layers,
  LayoutGrid,
  ListOrdered,
  Lock,
  Maximize2,
  Megaphone,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  Palette,
  PanelLeft,
  PenTool,
  PhoneOff,
  PictureInPicture2,
  Radio,
  Settings2,
  Share2,
  Signal,
  Smile,
  Sparkles,
  Split,
  Square,
  Subtitles,
  Users,
  Video,
  VideoOff,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { AudioLevelIndicator } from '../components/AudioLevelIndicator';
import { AvatarCustomizerPanel } from '../components/AvatarCustomizerPanel';
import { BackgroundEffectsPanel } from '../components/BackgroundEffectsPanel';
import { DeviceSettingsPanel } from '../components/DeviceSettingsPanel';
import {
  KeyboardShortcutsModal,
  ShortcutEntry,
} from '../components/KeyboardShortcutsModal';
import { ActiveCaptionLine, LiveCaptionsBar } from '../components/LiveCaptionsBar';
import { MeetingNotesPanel } from '../components/MeetingNotesPanel';
import { MeetingAgendaSidebar } from '../components/MeetingAgendaSidebar';
import { AiCopilotSidebar } from '../components/AiCopilotSidebar';
import { CloudRecordingsModal } from '../components/CloudRecordingsModal';
import { FloatingPipTile } from '../components/FloatingPipTile';
import { NexoraLogo } from '../components/NexoraLogo';
import { PasskeySecurityBadge } from '../components/PasskeySecurityBadge';
import {
  REACTION_CHOICES,
  ReactionsOverlay,
} from '../components/ReactionsOverlay';
import { RoomBreakoutsPanel } from '../components/RoomBreakoutsPanel';
import { RoomChatPanel } from '../components/RoomChatPanel';
import { RoomParticipantsPanel } from '../components/RoomParticipantsPanel';
import { RoomPollsPanel } from '../components/RoomPollsPanel';
import { RoomThemePanel } from '../components/RoomThemePanel';
import { TranscriptPanel, InterimCaptionItem } from '../components/TranscriptPanel';
import { VideoTile } from '../components/VideoTile';
import { WhiteboardStage } from '../components/WhiteboardStage';
import {
  normalizeParticipantStatus,
  normalizeUserAvatarConfig,
} from '../constants/avatars';
import {
  DEFAULT_ROOM_THEME,
  normalizeRoomThemeConfig,
  resolveRoomThemeAppearance,
} from '../constants/roomThemes';
import { useNexora } from '../context/NexoraContext';
import { useActiveSpeaker } from '../hooks/useActiveSpeaker';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useCallKeyboardShortcuts } from '../hooks/useCallKeyboardShortcuts';
import {
  RecordingParticipantSource,
  useCallRecorder,
} from '../hooks/useCallRecorder';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { useNoiseSuppression } from '../hooks/useNoiseSuppression';
import { useSpeechTranscription } from '../hooks/useSpeechTranscription';
import { useVirtualBackground } from '../hooks/useVirtualBackground';
import {
  generateMeetingNotesApi,
  getRoomSummary,
  verifyRoomPasscode,
} from '../services/api';
import {
  BreakoutBroadcastMessage,
  BreakoutRoom,
  ChatAttachment,
  ChatMessage,
  ConnectionQualityMetrics,
  FloatingReaction,
  GeneratedMeetingNotes,
  MeetingLayoutMode,
  ParticipantStatusBadge,
  RoomParticipant,
  RoomPoll,
  RoomSummary,
  RoomThemeConfig,
  TranscriptEntry,
  UserAvatarConfig,
  WaitingGuest,
  WhiteboardElement,
  WhiteboardElementInput,
  WhiteboardElementPatch,
} from '../types/nexora';
import { copyTextToClipboard, formatDuration } from '../utils/formatters';
import { playSoundCue } from '../utils/soundCues';
import { PeerEngine } from '../webrtc/PeerEngine';

const MEETING_SHORTCUTS: ShortcutEntry[] = [
  { keys: 'M', label: 'Mute / unmute microphone' },
  { keys: 'V', label: 'Turn camera on / off' },
  { keys: 'S', label: 'Start / stop screen share' },
  { keys: 'H', label: 'Raise / lower hand' },
  { keys: 'C', label: 'Toggle live chat panel' },
  { keys: 'P', label: 'Toggle participants panel' },
  { keys: 'L', label: 'Switch gallery / spotlight layout' },
  { keys: 'G', label: 'Open room theme customizer' },
  { keys: 'B', label: 'Toggle collaborative whiteboard' },
  { keys: 'T', label: 'Toggle live transcript panel' },
  { keys: 'N', label: 'Toggle AI meeting notes panel' },
  { keys: 'R', label: 'Start / stop recording download' },
  { keys: 'F', label: 'Toggle fullscreen' },
  { keys: '?', label: 'Show / hide shortcuts' },
];

type RoomStage = 'loading' | 'error' | 'prejoin' | 'waiting' | 'active';
type SideTab = 'chat' | 'participants' | 'polls' | 'transcript' | 'notes' | 'agenda' | 'copilot';

export const MeetingRoomPage: React.FC = () => {
  const { roomId = '' } = useParams<{ roomId: string }>();
  const normalizedRoomId = roomId.toLowerCase().trim();
  const navigate = useNavigate();

  const {
    socket,
    socketStatus,
    sessionToken,
    userId,
    preferences,
    updatePreferences,
    iceConfig,
    pushToast,
    recordHistory,
    saveRecord,
    saveWhiteboardSnapshot,
  } = useNexora();

  const media = useMediaDevices({
    audioInput: preferences.preferredAudioInput,
    videoInput: preferences.preferredVideoInput,
    audioOutput: preferences.preferredAudioOutput,
    noiseSuppression: preferences.noiseSuppression,
    echoCancellation: preferences.echoCancellation,
  });

  const background = useVirtualBackground(media.localStream, {
    initialConfig: preferences.virtualBackground,
    videoEnabled: media.mediaState.videoEnabled,
    paused: media.mediaState.screenSharing,
    onConfigChange: (nextBg) => {
      void updatePreferences({ virtualBackground: nextBg });
    },
  });
  const effectActive = background.config.mode !== 'none';

  const noiseSuppression = useNoiseSuppression(media.localStream, {
    initialMode: preferences.noiseSuppression
      ? preferences.noiseSuppressionMode || 'balanced'
      : 'off',
    audioEnabled: media.mediaState.audioEnabled,
    onModeChange: (nextMode) => {
      void updatePreferences({
        noiseSuppression: nextMode !== 'off',
        noiseSuppressionMode: nextMode,
      });
    },
  });

  const {
    level: localMicLevel,
    peakLevel: localMicPeak,
    db: localMicDb,
  } = useAudioLevel(noiseSuppression.effectiveStream, media.mediaState.audioEnabled);

  const [stage, setStage] = useState<RoomStage>('loading');
  const [roomSummary, setRoomSummary] = useState<RoomSummary | null>(null);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [passcodeInput, setPasscodeInput] = useState('');
  const [joining, setJoining] = useState(false);

  const [hostId, setHostId] = useState('');
  const [locked, setLocked] = useState(false);
  const [participants, setParticipants] = useState<RoomParticipant[]>([]);
  const [waiting, setWaiting] = useState<WaitingGuest[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [polls, setPolls] = useState<RoomPoll[]>([]);
  const [whiteboardElements, setWhiteboardElements] = useState<WhiteboardElement[]>([]);
  const [whiteboardOpen, setWhiteboardOpen] = useState(false);
  const [unreadBoardUpdates, setUnreadBoardUpdates] = useState(false);
  const [transcriptEntries, setTranscriptEntries] = useState<TranscriptEntry[]>([]);
  const [remoteInterims, setRemoteInterims] = useState<
    Record<string, InterimCaptionItem & { expiresAt: number }>
  >({});
  const [captionsVisible, setCaptionsVisible] = useState(false);
  const [recentFinalCaption, setRecentFinalCaption] = useState<ActiveCaptionLine | null>(null);
  const recentCaptionTimerRef = useRef<number | null>(null);
  const [remoteStreams, setRemoteStreams] = useState<Record<string, MediaStream>>({});
  const [peerQualities, setPeerQualities] = useState<Record<string, ConnectionQualityMetrics>>({});

  const [sidePanelOpen, setSidePanelOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SideTab>('chat');
  const [unreadCount, setUnreadCount] = useState(0);
  const [unreadPollsCount, setUnreadPollsCount] = useState(0);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  const [avatarOpen, setAvatarOpen] = useState(false);
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [pipOpen, setPipOpen] = useState(false);
  const [cloudRecordingsOpen, setCloudRecordingsOpen] = useState(false);
  const [reactionsOpen, setReactionsOpen] = useState(false);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [layoutMode, setLayoutMode] = useState<MeetingLayoutMode>('gallery');
  const [autoSpotlight, setAutoSpotlight] = useState(true);
  const [pinnedUserId, setPinnedUserId] = useState<string | null>(null);
  const [breakoutOpen, setBreakoutOpen] = useState(false);
  const [breakoutRooms, setBreakoutRooms] = useState<BreakoutRoom[]>([]);
  const [breakoutsModalOpen, setBreakoutsModalOpen] = useState(false);
  const [breakoutBroadcast, setBreakoutBroadcast] = useState<BreakoutBroadcastMessage | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [meetingNotes, setMeetingNotes] = useState<GeneratedMeetingNotes | null>(null);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const stageRef = useRef<RoomStage>('loading');
  const sidePanelOpenRef = useRef(false);
  const activeTabRef = useRef<SideTab>('chat');
  const whiteboardOpenRef = useRef(false);
  const breakoutOpenRef = useRef(false);
  const localBreakoutIdRef = useRef<string | null>(null);
  const participantsRef = useRef<RoomParticipant[]>([]);
  const breakoutBroadcastTimerRef = useRef<number | null>(null);
  const soundCuesEnabledRef = useRef(preferences.soundCuesEnabled !== false);
  const joinedAtRef = useRef<number>(0);
  const peerEnginesRef = useRef<Map<string, PeerEngine>>(new Map());
  const containerRef = useRef<HTMLDivElement | null>(null);
  const effectiveStreamRef = useRef<MediaStream | null>(null);
  const effectiveAudioStreamRef = useRef<MediaStream | null>(null);
  const screenSharingRef = useRef(false);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const localBreakoutRoomId = useMemo(() => {
    if (!breakoutOpen) return null;
    const mine = participants.find((p) => p.userId === userId);
    return mine?.breakoutRoomId ?? null;
  }, [breakoutOpen, participants, userId]);

  const visibleRemoteParticipants = useMemo(() => {
    return participants.filter((p) => {
      if (p.userId === userId) return false;
      if (!breakoutOpen) return true;
      return (p.breakoutRoomId ?? null) === localBreakoutRoomId;
    });
  }, [breakoutOpen, localBreakoutRoomId, participants, userId]);

  const allVisibleTileIds = useMemo(
    () => [userId, ...visibleRemoteParticipants.map((p) => p.userId)],
    [userId, visibleRemoteParticipants]
  );

  const { activeSpeakerId, reportAudioActivity } = useActiveSpeaker(allVisibleTileIds);

  stageRef.current = stage;
  sidePanelOpenRef.current = sidePanelOpen;
  activeTabRef.current = activeTab;
  whiteboardOpenRef.current = whiteboardOpen;
  breakoutOpenRef.current = breakoutOpen;
  localBreakoutIdRef.current = localBreakoutRoomId;
  participantsRef.current = participants;
  soundCuesEnabledRef.current = preferences.soundCuesEnabled !== false;
  effectiveStreamRef.current = background.effectiveStream;
  effectiveAudioStreamRef.current = noiseSuppression.effectiveStream;
  screenSharingRef.current = media.mediaState.screenSharing;
  screenStreamRef.current = media.screenStream;

  const getOutgoingStream = useCallback((): MediaStream | null => {
    const videoSource = screenSharingRef.current
      ? screenStreamRef.current
      : effectiveStreamRef.current;
    const audioSource = effectiveAudioStreamRef.current;
    const tracks: MediaStreamTrack[] = [];
    const audioTrack = audioSource?.getAudioTracks()[0];
    const videoTrack = videoSource?.getVideoTracks()[0];
    if (audioTrack) tracks.push(audioTrack);
    if (videoTrack) tracks.push(videoTrack);
    if (tracks.length === 0) return videoSource || audioSource || null;
    return new MediaStream(tracks);
  }, []);

  // Push updated processed or raw audio track to all active WebRTC peers
  const effectiveAudioTrack = noiseSuppression.effectiveStream?.getAudioTracks()[0] || null;
  useEffect(() => {
    if (stage !== 'active') return;
    if (!effectiveAudioTrack || !noiseSuppression.effectiveStream) return;
    for (const engine of peerEnginesRef.current.values()) {
      void engine.replaceTrack('audio', effectiveAudioTrack, noiseSuppression.effectiveStream);
    }
  }, [effectiveAudioTrack, noiseSuppression.effectiveStream, stage]);

  // Push updated processed or raw camera track to all active WebRTC peers
  const effectiveVideoTrack = background.effectiveStream?.getVideoTracks()[0] || null;
  useEffect(() => {
    if (stage !== 'active' || media.mediaState.screenSharing) return;
    if (!effectiveVideoTrack || !background.effectiveStream) return;
    for (const engine of peerEnginesRef.current.values()) {
      void engine.replaceTrack('video', effectiveVideoTrack, background.effectiveStream);
    }
  }, [
    background.effectiveStream,
    effectiveVideoTrack,
    media.mediaState.screenSharing,
    stage,
  ]);

  const showFinalCaptionBanner = useCallback((line: ActiveCaptionLine) => {
    setRecentFinalCaption(line);
    if (recentCaptionTimerRef.current !== null) {
      window.clearTimeout(recentCaptionTimerRef.current);
    }
    recentCaptionTimerRef.current = window.setTimeout(() => {
      setRecentFinalCaption(null);
      recentCaptionTimerRef.current = null;
    }, 6000);
  }, []);

  const transcription = useSpeechTranscription({
    active: stage === 'active',
    audioEnabled: media.mediaState.audioEnabled,
    onFinalTranscript: (text, language) => {
      if (!socket || stageRef.current !== 'active') return;
      socket.emit('room:transcript', {
        roomId: normalizedRoomId,
        text,
        isFinal: true,
        language,
      });
    },
    onInterimTranscript: (text, language) => {
      if (!socket || stageRef.current !== 'active' || !text.trim()) return;
      socket.emit('room:transcript', {
        roomId: normalizedRoomId,
        text,
        isFinal: false,
        language,
      });
    },
  });

  useEffect(() => {
    return () => {
      if (recentCaptionTimerRef.current !== null) {
        window.clearTimeout(recentCaptionTimerRef.current);
      }
      if (breakoutBroadcastTimerRef.current !== null) {
        window.clearTimeout(breakoutBroadcastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const keys = Object.keys(remoteInterims);
    if (keys.length === 0) return;
    const interval = window.setInterval(() => {
      const now = Date.now();
      setRemoteInterims((prev) => {
        let changed = false;
        const next: typeof prev = {};
        for (const [id, item] of Object.entries(prev)) {
          if (item.expiresAt > now) {
            next[id] = item;
          } else {
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [remoteInterims]);

  const cleanupPeers = useCallback(() => {
    for (const engine of peerEnginesRef.current.values()) {
      engine.destroy();
    }
    peerEnginesRef.current.clear();
    setRemoteStreams({});
    setPeerQualities({});
  }, []);

  const createPeerConnection = useCallback(
    (peerUserId: string, activeStream: MediaStream | null) => {
      if (!socket || peerUserId === userId) return null;
      if (peerEnginesRef.current.has(peerUserId)) {
        return peerEnginesRef.current.get(peerUserId)!;
      }

      const polite = userId.localeCompare(peerUserId) < 0;
      const engine = new PeerEngine({
        iceServers: iceConfig.iceServers as RTCIceServer[],
        polite,
        localStream: activeStream,
        callbacks: {
          onSignalSdp: (sdp) => {
            const eventName = sdp.type === 'offer' ? 'webrtc:offer' : 'webrtc:answer';
            socket.emit(eventName, {
              targetUserId: peerUserId,
              roomId: normalizedRoomId,
              sdp,
            });
          },
          onIceCandidate: (candidate) => {
            socket.emit('webrtc:ice-candidate', {
              targetUserId: peerUserId,
              roomId: normalizedRoomId,
              candidate,
            });
          },
          onRemoteStream: (stream) => {
            setRemoteStreams((prev) => ({
              ...prev,
              [peerUserId]: new MediaStream(stream.getTracks()),
            }));
          },
          onConnectionStateChange: () => {
            // Tracked via quality metrics and participant list
          },
          onQualityUpdate: (metrics) => {
            setPeerQualities((prev) => ({
              ...prev,
              [peerUserId]: metrics,
            }));
          },
        },
      });

      peerEnginesRef.current.set(peerUserId, engine);
      if (!polite) {
        void engine.createAndSendOffer();
      }
      return engine;
    },
    [iceConfig.iceServers, normalizedRoomId, socket, userId]
  );

  // Reconcile WebRTC peer connections when breakout room visibility changes
  useEffect(() => {
    if (stage !== 'active') return;
    const allowedIds = new Set(visibleRemoteParticipants.map((p) => p.userId));
    const removedIds: string[] = [];

    for (const [peerId, engine] of peerEnginesRef.current.entries()) {
      if (!allowedIds.has(peerId)) {
        engine.destroy();
        peerEnginesRef.current.delete(peerId);
        removedIds.push(peerId);
      }
    }

    if (removedIds.length > 0) {
      setRemoteStreams((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const id of removedIds) {
          if (id in next) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
      setPeerQualities((prev) => {
        const next = { ...prev };
        let changed = false;
        for (const id of removedIds) {
          if (id in next) {
            delete next[id];
            changed = true;
          }
        }
        return changed ? next : prev;
      });
    }

    const outgoingStream = getOutgoingStream();
    for (const peer of visibleRemoteParticipants) {
      if (!peerEnginesRef.current.has(peer.userId)) {
        createPeerConnection(peer.userId, outgoingStream);
      }
    }
  }, [breakoutOpen, createPeerConnection, getOutgoingStream, stage, visibleRemoteParticipants]);

  // Initial Room Load & Media Prep
  useEffect(() => {
    let active = true;
    const init = async () => {
      setStage('loading');
      setRoomError(null);
      setBreakoutOpen(false);
      setBreakoutRooms([]);
      setBreakoutBroadcast(null);
      setBreakoutsModalOpen(false);
      try {
        const summary = await getRoomSummary(normalizedRoomId);
        if (!active) return;
        setRoomSummary(summary);
        setLocked(summary.locked);
        if (summary.locked) {
          setRoomError('This meeting room is currently locked by the host.');
          setStage('error');
          return;
        }
        setStage('prejoin');
        await media.startMedia();
      } catch (err) {
        if (!active) return;
        setRoomError(err instanceof Error ? err.message : 'Meeting room unavailable.');
        setStage('error');
      }
    };

    void init();

    return () => {
      active = false;
      if (stageRef.current === 'active' || stageRef.current === 'waiting') {
        socket?.emit('room:leave', { roomId: normalizedRoomId });
      }
      cleanupPeers();
      media.stopAllMedia();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [normalizedRoomId]);

  // Duration timer
  useEffect(() => {
    if (stage !== 'active') {
      setElapsedSec(0);
      return;
    }
    if (!joinedAtRef.current) {
      joinedAtRef.current = Date.now();
    }
    const timer = setInterval(() => {
      setElapsedSec(Math.floor((Date.now() - joinedAtRef.current) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [stage]);

  // Room Socket Listeners
  useEffect(() => {
    if (!socket) return;

    const handleAdmitted = (payload: {
      roomId: string;
      room: RoomSummary;
      hostId: string;
      participants: RoomParticipant[];
      messages: ChatMessage[];
      transcript?: TranscriptEntry[];
      polls?: RoomPoll[];
      whiteboard?: WhiteboardElement[];
      breakoutOpen?: boolean;
      breakoutRooms?: BreakoutRoom[];
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      const nextBreakoutOpen = Boolean(payload.breakoutOpen);
      joinedAtRef.current = Date.now();
      setRoomSummary(payload.room);
      setHostId(payload.hostId);
      setParticipants(payload.participants);
      setMessages(payload.messages);
      setPolls(payload.polls || []);
      setWhiteboardElements(payload.whiteboard || []);
      setTranscriptEntries(payload.transcript || []);
      setBreakoutOpen(nextBreakoutOpen);
      setBreakoutRooms(payload.breakoutRooms || []);
      setStage('active');
      playSoundCue('connected', soundCuesEnabledRef.current);

      const outgoingStream = getOutgoingStream();
      const myJoined = payload.participants.find((p) => p.userId === userId);
      const myScope = nextBreakoutOpen ? (myJoined?.breakoutRoomId ?? null) : null;

      for (const peer of payload.participants) {
        if (peer.userId === userId) continue;
        if (nextBreakoutOpen && (peer.breakoutRoomId ?? null) !== myScope) continue;
        createPeerConnection(peer.userId, outgoingStream);
      }
    };

    const handleDenied = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      cleanupPeers();
      media.stopAllMedia();
      setRoomError(payload.reason);
      setStage('error');
    };

    const handleParticipantJoined = (payload: {
      roomId: string;
      participant: RoomParticipant;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) => {
        if (prev.some((p) => p.userId === payload.participant.userId)) return prev;
        return [...prev, payload.participant];
      });
      if (
        payload.participant.userId !== userId &&
        stageRef.current === 'active' &&
        (!breakoutOpenRef.current ||
          (payload.participant.breakoutRoomId ?? null) === localBreakoutIdRef.current)
      ) {
        createPeerConnection(payload.participant.userId, getOutgoingStream());
      }
    };

    const handleParticipantLeft = (payload: { roomId: string; userId: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) => prev.filter((p) => p.userId !== payload.userId));
      setPinnedUserId((prev) => (prev === payload.userId ? null : prev));
      const engine = peerEnginesRef.current.get(payload.userId);
      if (engine) {
        engine.destroy();
        peerEnginesRef.current.delete(payload.userId);
      }
      setRemoteStreams((prev) => {
        const next = { ...prev };
        delete next[payload.userId];
        return next;
      });
      setPeerQualities((prev) => {
        const next = { ...prev };
        delete next[payload.userId];
        return next;
      });
      setRemoteInterims((prev) => {
        if (!prev[payload.userId]) return prev;
        const next = { ...prev };
        delete next[payload.userId];
        return next;
      });
    };

    const handleParticipantMedia = (payload: {
      roomId: string;
      userId: string;
      mediaState: RoomParticipant['mediaState'];
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === payload.userId ? { ...p, mediaState: payload.mediaState } : p
        )
      );
    };

    const handleParticipantProfile = (payload: {
      roomId: string;
      userId: string;
      avatar?: UserAvatarConfig;
      statusBadge?: ParticipantStatusBadge;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === payload.userId
            ? {
                ...p,
                ...(payload.avatar ? { avatar: normalizeUserAvatarConfig(payload.avatar) } : {}),
                ...(payload.statusBadge
                  ? { statusBadge: normalizeParticipantStatus(payload.statusBadge) }
                  : {}),
              }
            : p
        )
      );
    };

    const handleWaitingUpdated = (payload: { roomId: string; waiting: WaitingGuest[] }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setWaiting(payload.waiting);
      if (payload.waiting.length > 0) {
        pushToast({
          type: 'info',
          title: 'Waiting Room',
          message: `${payload.waiting.length} guest(s) waiting for admission.`,
        });
      }
    };

    const handleHostChanged = (payload: { roomId: string; hostId: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setHostId(payload.hostId);
      setParticipants((prev) =>
        prev.map((p) => ({ ...p, isHost: p.userId === payload.hostId }))
      );
    };

    const handleLockChanged = (payload: { roomId: string; locked: boolean }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setLocked(payload.locked);
    };

    const handleKicked = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      cleanupPeers();
      media.stopAllMedia();
      pushToast({ type: 'warning', title: 'Removed from Meeting', message: payload.reason });
      navigate('/');
    };

    const handleEnded = (payload: { roomId: string; reason: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      playSoundCue('ended', soundCuesEnabledRef.current);
      cleanupPeers();
      media.stopAllMedia();
      pushToast({ type: 'info', title: 'Meeting Ended', message: payload.reason });
      navigate('/');
    };

    const handleChatMessage = (message: ChatMessage) => {
      if (message.roomId !== normalizedRoomId) return;
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
      if (message.senderId !== userId) {
        playSoundCue('notification', soundCuesEnabledRef.current);
      }
      if (!sidePanelOpenRef.current || activeTabRef.current !== 'chat') {
        setUnreadCount((c) => c + 1);
      }
    };

    const handleOffer = async (payload: {
      fromUserId: string;
      roomId?: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (payload.roomId !== normalizedRoomId || stageRef.current !== 'active') return;
      if (breakoutOpenRef.current) {
        const sender = participantsRef.current.find((p) => p.userId === payload.fromUserId);
        if (sender && (sender.breakoutRoomId ?? null) !== localBreakoutIdRef.current) {
          return;
        }
      }
      const engine = createPeerConnection(payload.fromUserId, getOutgoingStream());
      await engine?.handleRemoteSdp(payload.sdp);
    };

    const handleAnswer = async (payload: {
      fromUserId: string;
      roomId?: string;
      sdp: RTCSessionDescriptionInit;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      const engine = peerEnginesRef.current.get(payload.fromUserId);
      await engine?.handleRemoteSdp(payload.sdp);
    };

    const handleIce = async (payload: {
      fromUserId: string;
      roomId?: string;
      candidate: RTCIceCandidateInit;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      const engine = peerEnginesRef.current.get(payload.fromUserId);
      await engine?.handleRemoteIceCandidate(payload.candidate);
    };

    const handleHandUpdated = (payload: {
      roomId: string;
      userId: string;
      raised: boolean;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) => {
        const target = prev.find((p) => p.userId === payload.userId);
        if (payload.raised && payload.userId !== userId && target && !target.handRaised) {
          playSoundCue('notification', soundCuesEnabledRef.current);
          pushToast({
            type: 'info',
            title: 'Hand Raised',
            message: `${target.displayName} raised their hand.`,
          });
        }
        return prev.map((p) =>
          p.userId === payload.userId ? { ...p, handRaised: payload.raised } : p
        );
      });
    };

    const handleReaction = (payload: {
      id: string;
      roomId: string;
      senderId: string;
      senderName: string;
      emoji: string;
      timestamp: number;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      const xPercent = 18 + Math.round(Math.random() * 64);
      const item: FloatingReaction = { ...payload, xPercent };
      setReactions((prev) => [...prev.slice(-11), item]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((entry) => entry.id !== item.id));
      }, 3300);
    };

    const handleRoomTranscript = (entry: TranscriptEntry) => {
      if (entry.roomId !== normalizedRoomId) return;
      if (entry.isFinal) {
        setTranscriptEntries((prev) => {
          if (prev.some((item) => item.id === entry.id)) return prev;
          return [...prev.slice(-499), entry];
        });
        setRemoteInterims((prev) => {
          if (!prev[entry.senderId]) return prev;
          const next = { ...prev };
          delete next[entry.senderId];
          return next;
        });
        showFinalCaptionBanner({
          speakerName: entry.senderId === userId ? 'You' : entry.senderName,
          text: entry.text,
          isInterim: false,
          isSelf: entry.senderId === userId,
        });
      } else if (entry.senderId !== userId) {
        setRemoteInterims((prev) => ({
          ...prev,
          [entry.senderId]: {
            senderId: entry.senderId,
            senderName: entry.senderName,
            text: entry.text,
            expiresAt: Date.now() + 4000,
          },
        }));
      }
    };

    const handleMutedAll = (payload: {
      roomId: string;
      byHostId: string;
      mutedUserIds: string[];
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) =>
        prev.map((p) =>
          p.userId === payload.byHostId
            ? p
            : { ...p, mediaState: { ...p.mediaState, audioEnabled: false } }
        )
      );
      if (userId !== payload.byHostId) {
        media.setAudioEnabled(false);
        pushToast({
          type: 'info',
          title: 'Microphone Muted',
          message: 'The host muted all participants.',
        });
      } else {
        pushToast({
          type: 'success',
          title: 'Muted All Participants',
          message:
            payload.mutedUserIds.length > 0
              ? `Muted ${payload.mutedUserIds.length} participant(s).`
              : 'All other participants are already muted.',
        });
      }
    };

    const handleAllHandsLowered = (payload: {
      roomId: string;
      byHostId: string;
      loweredUserIds: string[];
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setParticipants((prev) => prev.map((p) => ({ ...p, handRaised: false })));
      if (userId === payload.byHostId) {
        pushToast({
          type: 'success',
          title: 'All Hands Lowered',
          message:
            payload.loweredUserIds.length > 0
              ? `Lowered ${payload.loweredUserIds.length} raised hand(s).`
              : 'No raised hands to lower.',
        });
      } else if (payload.loweredUserIds.includes(userId)) {
        pushToast({
          type: 'info',
          title: 'Hand Lowered',
          message: 'The host lowered all raised hands.',
        });
      }
    };

    const handlePollCreated = (poll: RoomPoll) => {
      if (poll.roomId !== normalizedRoomId) return;
      setPolls((prev) => {
        if (prev.some((p) => p.id === poll.id)) return prev;
        return [poll, ...prev];
      });
      if (!sidePanelOpenRef.current || activeTabRef.current !== 'polls') {
        setUnreadPollsCount((c) => c + 1);
      }
      if (poll.createdBy !== userId) {
        playSoundCue('notification', soundCuesEnabledRef.current);
        pushToast({
          type: 'info',
          title: 'New Room Poll',
          message: `${poll.createdByName}: "${poll.question}"`,
        });
      }
    };

    const handlePollUpdated = (poll: RoomPoll) => {
      if (poll.roomId !== normalizedRoomId) return;
      setPolls((prev) => prev.map((p) => (p.id === poll.id ? poll : p)));
    };

    const handlePollClosed = (poll: RoomPoll) => {
      if (poll.roomId !== normalizedRoomId) return;
      setPolls((prev) => prev.map((p) => (p.id === poll.id ? poll : p)));
    };

    const handleWhiteboardAdded = (element: WhiteboardElement) => {
      setWhiteboardElements((prev) => {
        if (prev.some((el) => el.id === element.id)) {
          return prev.map((el) => (el.id === element.id ? element : el));
        }
        return [...prev, element];
      });
      if (element.authorId !== userId && !whiteboardOpenRef.current) {
        setUnreadBoardUpdates(true);
      }
    };

    const handleWhiteboardUpdated = (element: WhiteboardElement) => {
      setWhiteboardElements((prev) =>
        prev.map((el) => (el.id === element.id ? element : el))
      );
    };

    const handleWhiteboardDeleted = (payload: { roomId: string; elementId: string }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setWhiteboardElements((prev) => prev.filter((el) => el.id !== payload.elementId));
    };

    const handleWhiteboardCleared = (payload: {
      roomId: string;
      clearedBy: string;
      clearedByName: string;
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setWhiteboardElements([]);
      if (payload.clearedBy !== userId) {
        pushToast({
          type: 'info',
          title: 'Whiteboard Cleared',
          message: `${payload.clearedByName} cleared the shared board.`,
        });
      }
    };

    const handleBreakoutState = (payload: {
      roomId: string;
      open: boolean;
      rooms: BreakoutRoom[];
      participants: RoomParticipant[];
    }) => {
      if (payload.roomId !== normalizedRoomId) return;
      setBreakoutOpen(payload.open);
      setBreakoutRooms(payload.rooms || []);
      setParticipants(payload.participants || []);
      setPinnedUserId(null);

      if (payload.open) {
        const mine = (payload.participants || []).find((p) => p.userId === userId);
        const assigned = (payload.rooms || []).find((r) => r.id === mine?.breakoutRoomId);
        pushToast({
          type: 'info',
          title: 'Breakout Sessions Active',
          message: assigned ? `You are in ${assigned.name}.` : 'You are on the Main Stage.',
        });
      } else {
        pushToast({
          type: 'info',
          title: 'Returned to Main Stage',
          message: 'Breakout sessions have ended.',
        });
      }
    };

    const handleBreakoutBroadcast = (payload: BreakoutBroadcastMessage) => {
      if (payload.roomId !== normalizedRoomId) return;
      setBreakoutBroadcast(payload);
      playSoundCue('notification', soundCuesEnabledRef.current);
      if (breakoutBroadcastTimerRef.current !== null) {
        window.clearTimeout(breakoutBroadcastTimerRef.current);
      }
      breakoutBroadcastTimerRef.current = window.setTimeout(() => {
        setBreakoutBroadcast(null);
        breakoutBroadcastTimerRef.current = null;
      }, 10000);
    };

    socket.on('room:admitted', handleAdmitted);
    socket.on('room:denied', handleDenied);
    socket.on('room:participant-joined', handleParticipantJoined);
    socket.on('room:participant-left', handleParticipantLeft);
    socket.on('room:participant-media', handleParticipantMedia);
    socket.on('room:participant-profile', handleParticipantProfile);
    socket.on('room:hand-updated', handleHandUpdated);
    socket.on('room:reaction', handleReaction);
    socket.on('room:muted-all', handleMutedAll);
    socket.on('room:all-hands-lowered', handleAllHandsLowered);
    socket.on('room:poll-created', handlePollCreated);
    socket.on('room:poll-updated', handlePollUpdated);
    socket.on('room:poll-closed', handlePollClosed);
    socket.on('room:whiteboard-added', handleWhiteboardAdded);
    socket.on('room:whiteboard-updated', handleWhiteboardUpdated);
    socket.on('room:whiteboard-deleted', handleWhiteboardDeleted);
    socket.on('room:whiteboard-cleared', handleWhiteboardCleared);
    socket.on('room:breakout-state', handleBreakoutState);
    socket.on('room:breakout-broadcast', handleBreakoutBroadcast);
    socket.on('room:waiting-updated', handleWaitingUpdated);
    socket.on('room:host-changed', handleHostChanged);
    socket.on('room:lock-changed', handleLockChanged);
    socket.on('room:kicked', handleKicked);
    socket.on('room:ended', handleEnded);
    socket.on('chat:message', handleChatMessage);
    socket.on('room:transcript', handleRoomTranscript);
    socket.on('webrtc:offer', handleOffer);
    socket.on('webrtc:answer', handleAnswer);
    socket.on('webrtc:ice-candidate', handleIce);

    return () => {
      socket.off('room:admitted', handleAdmitted);
      socket.off('room:denied', handleDenied);
      socket.off('room:participant-joined', handleParticipantJoined);
      socket.off('room:participant-left', handleParticipantLeft);
      socket.off('room:participant-media', handleParticipantMedia);
      socket.off('room:participant-profile', handleParticipantProfile);
      socket.off('room:hand-updated', handleHandUpdated);
      socket.off('room:reaction', handleReaction);
      socket.off('room:muted-all', handleMutedAll);
      socket.off('room:all-hands-lowered', handleAllHandsLowered);
      socket.off('room:poll-created', handlePollCreated);
      socket.off('room:poll-updated', handlePollUpdated);
      socket.off('room:poll-closed', handlePollClosed);
      socket.off('room:whiteboard-added', handleWhiteboardAdded);
      socket.off('room:whiteboard-updated', handleWhiteboardUpdated);
      socket.off('room:whiteboard-deleted', handleWhiteboardDeleted);
      socket.off('room:whiteboard-cleared', handleWhiteboardCleared);
      socket.off('room:breakout-state', handleBreakoutState);
      socket.off('room:breakout-broadcast', handleBreakoutBroadcast);
      socket.off('room:waiting-updated', handleWaitingUpdated);
      socket.off('room:host-changed', handleHostChanged);
      socket.off('room:lock-changed', handleLockChanged);
      socket.off('room:kicked', handleKicked);
      socket.off('room:ended', handleEnded);
      socket.off('chat:message', handleChatMessage);
      socket.off('room:transcript', handleRoomTranscript);
      socket.off('webrtc:offer', handleOffer);
      socket.off('webrtc:answer', handleAnswer);
      socket.off('webrtc:ice-candidate', handleIce);
    };
  }, [
    cleanupPeers,
    createPeerConnection,
    getOutgoingStream,
    media,
    navigate,
    normalizedRoomId,
    pushToast,
    showFinalCaptionBanner,
    socket,
    userId,
  ]);

  const handleJoinMeeting = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!socket || socketStatus !== 'connected') {
      pushToast({
        type: 'warning',
        title: 'Connecting',
        message: 'Waiting for signaling connection...',
      });
      return;
    }

    setJoining(true);
    try {
      if (roomSummary?.requiresPasscode) {
        await verifyRoomPasscode(normalizedRoomId, passcodeInput);
      }

      socket.emit(
        'room:join',
        {
          roomId: normalizedRoomId,
          passcode: passcodeInput || undefined,
          mediaState: media.mediaState,
          avatar: normalizeUserAvatarConfig(preferences.avatar),
          statusBadge: normalizeParticipantStatus(preferences.statusBadge),
        },
        (res: {
          ok: boolean;
          status?: 'joined' | 'waiting';
          error?: string;
          room?: RoomSummary;
          hostId?: string;
          participants?: RoomParticipant[];
          waiting?: WaitingGuest[];
          messages?: ChatMessage[];
          transcript?: TranscriptEntry[];
          polls?: RoomPoll[];
          whiteboard?: WhiteboardElement[];
          breakoutOpen?: boolean;
          breakoutRooms?: BreakoutRoom[];
        }) => {
          setJoining(false);
          if (!res?.ok) {
            pushToast({
              type: 'error',
              title: 'Cannot Join Meeting',
              message: res?.error || 'Room rejected join request.',
            });
            return;
          }

          if (res.status === 'waiting') {
            setStage('waiting');
            return;
          }

          const nextBreakoutOpen = Boolean(res.breakoutOpen);
          const joinedList = res.participants || [];
          joinedAtRef.current = Date.now();
          if (res.room) setRoomSummary(res.room);
          if (res.hostId) setHostId(res.hostId);
          setParticipants(joinedList);
          setWaiting(res.waiting || []);
          setMessages(res.messages || []);
          setPolls(res.polls || []);
          setWhiteboardElements(res.whiteboard || []);
          setTranscriptEntries(res.transcript || []);
          setBreakoutOpen(nextBreakoutOpen);
          setBreakoutRooms(res.breakoutRooms || []);
          setStage('active');
          playSoundCue('connected', soundCuesEnabledRef.current);

          const outgoingStream = getOutgoingStream();
          const myJoined = joinedList.find((p) => p.userId === userId);
          const myScope = nextBreakoutOpen ? (myJoined?.breakoutRoomId ?? null) : null;
          for (const peer of joinedList) {
            if (peer.userId === userId) continue;
            if (nextBreakoutOpen && (peer.breakoutRoomId ?? null) !== myScope) continue;
            createPeerConnection(peer.userId, outgoingStream);
          }
        }
      );
    } catch (err) {
      setJoining(false);
      pushToast({
        type: 'error',
        title: 'Verification Failed',
        message: err instanceof Error ? err.message : 'Incorrect passcode.',
      });
    }
  };

  const emitMediaStateUpdate = (nextMediaState: typeof media.mediaState) => {
    if (stage !== 'active' || !socket) return;
    socket.emit('room:media-state', {
      roomId: normalizedRoomId,
      mediaState: nextMediaState,
    });
  };

  const handleToggleAudio = () => {
    const nextAudio = media.toggleAudio();
    emitMediaStateUpdate({ ...media.mediaState, audioEnabled: nextAudio });
  };

  const handleToggleVideo = () => {
    const nextVideo = media.toggleVideo();
    emitMediaStateUpdate({ ...media.mediaState, videoEnabled: nextVideo });
  };

  const handleToggleScreenShare = async () => {
    if (media.mediaState.screenSharing) {
      const cameraTrack = media.stopScreenShare();
      const restoredStream = effectiveStreamRef.current || media.localStream;
      const restoredTrack =
        background.config.mode !== 'none'
          ? restoredStream?.getVideoTracks()[0] || cameraTrack
          : cameraTrack;
      for (const engine of peerEnginesRef.current.values()) {
        await engine.replaceTrack('video', restoredTrack, restoredStream || undefined);
      }
      emitMediaStateUpdate({ ...media.mediaState, screenSharing: false });
      return;
    }

    const display = await media.startScreenShare();
    const screenTrack = display?.getVideoTracks()[0];
    if (!screenTrack) return;

    for (const engine of peerEnginesRef.current.values()) {
      await engine.replaceTrack('video', screenTrack, display);
    }
    emitMediaStateUpdate({ ...media.mediaState, screenSharing: true });

    screenTrack.onended = () => {
      const cameraTrack = media.stopScreenShare();
      const restoredStream = effectiveStreamRef.current || media.localStream;
      const restoredTrack =
        background.config.mode !== 'none'
          ? restoredStream?.getVideoTracks()[0] || cameraTrack
          : cameraTrack;
      for (const engine of peerEnginesRef.current.values()) {
        void engine.replaceTrack('video', restoredTrack, restoredStream || undefined);
      }
      emitMediaStateUpdate({
        ...media.mediaState,
        screenSharing: false,
      });
    };
  };

  const handleSwitchAudio = async (deviceId: string) => {
    const track = await media.switchAudioInput(deviceId);
    if (track && !noiseSuppression.isActive) {
      for (const engine of peerEnginesRef.current.values()) {
        await engine.replaceTrack('audio', track, media.localStream || undefined);
      }
    }
  };

  const handleSwitchVideo = async (deviceId: string) => {
    const track = await media.switchVideoInput(deviceId);
    if (track && !media.mediaState.screenSharing && background.config.mode === 'none') {
      for (const engine of peerEnginesRef.current.values()) {
        await engine.replaceTrack('video', track, media.localStream || undefined);
      }
    }
  };

  const persistCurrentRoomRecord = useCallback(
    (overrideNotes?: GeneratedMeetingNotes | null) => {
      if (!joinedAtRef.current) return;
      const historyId = `room-${normalizedRoomId}-${joinedAtRef.current}`;
      const activeNotes = overrideNotes !== undefined ? overrideNotes : meetingNotes;
      if (transcriptEntries.length === 0 && !activeNotes) return;

      const durationSec = Math.max(1, Math.floor((Date.now() - joinedAtRef.current) / 1000));
      saveRecord({
        historyId,
        kind: 'room',
        targetId: normalizedRoomId,
        title: roomSummary?.title || normalizedRoomId,
        startedAt: joinedAtRef.current,
        updatedAt: Date.now(),
        durationSec,
        participants: participants.map((p) => p.displayName),
        transcriptEntries,
        notes: activeNotes,
      });
    },
    [meetingNotes, normalizedRoomId, participants, roomSummary?.title, saveRecord, transcriptEntries]
  );

  const recordingSources = useMemo<RecordingParticipantSource[]>(() => {
    const localVideo = media.mediaState.screenSharing
      ? media.screenStream
      : background.effectiveStream;
    const list: RecordingParticipantSource[] = [
      {
        id: userId || 'local',
        name: preferences.displayName,
        audioStream: noiseSuppression.effectiveStream,
        videoStream: localVideo,
      },
    ];
    for (const peer of visibleRemoteParticipants) {
      const remoteStream = remoteStreams[peer.userId] || null;
      list.push({
        id: peer.userId,
        name: peer.displayName,
        audioStream: remoteStream,
        videoStream: remoteStream,
      });
    }
    return list;
  }, [
    background.effectiveStream,
    media.mediaState.screenSharing,
    media.screenStream,
    noiseSuppression.effectiveStream,
    preferences.displayName,
    remoteStreams,
    userId,
    visibleRemoteParticipants,
  ]);

  const recorder = useCallRecorder({
    sessionTitle: roomSummary?.title || normalizedRoomId || 'NEXORA Meeting',
    roomId: normalizedRoomId,
    sessionToken: sessionToken || undefined,
    sources: recordingSources,
    transcriptEntries,
    autoUploadToCloud: true,
    onSaved: (filename) => {
      pushToast({
        type: 'success',
        title: 'Recording Downloaded',
        message: `Saved ${filename} to your device.`,
      });
    },
    onCloudUploaded: (rec) => {
      pushToast({
        type: 'success',
        title: 'Cloud Recording Stored',
        message: `Saved "${rec.title}" with audio transcript attachment.`,
      });
    },
    onError: (message) => {
      pushToast({
        type: 'error',
        title: 'Recording Error',
        message,
      });
    },
  });

  const handleLeaveMeeting = () => {
    if (recorder.isRecording) {
      recorder.stopRecording();
    }
    if (stage === 'active' && joinedAtRef.current) {
      playSoundCue('ended', soundCuesEnabledRef.current);
      const historyId = `room-${normalizedRoomId}-${joinedAtRef.current}`;
      const durationSec = Math.max(1, Math.floor((Date.now() - joinedAtRef.current) / 1000));
      recordHistory({
        id: historyId,
        kind: 'room',
        targetId: normalizedRoomId,
        title: roomSummary?.title || normalizedRoomId,
        direction: hostId === userId ? 'hosted' : 'joined',
        status: 'completed',
        startedAt: joinedAtRef.current,
        durationSec,
      });
      persistCurrentRoomRecord();
    }
    socket?.emit('room:leave', { roomId: normalizedRoomId });
    cleanupPeers();
    media.stopAllMedia();
    navigate('/');
  };

  const handleCopyInvite = async () => {
    const url = `${window.location.origin}/room/${normalizedRoomId}`;
    const ok = await copyTextToClipboard(url);
    if (ok) {
      setCopiedInvite(true);
      setTimeout(() => setCopiedInvite(false), 2000);
    }
  };

  const handleShareInvite = async () => {
    const url = `${window.location.origin}/room/${normalizedRoomId}`;
    if (navigator.share) {
      try {
        await navigator.share({
          title: roomSummary?.title || 'NEXORA Meeting',
          text: `Join my NEXORA meeting (${normalizedRoomId})`,
          url,
        });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    await handleCopyInvite();
  };

  const handleSendMessage = (text: string, attachment?: Omit<ChatAttachment, 'id'>) => {
    socket?.emit('chat:send', { roomId: normalizedRoomId, text, attachment });
  };

  const handleCreatePoll = (input: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => {
    socket?.emit(
      'room:poll-create',
      {
        roomId: normalizedRoomId,
        question: input.question,
        options: input.options,
        allowMultiple: input.allowMultiple,
      },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Poll Error',
            message: res.error || 'Could not create poll.',
          });
        }
      }
    );
  };

  const handleVotePoll = (pollId: string, optionId: string) => {
    socket?.emit(
      'room:poll-vote',
      { roomId: normalizedRoomId, pollId, optionId },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Vote Failed',
            message: res.error || 'Unable to record vote.',
          });
        }
      }
    );
  };

  const handleClosePoll = (pollId: string) => {
    socket?.emit(
      'room:poll-close',
      { roomId: normalizedRoomId, pollId },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Close Poll Failed',
            message: res.error || 'Unable to close poll.',
          });
        }
      }
    );
  };

  const handleToggleWhiteboard = () => {
    setWhiteboardOpen((open) => !open);
    setUnreadBoardUpdates(false);
  };

  const handleAddWhiteboardElement = (input: WhiteboardElementInput) => {
    const now = Date.now();
    const optimistic: WhiteboardElement = {
      ...input,
      authorId: userId,
      authorName: preferences.displayName,
      createdAt: now,
      updatedAt: now,
    } as WhiteboardElement;

    setWhiteboardElements((prev) =>
      prev.some((el) => el.id === input.id) ? prev : [...prev, optimistic]
    );

    socket?.emit(
      'room:whiteboard-add',
      { roomId: normalizedRoomId, element: input },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          setWhiteboardElements((prev) => prev.filter((el) => el.id !== input.id));
          pushToast({
            type: 'error',
            title: 'Whiteboard Error',
            message: res.error || 'Could not add element.',
          });
        }
      }
    );
  };

  const handleUpdateWhiteboardElement = (elementId: string, patch: WhiteboardElementPatch) => {
    setWhiteboardElements((prev) =>
      prev.map((el) => {
        if (el.id !== elementId) return el;
        if (el.kind === 'pen') {
          return { ...el, ...(patch.color ? { color: patch.color } : {}), updatedAt: Date.now() };
        }
        return {
          ...el,
          ...(patch.x !== undefined ? { x: patch.x } : {}),
          ...(patch.y !== undefined ? { y: patch.y } : {}),
          ...(patch.width !== undefined ? { width: patch.width } : {}),
          ...(patch.height !== undefined ? { height: patch.height } : {}),
          ...(patch.color !== undefined ? { color: patch.color } : {}),
          ...(el.kind === 'sticky' && patch.text !== undefined ? { text: patch.text } : {}),
          updatedAt: Date.now(),
        };
      })
    );

    socket?.emit('room:whiteboard-update', {
      roomId: normalizedRoomId,
      elementId,
      patch,
    });
  };

  const handleDeleteWhiteboardElement = (elementId: string) => {
    setWhiteboardElements((prev) => prev.filter((el) => el.id !== elementId));
    socket?.emit('room:whiteboard-delete', {
      roomId: normalizedRoomId,
      elementId,
    });
  };

  const handleClearWhiteboard = () => {
    setWhiteboardElements([]);
    socket?.emit('room:whiteboard-clear', {
      roomId: normalizedRoomId,
    });
  };

  const handleSaveWhiteboardSnapshot = () => {
    saveWhiteboardSnapshot({
      roomId: normalizedRoomId,
      title: roomSummary?.title || `Room ${normalizedRoomId}`,
      elements: whiteboardElements,
    });
    pushToast({
      type: 'success',
      title: 'Whiteboard Saved',
      message: 'Snapshot saved to local browser storage & JSON backup.',
    });
  };

  const handleConfigureBreakoutRooms = (
    rooms: Array<{ id?: string; name: string; assignedUserIds?: string[] }>,
    autoAssign = false
  ) => {
    socket?.emit(
      'room:breakout-configure',
      { roomId: normalizedRoomId, rooms, autoAssign },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Breakout Error',
            message: res.error || 'Unable to configure breakout rooms.',
          });
        }
      }
    );
  };

  const handleToggleBreakoutRooms = (open: boolean) => {
    socket?.emit(
      'room:breakout-toggle',
      { roomId: normalizedRoomId, open },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Breakout Error',
            message: res.error || 'Unable to update breakout session status.',
          });
        }
      }
    );
  };

  const handleMoveBreakoutParticipant = (
    targetUserId: string,
    targetBreakoutId: string | null
  ) => {
    socket?.emit(
      'room:breakout-move',
      {
        roomId: normalizedRoomId,
        targetUserId,
        breakoutRoomId: targetBreakoutId,
      },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Move Failed',
            message: res.error || 'Unable to move participant.',
          });
        }
      }
    );
  };

  const handleBroadcastBreakout = (message: string) => {
    socket?.emit(
      'room:breakout-broadcast',
      { roomId: normalizedRoomId, message },
      (res?: { ok?: boolean; error?: string }) => {
        if (res && res.ok === false) {
          pushToast({
            type: 'error',
            title: 'Broadcast Failed',
            message: res.error || 'Unable to broadcast message.',
          });
        }
      }
    );
  };

  const handleTogglePictureInPicture = async () => {
    try {
      if (document.pictureInPictureElement) {
        await document.exitPictureInPicture();
        return;
      }
      if (!document.pictureInPictureEnabled) {
        pushToast({
          type: 'warning',
          title: 'Picture-in-Picture Unavailable',
          message: 'Your browser does not allow Picture-in-Picture in this window.',
        });
        return;
      }
      const videos = Array.from(
        containerRef.current?.querySelectorAll('video') || []
      ) as HTMLVideoElement[];
      const targetVideo =
        videos.find((el) => {
          const stream = el.srcObject;
          return (
            !el.muted &&
            stream instanceof MediaStream &&
            stream.getVideoTracks().some((t) => t.readyState === 'live') &&
            el.readyState >= 1
          );
        }) ||
        videos.find((el) => {
          const stream = el.srcObject;
          return (
            stream instanceof MediaStream &&
            stream.getVideoTracks().some((t) => t.readyState === 'live') &&
            el.readyState >= 1
          );
        });

      if (!targetVideo || typeof targetVideo.requestPictureInPicture !== 'function') {
        pushToast({
          type: 'warning',
          title: 'No Active Video Feed',
          message: 'Turn on a camera or screen share before launching Picture-in-Picture.',
        });
        return;
      }
      await targetVideo.requestPictureInPicture();
    } catch {
      pushToast({
        type: 'warning',
        title: 'Picture-in-Picture Blocked',
        message: 'Could not open floating browser Picture-in-Picture window.',
      });
    }
  };

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement && containerRef.current) {
        await containerRef.current.requestFullscreen();
        setIsFullscreen(true);
      } else if (document.fullscreenElement) {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore
    }
  };

  const openPanelTab = (tab: SideTab) => {
    if (sidePanelOpen && activeTab === tab) {
      setSidePanelOpen(false);
      return;
    }
    setActiveTab(tab);
    setSidePanelOpen(true);
    if (tab === 'chat') {
      setUnreadCount(0);
    }
    if (tab === 'polls') {
      setUnreadPollsCount(0);
    }
  };

  const localParticipant = participants.find((p) => p.userId === userId);
  const localHandRaised = Boolean(localParticipant?.handRaised);
  const raisedHandsCount = participants.filter((p) => p.handRaised).length;

  const handleToggleHand = () => {
    if (stage !== 'active' || !socket) return;
    const nextRaised = !localHandRaised;
    setParticipants((prev) =>
      prev.map((p) => (p.userId === userId ? { ...p, handRaised: nextRaised } : p))
    );
    socket.emit('room:hand', { roomId: normalizedRoomId, raised: nextRaised });
  };

  const handleSendReaction = (emoji: string) => {
    if (stage !== 'active' || !socket) return;
    socket.emit('room:reaction', { roomId: normalizedRoomId, emoji });
    setReactionsOpen(false);
  };

  const handleTogglePin = (targetUserId: string) => {
    setPinnedUserId((prev) => {
      const next = prev === targetUserId ? null : targetUserId;
      if (next) {
        setLayoutMode('spotlight');
      }
      return next;
    });
  };

  const handleToggleLayout = () => {
    setLayoutMode((prev) => (prev === 'gallery' ? 'spotlight' : 'gallery'));
  };

  const handleToggleCaptions = () => {
    setCaptionsVisible((prev) => {
      const next = !prev;
      if (transcription.supported) {
        transcription.setEnabled(next);
      }
      if (next && !sidePanelOpen) {
        openPanelTab('transcript');
      }
      return next;
    });
  };

  const handleToggleTranscriptionInPanel = () => {
    const next = !transcription.enabled;
    transcription.setEnabled(next);
    if (next) {
      setCaptionsVisible(true);
    }
  };

  const remoteInterimList = Object.values(remoteInterims);
  const activeCaption: ActiveCaptionLine | null = transcription.interimText.trim()
    ? {
        speakerName: 'You',
        text: transcription.interimText.trim(),
        isInterim: true,
        isSelf: true,
      }
    : remoteInterimList.length > 0
    ? {
        speakerName: remoteInterimList[remoteInterimList.length - 1].senderName,
        text: remoteInterimList[remoteInterimList.length - 1].text,
        isInterim: true,
        isSelf: false,
      }
    : recentFinalCaption;

  const handleGenerateNotes = async () => {
    if (!sessionToken) {
      setNotesError('Session token unavailable. Please wait for reconnection.');
      return;
    }
    if (transcriptEntries.length === 0 && messages.length === 0) {
      setNotesError('Capture transcript dialogue or send chat messages first.');
      return;
    }
    setNotesLoading(true);
    setNotesError(null);
    try {
      const generated = await generateMeetingNotesApi(sessionToken, {
        sessionTitle: roomSummary?.title || `NEXORA Room ${normalizedRoomId}`,
        sessionType: 'room',
        participants: participants.map((p) => p.displayName),
        durationSec: elapsedSec,
        transcriptEntries: transcriptEntries.map((e) => ({
          senderName: e.senderId === userId ? preferences.displayName : e.senderName,
          text: e.text,
          timestamp: e.timestamp,
        })),
        chatMessages: messages.map((m) => ({
          senderName: m.senderId === userId ? preferences.displayName : m.senderName,
          text: m.text,
          timestamp: m.timestamp,
        })),
      });
      setMeetingNotes(generated);
      persistCurrentRoomRecord(generated);
      pushToast({
        type: 'success',
        title: 'AI Meeting Notes Ready',
        message: `Extracted ${generated.actionItems.length} action item(s) and ${generated.keyDecisions.length} decision(s).`,
      });
    } catch (err) {
      setNotesError(err instanceof Error ? err.message : 'Unable to generate meeting notes.');
    } finally {
      setNotesLoading(false);
    }
  };

  const handleToggleNoteActionItem = (actionId: string) => {
    setMeetingNotes((prev) => {
      if (!prev) return prev;
      const next: GeneratedMeetingNotes = {
        ...prev,
        actionItems: prev.actionItems.map((item) =>
          item.id === actionId ? { ...item, completed: !item.completed } : item
        ),
      };
      persistCurrentRoomRecord(next);
      return next;
    });
  };

  const roomTheme = useMemo(
    () => normalizeRoomThemeConfig(preferences.roomTheme),
    [preferences.roomTheme]
  );
  const themeAppearance = useMemo(
    () => resolveRoomThemeAppearance(roomTheme),
    [roomTheme]
  );
  const hasCustomRoomTheme =
    roomTheme.accentId !== DEFAULT_ROOM_THEME.accentId ||
    roomTheme.wallpaperId !== DEFAULT_ROOM_THEME.wallpaperId;

  const handleChangeRoomTheme = (nextTheme: RoomThemeConfig) => {
    void updatePreferences({ roomTheme: nextTheme });
  };

  const currentAvatar = normalizeUserAvatarConfig(preferences.avatar);
  const currentStatusBadge = normalizeParticipantStatus(preferences.statusBadge);

  const handleChangeAvatar = (nextAvatar: UserAvatarConfig) => {
    const normalized = normalizeUserAvatarConfig(nextAvatar);
    void updatePreferences({ avatar: normalized });
    if (stage === 'active' && socket) {
      setParticipants((prev) =>
        prev.map((p) => (p.userId === userId ? { ...p, avatar: normalized } : p))
      );
      socket.emit('room:profile-update', {
        roomId: normalizedRoomId,
        avatar: normalized,
      });
    }
  };

  const handleChangeStatusBadge = (nextStatus: ParticipantStatusBadge) => {
    const normalized = normalizeParticipantStatus(nextStatus);
    void updatePreferences({ statusBadge: normalized });
    if (stage === 'active' && socket) {
      setParticipants((prev) =>
        prev.map((p) => (p.userId === userId ? { ...p, statusBadge: normalized } : p))
      );
      socket.emit('room:profile-update', {
        roomId: normalizedRoomId,
        statusBadge: normalized,
      });
    }
  };

  const renderRoomBackdrop = () => (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div
        className="absolute inset-0 bg-cover bg-center"
        style={{
          backgroundImage: themeAppearance.wallpaperMeshBackground,
          filter: themeAppearance.blurPx > 0 ? `blur(${themeAppearance.blurPx}px)` : undefined,
          transform: themeAppearance.blurPx > 0 ? 'scale(1.06)' : undefined,
        }}
      />
      {themeAppearance.wallpaperImageUrl && (
        <img
          src={themeAppearance.wallpaperImageUrl}
          alt=""
          referrerPolicy="no-referrer"
          className="absolute inset-0 h-full w-full object-cover"
          style={{
            filter: themeAppearance.blurPx > 0 ? `blur(${themeAppearance.blurPx}px)` : undefined,
            transform: themeAppearance.blurPx > 0 ? 'scale(1.06)' : undefined,
          }}
        />
      )}
      <div
        className="absolute inset-0"
        style={{ backgroundColor: `rgba(7, 9, 19, ${themeAppearance.scrimOpacity})` }}
      />
      <div
        className="absolute inset-0"
        style={{ backgroundImage: themeAppearance.ambientGlowGradient }}
      />
    </div>
  );

  useCallKeyboardShortcuts(stage === 'active', {
    onToggleAudio: handleToggleAudio,
    onToggleVideo: handleToggleVideo,
    onToggleScreenShare: () => void handleToggleScreenShare(),
    onToggleHand: handleToggleHand,
    onToggleChat: () => openPanelTab('chat'),
    onToggleParticipants: () => openPanelTab('participants'),
    onToggleTranscript: () => openPanelTab('transcript'),
    onToggleNotes: () => openPanelTab('notes'),
    onToggleRecord: recorder.toggleRecording,
    onToggleLayout: handleToggleLayout,
    onToggleTheme: () => setThemeOpen((open) => !open),
    onToggleWhiteboard: handleToggleWhiteboard,
    onToggleFullscreen: () => void toggleFullscreen(),
    onToggleHelp: () => setShortcutsOpen((open) => !open),
  });

  if (stage === 'loading') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#070913] p-6 text-slate-200">
        <NexoraLogo />
        <p className="mt-4 text-sm text-slate-400">Verifying meeting room...</p>
      </div>
    );
  }

  if (stage === 'error') {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-[#070913] p-6 text-center text-slate-100">
        <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#0D1221] p-8">
          <AlertTriangle className="mx-auto h-10 w-10 text-amber-400" />
          <h1 className="mt-4 font-display text-xl font-semibold">Room Unavailable</h1>
          <p className="mt-2 text-sm text-slate-400">{roomError}</p>
          <div className="mt-6 flex justify-center gap-3">
            <Link
              to="/"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  if (stage === 'prejoin' || stage === 'waiting') {
    return (
      <div className="relative flex min-h-screen flex-col overflow-hidden bg-[#070913] text-slate-100">
        {renderRoomBackdrop()}
        <div
          aria-hidden="true"
          className="relative z-10 h-0.5 w-full shrink-0"
          style={{ backgroundImage: themeAppearance.accentGradient }}
        />
        <header className="relative z-10 flex h-16 items-center justify-between border-b border-white/10 bg-[#0B0F1A]/75 px-4 sm:px-8 backdrop-blur-md">
          <Link to="/" onClick={handleLeaveMeeting}>
            <NexoraLogo />
          </Link>
          <div className="flex items-center gap-4">
            <button
              type="button"
              onClick={() => setThemeOpen(true)}
              aria-label="Customize room theme"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                hasCustomRoomTheme
                  ? 'border-cyan-400/50 bg-[#12182B]/90 text-cyan-200 hover:bg-[#19213A]'
                  : 'border-white/10 bg-[#12182B]/90 text-slate-200 hover:bg-[#19213A]'
              }`}
            >
              <Palette className="h-3.5 w-3.5" />
              <span>Theme</span>
            </button>
            <Link
              to="/"
              onClick={handleLeaveMeeting}
              className="text-xs font-medium text-slate-300 hover:text-slate-100 transition-colors"
            >
              Back to Dashboard
            </Link>
          </div>
        </header>

        <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 items-center px-4 py-8 sm:px-8">
          <div className="grid w-full grid-cols-1 gap-8 lg:grid-cols-12 items-center">
            <div className="space-y-4 lg:col-span-7">
              <VideoTile
                stream={background.effectiveStream}
                audioLevelStream={noiseSuppression.effectiveStream}
                name={preferences.displayName}
                avatar={currentAvatar}
                statusBadge={currentStatusBadge}
                isLocal
                muted
                audioEnabled={media.mediaState.audioEnabled}
                videoEnabled={media.mediaState.videoEnabled}
                className="aspect-video w-full"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#0D1221] p-3.5">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleToggleAudio}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                      media.mediaState.audioEnabled
                        ? 'border-white/10 bg-[#12182B] text-slate-100'
                        : 'border-rose-500/40 bg-rose-500/20 text-rose-200'
                    }`}
                  >
                    {media.mediaState.audioEnabled ? (
                      <Mic className="h-4 w-4" />
                    ) : (
                      <MicOff className="h-4 w-4" />
                    )}
                    <span>{media.mediaState.audioEnabled ? 'Mic On' : 'Mic Muted'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleToggleVideo}
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-medium transition-colors ${
                      media.mediaState.videoEnabled
                        ? 'border-white/10 bg-[#12182B] text-slate-100'
                        : 'border-rose-500/40 bg-rose-500/20 text-rose-200'
                    }`}
                  >
                    {media.mediaState.videoEnabled ? (
                      <Video className="h-4 w-4" />
                    ) : (
                      <VideoOff className="h-4 w-4" />
                    )}
                    <span>{media.mediaState.videoEnabled ? 'Cam On' : 'Cam Off'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                  <div className="hidden sm:block w-36">
                    <AudioLevelIndicator
                      variant="meter"
                      level={localMicLevel}
                      peakLevel={localMicPeak}
                      active={media.mediaState.audioEnabled}
                      db={localMicDb}
                      label="Mic"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={noiseSuppression.toggleSuppression}
                    aria-label={
                      noiseSuppression.isActive
                        ? 'Disable noise suppression'
                        : 'Enable noise suppression'
                    }
                    aria-pressed={noiseSuppression.isActive}
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      noiseSuppression.isActive
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                        : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
                    }`}
                  >
                    <AudioLines className="h-3.5 w-3.5" />
                    <span>{noiseSuppression.isActive ? 'Noise Filter' : 'Raw Audio'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setEffectsOpen(true)}
                    aria-label="Background effects"
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      effectActive
                        ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                        : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Effects</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarOpen(true)}
                    aria-label="Customize avatar and status badge"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                  >
                    <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
                    <span>Avatar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setThemeOpen(true)}
                    aria-label="Room theme customizer"
                    className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                      hasCustomRoomTheme
                        ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                        : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
                    }`}
                  >
                    <Palette className="h-3.5 w-3.5" />
                    <span>Theme</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDevicesOpen(true)}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A]"
                  >
                    <Settings2 className="h-3.5 w-3.5" />
                    <span>Devices</span>
                  </button>
                </div>
              </div>

              {media.permissionError && (
                <p className="rounded-xl border border-amber-500/25 bg-amber-500/10 px-4 py-3 text-xs text-amber-200">
                  {media.permissionError}
                </p>
              )}
            </div>

            <div className="rounded-2xl border border-white/10 bg-[#0D1221]/90 p-6 sm:p-8 backdrop-blur-md lg:col-span-5">
              {stage === 'waiting' ? (
                <div className="space-y-4 text-center">
                  <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-cyan-500/30 bg-cyan-500/10 text-cyan-300">
                    <Lock className="h-5 w-5" />
                  </div>
                  <h1 className="font-display text-xl font-semibold">Waiting for Admission</h1>
                  <p className="text-sm text-slate-400">
                    The host has enabled a waiting room for{' '}
                    <span className="font-medium text-slate-200">{roomSummary?.title}</span>.
                    You will join automatically once admitted.
                  </p>
                  <button
                    type="button"
                    onClick={handleLeaveMeeting}
                    className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center rounded-xl border border-white/10 bg-[#12182B] px-4 py-2.5 text-sm font-medium text-slate-200 hover:bg-[#19213A]"
                  >
                    Cancel & Return
                  </button>
                </div>
              ) : (
                <form onSubmit={(e) => void handleJoinMeeting(e)} className="space-y-5">
                  <div>
                    <p className="font-mono text-xs text-indigo-300">{normalizedRoomId}</p>
                    <h1 className="mt-1 font-display text-2xl font-semibold text-slate-100">
                      {roomSummary?.title || 'Ready to join'}
                    </h1>
                    <p className="mt-1.5 text-xs text-slate-400">
                      {roomSummary?.participantCount || 0} participant(s) currently in room
                      {roomSummary?.waitingRoomEnabled ? ' · Waiting room active' : ''}
                    </p>
                  </div>

                  <div>
                    <p className="mb-1 text-xs text-slate-400">Joining as</p>
                    <p className="rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2.5 text-sm font-medium text-slate-100">
                      {preferences.displayName}
                    </p>
                  </div>

                  {roomSummary?.requiresPasscode && (
                    <div>
                      <label
                        htmlFor="join-passcode"
                        className="mb-1.5 block text-xs font-medium text-slate-300"
                      >
                        Room Passcode Required
                      </label>
                      <input
                        id="join-passcode"
                        type="password"
                        required
                        value={passcodeInput}
                        onChange={(e) => setPasscodeInput(e.target.value)}
                        placeholder="Enter room passcode"
                        className="min-h-[44px] w-full rounded-xl border border-white/10 bg-[#12182B] px-3.5 text-sm text-slate-100 focus:border-indigo-500 focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={joining || socketStatus !== 'connected'}
                    style={{ backgroundImage: themeAppearance.accentGradient }}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium text-white shadow-sm hover:opacity-95 disabled:opacity-50 transition-opacity"
                  >
                    <Video className="h-4 w-4" />
                    <span>{joining ? 'Joining...' : 'Join Meeting'}</span>
                  </button>
                </form>
              )}
            </div>
          </div>
        </main>

        <BackgroundEffectsPanel
          open={effectsOpen}
          onClose={() => setEffectsOpen(false)}
          config={background.config}
          customImageUrl={background.customImageUrl}
          hasActiveCamera={
            media.mediaState.videoEnabled &&
            Boolean(media.localStream?.getVideoTracks().some((t) => t.readyState === 'live'))
          }
          error={background.error}
          onSelectMode={background.setMode}
          onChangeBlurIntensity={background.setBlurIntensity}
          onSelectPreset={background.selectPreset}
          onSelectCustomImage={background.selectCustomImage}
          onUploadCustomImage={(file) => {
            background.uploadCustomImage(file);
          }}
          onClearCustomImage={background.clearCustomImage}
        />

        <DeviceSettingsPanel
          open={devicesOpen}
          onClose={() => setDevicesOpen(false)}
          audioInputs={media.audioInputs}
          videoInputs={media.videoInputs}
          audioOutputs={media.audioOutputs}
          selectedAudioInput={media.selectedAudioInput}
          selectedVideoInput={media.selectedVideoInput}
          selectedAudioOutput={media.selectedAudioOutput}
          onSelectAudioInput={(id) => void handleSwitchAudio(id)}
          onSelectVideoInput={(id) => void handleSwitchVideo(id)}
          onSelectAudioOutput={media.setAudioOutput}
          audioLevelStream={noiseSuppression.effectiveStream}
          audioEnabled={media.mediaState.audioEnabled}
          noiseSuppressionMode={noiseSuppression.mode}
          noiseSuppressionActive={noiseSuppression.isProcessing}
          noiseGateOpen={noiseSuppression.gateOpen}
          onSelectNoiseSuppressionMode={noiseSuppression.setMode}
        />

        <RoomThemePanel
          open={themeOpen}
          theme={roomTheme}
          onChangeTheme={handleChangeRoomTheme}
          onClose={() => setThemeOpen(false)}
        />

        <AvatarCustomizerPanel
          open={avatarOpen}
          displayName={preferences.displayName}
          avatar={currentAvatar}
          statusBadge={currentStatusBadge}
          onChangeAvatar={handleChangeAvatar}
          onChangeStatusBadge={handleChangeStatusBadge}
          onClose={() => setAvatarOpen(false)}
        />
      </div>
    );
  }

  // Active Full-Screen Meeting Room
  const remoteParticipants = visibleRemoteParticipants;
  const currentBreakoutRoom = breakoutOpen
    ? breakoutRooms.find((r) => r.id === localBreakoutRoomId) || null
    : null;
  const totalTiles = allVisibleTileIds.length;
  const gridColsClass =
    totalTiles === 1
      ? 'grid-cols-1 max-w-4xl mx-auto'
      : totalTiles === 2
        ? 'grid-cols-1 md:grid-cols-2'
        : totalTiles <= 4
          ? 'grid-cols-1 sm:grid-cols-2'
          : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3';

  const localDisplayStream = media.mediaState.screenSharing
    ? media.screenStream
    : background.effectiveStream;

  const firstQuality = Object.values(peerQualities)[0];

  return (
    <div
      ref={containerRef}
      className="relative flex h-screen flex-col overflow-hidden bg-[#070913] text-slate-100"
    >
      {renderRoomBackdrop()}

      <div
        aria-hidden="true"
        className="relative z-10 h-0.5 w-full shrink-0"
        style={{ backgroundImage: themeAppearance.accentGradient }}
      />

      {/* Top Meeting Header */}
      <header className="relative z-10 flex h-14 shrink-0 items-center justify-between gap-3 border-b border-white/10 bg-[#0B0F1A]/85 px-3 sm:px-5 backdrop-blur-md">
        <div className="flex min-w-0 items-center gap-3">
          <NexoraLogo compact />
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs sm:text-sm">
              <span className="truncate font-medium text-slate-100">
                {roomSummary?.title || 'Meeting Room'}
              </span>
              {locked && <Lock className="h-3.5 w-3.5 shrink-0 text-amber-400" />}
            </div>
            <div className="flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono">{normalizedRoomId}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono tabular-nums">{formatDuration(elapsedSec)}</span>
              {firstQuality && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="inline-flex items-center gap-1 text-emerald-400">
                    <Signal className="h-3 w-3" />
                    <span className="capitalize">{firstQuality.tier}</span>
                  </span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PasskeySecurityBadge compact />
          <button
            type="button"
            onClick={() => setCopilotOpen((open) => !open)}
            aria-label="Toggle AI meeting co-pilot assistant"
            title="AI Meeting Co-Pilot"
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              copilotOpen
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
            }`}
          >
            <Bot className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden lg:inline">Co-Pilot</span>
          </button>

          <button
            type="button"
            onClick={() => setAgendaOpen((open) => !open)}
            aria-label="Toggle meeting agenda and countdown"
            title="Meeting Agenda & Timer"
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              agendaOpen
                ? 'border-indigo-400/50 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
            }`}
          >
            <ListOrdered className="h-3.5 w-3.5 text-indigo-400" />
            <span className="hidden lg:inline">Agenda</span>
          </button>

          <button
            type="button"
            onClick={() => setBreakoutsModalOpen(true)}
            aria-label="Breakout rooms"
            title="Breakout Rooms"
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              breakoutOpen
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
            }`}
          >
            <Split className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Breakouts</span>
            {breakoutOpen && (
              <span className="h-1.5 w-1.5 rounded-full bg-cyan-300" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={() => setAvatarOpen(true)}
            aria-label="Customize avatar and status badge"
            title="Avatar & Status Badge"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden lg:inline">Avatar</span>
          </button>

          <button
            type="button"
            onClick={() => setThemeOpen(true)}
            aria-label="Room theme customizer"
            title="Room Theme Customizer (G)"
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              hasCustomRoomTheme
                ? 'border-cyan-400/50 bg-[#12182B]/90 text-cyan-200 hover:bg-[#19213A]'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
            }`}
          >
            <Palette className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Theme</span>
          </button>

          <button
            type="button"
            onClick={() => setPipOpen((o) => !o)}
            aria-label="Toggle picture-in-picture mini video tile"
            title="Picture-in-Picture Mode"
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
              pipOpen
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
            }`}
          >
            <PictureInPicture2 className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden lg:inline">PiP</span>
          </button>

          <button
            type="button"
            onClick={() => setCloudRecordingsOpen(true)}
            aria-label="Cloud recordings and transcripts"
            title="Cloud Recordings & Transcripts"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            <Cloud className="h-3.5 w-3.5 text-cyan-300" />
            <span className="hidden lg:inline">Cloud Rec</span>
          </button>

          <button
            type="button"
            onClick={handleToggleLayout}
            aria-label={
              layoutMode === 'gallery' ? 'Switch to spotlight layout' : 'Switch to gallery layout'
            }
            title={layoutMode === 'gallery' ? 'Spotlight view (L)' : 'Gallery view (L)'}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            {layoutMode === 'gallery' ? (
              <>
                <PanelLeft className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Spotlight</span>
              </>
            ) : (
              <>
                <LayoutGrid className="h-3.5 w-3.5" />
                <span className="hidden lg:inline">Gallery</span>
              </>
            )}
          </button>

          {layoutMode === 'spotlight' && (
            <button
              type="button"
              onClick={() => setAutoSpotlight((prev) => !prev)}
              aria-label="Toggle auto-spotlight on active speaker"
              aria-pressed={autoSpotlight}
              title="Automatically spotlight active speaker"
              className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                autoSpotlight
                  ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                  : 'border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A]'
              }`}
            >
              <Radio className="h-3.5 w-3.5" />
              <span className="hidden xl:inline">Auto-Follow</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleCopyInvite()}
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            {copiedInvite ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-400" />
                <span className="hidden sm:inline">Invite Copied</span>
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Copy Invite</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={() => void handleShareInvite()}
            aria-label="Share invitation"
            className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors"
          >
            <Share2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePictureInPicture()}
            aria-label="Picture in Picture"
            title="Picture-in-Picture window"
            className="hidden sm:inline-flex min-h-[36px] items-center rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-slate-200 hover:bg-[#19213A] transition-colors"
          >
            <PictureInPicture2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="hidden sm:inline-flex min-h-[36px] items-center rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-slate-200 hover:bg-[#19213A] transition-colors"
          >
            <Keyboard className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="hidden sm:inline-flex min-h-[36px] items-center rounded-xl border border-white/10 bg-[#12182B] px-2.5 py-1.5 text-slate-200 hover:bg-[#19213A] transition-colors"
          >
            {isFullscreen ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
        </div>
      </header>

      {breakoutOpen && (
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/20 bg-cyan-500/10 px-4 py-2 text-xs">
          <div className="flex items-center gap-2 text-cyan-100">
            <Split className="h-3.5 w-3.5 text-cyan-300" />
            <span className="font-medium">
              {currentBreakoutRoom
                ? `Breakout Room: ${currentBreakoutRoom.name}`
                : 'Main Stage · Breakout sessions in progress'}
            </span>
            <span className="font-mono text-[11px] text-cyan-300/90 tabular-nums">
              ({totalTiles} in view)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setBreakoutsModalOpen(true)}
              className="rounded-lg border border-cyan-400/35 bg-[#0D1221]/80 px-2.5 py-1 text-[11px] font-medium text-cyan-100 hover:bg-[#12182B] transition-colors whitespace-nowrap"
            >
              {hostId === userId ? 'Manage Breakouts' : 'View Rooms'}
            </button>
            {hostId === userId ? (
              <button
                type="button"
                onClick={() => handleToggleBreakoutRooms(false)}
                className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-medium text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
              >
                Recall All
              </button>
            ) : (
              currentBreakoutRoom && (
                <button
                  type="button"
                  onClick={() => handleMoveBreakoutParticipant(userId, null)}
                  className="rounded-lg border border-white/15 bg-[#0D1221]/80 px-2.5 py-1 text-[11px] font-medium text-slate-100 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                >
                  Return to Main Stage
                </button>
              )
            )}
          </div>
        </div>
      )}

      {breakoutBroadcast && (
        <div
          role="status"
          aria-live="polite"
          className="relative z-10 flex items-center justify-between gap-3 border-b border-amber-400/30 bg-amber-500/15 px-4 py-2 text-xs text-amber-100"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Megaphone className="h-4 w-4 shrink-0 text-amber-300" />
            <span className="font-semibold text-amber-200 whitespace-nowrap">
              Host Broadcast ({breakoutBroadcast.senderName}):
            </span>
            <span className="truncate">{breakoutBroadcast.message}</span>
          </div>
          <button
            type="button"
            onClick={() => setBreakoutBroadcast(null)}
            aria-label="Dismiss host broadcast"
            className="shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium text-amber-200 hover:bg-amber-400/20"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Content Area: Video Grid + Reactions Overlay + Optional Side Panel */}
      <div className="relative z-10 flex min-h-0 flex-1 overflow-hidden">
        <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden">
          <div className="relative flex-1 overflow-y-auto p-3 sm:p-5">
            <ReactionsOverlay reactions={reactions} />
            {(() => {
              const renderTile = (tileUserId: string, compact = false, extraClass = '') => {
                if (tileUserId === userId) {
                  return (
                    <VideoTile
                      key={userId}
                      stream={localDisplayStream}
                      audioLevelStream={noiseSuppression.effectiveStream}
                      name={preferences.displayName}
                      avatar={currentAvatar}
                      statusBadge={currentStatusBadge}
                      isLocal
                      muted
                      isHost={hostId === userId}
                      handRaised={localHandRaised}
                      activeSpeaker={activeSpeakerId === userId}
                      onAudioActivity={(lvl, spk) => reportAudioActivity(userId, lvl, spk)}
                      pinned={pinnedUserId === userId}
                      onTogglePin={() => handleTogglePin(userId)}
                      audioEnabled={media.mediaState.audioEnabled}
                      videoEnabled={media.mediaState.videoEnabled}
                      screenSharing={media.mediaState.screenSharing}
                      compact={compact}
                      className={extraClass}
                    />
                  );
                }
                const peer = remoteParticipants.find((p) => p.userId === tileUserId);
                if (!peer) return null;
                return (
                  <VideoTile
                    key={peer.userId}
                    stream={remoteStreams[peer.userId] || null}
                    name={peer.displayName}
                    avatar={peer.avatar}
                    statusBadge={peer.statusBadge}
                    isHost={peer.isHost}
                    handRaised={Boolean(peer.handRaised)}
                    activeSpeaker={activeSpeakerId === peer.userId}
                    onAudioActivity={(lvl, spk) => reportAudioActivity(peer.userId, lvl, spk)}
                    pinned={pinnedUserId === peer.userId}
                    onTogglePin={() => handleTogglePin(peer.userId)}
                    audioEnabled={peer.mediaState.audioEnabled}
                    videoEnabled={peer.mediaState.videoEnabled}
                    screenSharing={peer.mediaState.screenSharing}
                    audioOutputId={media.selectedAudioOutput}
                    compact={compact}
                    className={extraClass}
                  />
                );
              };

              const allTileIds = allVisibleTileIds;

              if (whiteboardOpen) {
                return (
                  <div className="flex h-full min-h-0 flex-col gap-3 lg:flex-row lg:gap-4">
                    <div className="min-h-[340px] flex-1">
                      <WhiteboardStage
                        roomTitle={roomSummary?.title || normalizedRoomId}
                        currentUserId={userId}
                        currentUserName={preferences.displayName}
                        elements={whiteboardElements}
                        onAddElement={handleAddWhiteboardElement}
                        onUpdateElement={handleUpdateWhiteboardElement}
                        onDeleteElement={handleDeleteWhiteboardElement}
                        onClearBoard={handleClearWhiteboard}
                        onSaveSnapshot={handleSaveWhiteboardSnapshot}
                        onClose={handleToggleWhiteboard}
                        onNotify={(title, message, type) =>
                          pushToast({ type: type || 'info', title, message })
                        }
                      />
                    </div>
                    <div
                      aria-label="Participant mini video strip"
                      className="flex shrink-0 gap-2.5 overflow-x-auto pb-1 lg:w-60 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:pb-0"
                    >
                      {allTileIds.map((id) => (
                        <div key={id} className="w-40 shrink-0 sm:w-48 lg:w-full">
                          {renderTile(id, true, 'aspect-video w-full')}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              if (layoutMode === 'spotlight' && allTileIds.length > 1) {
                const autoScreenSharer = remoteParticipants.find(
                  (p) => p.mediaState.screenSharing
                )?.userId;
                const activeAutoSpeaker =
                  autoSpotlight && activeSpeakerId && allTileIds.includes(activeSpeakerId)
                    ? activeSpeakerId
                    : null;
                const spotlightId =
                  (pinnedUserId && allTileIds.includes(pinnedUserId) && pinnedUserId) ||
                  autoScreenSharer ||
                  activeAutoSpeaker ||
                  remoteParticipants[0]?.userId ||
                  userId;
                const filmstripIds = allTileIds.filter((id) => id !== spotlightId);

                return (
                  <div className="flex h-full min-h-0 flex-col gap-3 lg:flex-row lg:gap-4">
                    <div className="min-h-[260px] flex-1">
                      {renderTile(spotlightId, false, 'h-full w-full')}
                    </div>
                    <div className="flex shrink-0 gap-2.5 overflow-x-auto pb-1 lg:w-60 lg:flex-col lg:overflow-x-hidden lg:overflow-y-auto lg:pb-0">
                      {filmstripIds.map((id) => (
                        <div key={id} className="w-40 shrink-0 sm:w-48 lg:w-full">
                          {renderTile(id, true, 'aspect-video w-full')}
                        </div>
                      ))}
                    </div>
                  </div>
                );
              }

              return (
                <div className={`grid h-full w-full gap-3 sm:gap-4 ${gridColsClass}`}>
                  {allTileIds.map((id) => renderTile(id, false, 'min-h-[200px]'))}
                </div>
              );
            })()}
          </div>
          <LiveCaptionsBar
            visible={captionsVisible}
            caption={activeCaption}
            listening={transcription.listening && media.mediaState.audioEnabled}
          />
        </div>

        {/* Responsive Side Drawer / Panel */}
        {sidePanelOpen && (
          <aside className="fixed inset-y-14 right-0 z-30 flex w-full max-w-xs flex-col border-l border-white/10 bg-[#0B0F1A]/90 shadow-2xl backdrop-blur-md sm:w-80 lg:static lg:inset-auto">
            <div className="grid grid-cols-5 gap-1 border-b border-white/10 p-1.5">
              <button
                type="button"
                onClick={() => openPanelTab('chat')}
                style={
                  activeTab === 'chat'
                    ? { backgroundImage: themeAppearance.accentGradient }
                    : undefined
                }
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'chat'
                    ? 'text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Chat
              </button>
              <button
                type="button"
                onClick={() => openPanelTab('participants')}
                style={
                  activeTab === 'participants'
                    ? { backgroundImage: themeAppearance.accentGradient }
                    : undefined
                }
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'participants'
                    ? 'text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                People ({participants.length})
              </button>
              <button
                type="button"
                onClick={() => openPanelTab('polls')}
                style={
                  activeTab === 'polls'
                    ? { backgroundImage: themeAppearance.accentGradient }
                    : undefined
                }
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'polls'
                    ? 'text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Polls
              </button>
              <button
                type="button"
                onClick={() => openPanelTab('transcript')}
                style={
                  activeTab === 'transcript'
                    ? { backgroundImage: themeAppearance.accentGradient }
                    : undefined
                }
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'transcript'
                    ? 'text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Live
              </button>
              <button
                type="button"
                onClick={() => openPanelTab('notes')}
                style={
                  activeTab === 'notes'
                    ? { backgroundImage: themeAppearance.accentGradient }
                    : undefined
                }
                className={`rounded-lg py-1.5 text-[11px] font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'notes'
                    ? 'text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Notes
              </button>
            </div>

            <div className="min-h-0 flex-1">
              {activeTab === 'chat' ? (
                <RoomChatPanel
                  messages={messages}
                  currentUserId={userId}
                  onSendMessage={handleSendMessage}
                  onClose={() => setSidePanelOpen(false)}
                />
              ) : activeTab === 'participants' ? (
                <RoomParticipantsPanel
                  participants={participants}
                  waiting={waiting}
                  currentUserId={userId}
                  isHost={hostId === userId}
                  locked={locked}
                  onToggleLock={() =>
                    socket?.emit('room:lock', {
                      roomId: normalizedRoomId,
                      locked: !locked,
                    })
                  }
                  onMuteAll={() =>
                    socket?.emit('room:mute-all', { roomId: normalizedRoomId })
                  }
                  onLowerAllHands={() =>
                    socket?.emit('room:lower-all-hands', { roomId: normalizedRoomId })
                  }
                  onAdmitGuest={(targetUserId) =>
                    socket?.emit('room:admit', { roomId: normalizedRoomId, targetUserId })
                  }
                  onDenyGuest={(targetUserId) =>
                    socket?.emit('room:deny-waiting', {
                      roomId: normalizedRoomId,
                      targetUserId,
                    })
                  }
                  onKickParticipant={(targetUserId) =>
                    socket?.emit('room:kick', { roomId: normalizedRoomId, targetUserId })
                  }
                  onEndMeetingForAll={() =>
                    socket?.emit('room:end-all', { roomId: normalizedRoomId })
                  }
                />
              ) : activeTab === 'polls' ? (
                <RoomPollsPanel
                  polls={polls}
                  currentUserId={userId}
                  isHost={hostId === userId}
                  onCreatePoll={handleCreatePoll}
                  onVote={handleVotePoll}
                  onClosePoll={handleClosePoll}
                  onClose={() => setSidePanelOpen(false)}
                />
              ) : activeTab === 'transcript' ? (
                <TranscriptPanel
                  entries={transcriptEntries}
                  currentUserId={userId}
                  sessionTitle={roomSummary?.title || `NEXORA Room ${normalizedRoomId}`}
                  sessionStartedAt={joinedAtRef.current || undefined}
                  supported={transcription.supported}
                  enabled={transcription.enabled}
                  listening={transcription.listening}
                  audioEnabled={media.mediaState.audioEnabled}
                  language={transcription.language}
                  error={transcription.error}
                  localInterimText={transcription.interimText}
                  remoteInterims={remoteInterimList}
                  onToggleTranscription={handleToggleTranscriptionInPanel}
                  onChangeLanguage={transcription.setLanguage}
                  onClearEntries={() => setTranscriptEntries([])}
                  onExported={(format) =>
                    pushToast({
                      type: 'success',
                      title: 'Transcript Exported',
                      message: `Downloaded transcript as .${format.toUpperCase()}.`,
                    })
                  }
                  onClose={() => setSidePanelOpen(false)}
                />
              ) : (
                <MeetingNotesPanel
                  notes={meetingNotes}
                  loading={notesLoading}
                  error={notesError}
                  transcriptCount={transcriptEntries.length}
                  chatCount={messages.length}
                  sessionTitle={roomSummary?.title || `NEXORA Room ${normalizedRoomId}`}
                  participants={participants.map((p) => p.displayName)}
                  onGenerate={() => void handleGenerateNotes()}
                  onToggleActionItem={handleToggleNoteActionItem}
                  onExported={(format) =>
                    pushToast({
                      type: 'success',
                      title: 'Notes Exported',
                      message: `Downloaded AI meeting notes as .${format.toUpperCase()}.`,
                    })
                  }
                  onClose={() => setSidePanelOpen(false)}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Meeting Controls Dock */}
      <footer className="relative z-10 flex shrink-0 items-center justify-center border-t border-white/10 bg-[#0B0F1A]/85 px-3 py-2.5 backdrop-blur-md sm:px-6 sm:py-3">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={handleToggleAudio}
            aria-label={media.mediaState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              media.mediaState.audioEnabled
                ? 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
                : 'border-rose-500/40 bg-rose-500/20 text-rose-200'
            }`}
          >
            {media.mediaState.audioEnabled ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {media.mediaState.audioEnabled ? 'Mute' : 'Unmute'}
            </span>
            {media.mediaState.audioEnabled && (
              <AudioLevelIndicator
                level={localMicLevel}
                active
                variant="bars"
                barCount={3}
                label="Local microphone level"
                className="ml-0.5"
              />
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleVideo}
            aria-label={media.mediaState.videoEnabled ? 'Turn off camera' : 'Turn on camera'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              media.mediaState.videoEnabled
                ? 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
                : 'border-rose-500/40 bg-rose-500/20 text-rose-200'
            }`}
          >
            {media.mediaState.videoEnabled ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {media.mediaState.videoEnabled ? 'Camera' : 'Start Video'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void handleToggleScreenShare()}
            aria-label={media.mediaState.screenSharing ? 'Stop sharing screen' : 'Share screen'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              media.mediaState.screenSharing
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            {media.mediaState.screenSharing ? (
              <MonitorOff className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
            <span className="hidden md:inline">
              {media.mediaState.screenSharing ? 'Stop Share' : 'Share'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleHand}
            aria-label={localHandRaised ? 'Lower hand' : 'Raise hand'}
            aria-pressed={localHandRaised}
            title={localHandRaised ? 'Lower hand (H)' : 'Raise hand (H)'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              localHandRaised
                ? 'border-amber-400/60 bg-amber-500/20 text-amber-200 hover:bg-amber-500/30'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <Hand className="h-4 w-4" />
            <span className="hidden lg:inline">{localHandRaised ? 'Lower Hand' : 'Raise Hand'}</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setReactionsOpen((open) => !open)}
              aria-label="Send reaction"
              aria-expanded={reactionsOpen}
              title="Send emoji reaction"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                reactionsOpen
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200'
                  : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
              }`}
            >
              <Smile className="h-4 w-4" />
              <span className="hidden xl:inline">React</span>
            </button>

            {reactionsOpen && (
              <div
                role="menu"
                aria-label="Choose a reaction"
                className="absolute bottom-full left-1/2 z-40 mb-2.5 flex -translate-x-1/2 items-center gap-1 rounded-2xl border border-white/15 bg-[#0D1221]/95 p-1.5 shadow-2xl backdrop-blur-md"
              >
                {REACTION_CHOICES.map((choice) => (
                  <button
                    key={choice.emoji}
                    type="button"
                    role="menuitem"
                    aria-label={choice.label}
                    onClick={() => handleSendReaction(choice.emoji)}
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-xl hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 transition-transform hover:scale-110 motion-reduce:hover:scale-100"
                  >
                    {choice.emoji}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => openPanelTab('chat')}
            aria-label="Toggle chat panel"
            className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sidePanelOpen && activeTab === 'chat'
                ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            <MessageSquare className="h-4 w-4" />
            <span className="hidden md:inline">Chat</span>
            {unreadCount > 0 && (
              <span className="font-mono text-[11px] font-semibold text-cyan-300">
                ({unreadCount})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openPanelTab('participants')}
            aria-label="Toggle participants panel"
            className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sidePanelOpen && activeTab === 'participants'
                ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            <Users className="h-4 w-4" />
            <span className="hidden md:inline">People</span>
            {raisedHandsCount > 0 && (
              <span className="inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold text-amber-300">
                <Hand className="h-3 w-3" />
                <span>{raisedHandsCount}</span>
              </span>
            )}
            {waiting.length > 0 && (
              <span className="font-mono text-[11px] font-semibold text-cyan-300">
                +{waiting.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openPanelTab('polls')}
            aria-label="Toggle polls panel"
            aria-pressed={sidePanelOpen && activeTab === 'polls'}
            className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sidePanelOpen && activeTab === 'polls'
                ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            <BarChart3 className="h-4 w-4" />
            <span className="hidden md:inline">Polls</span>
            {(unreadPollsCount > 0 || polls.some((p) => !p.closed)) && (
              <span className="font-mono text-[11px] font-semibold text-cyan-300 tabular-nums">
                ({unreadPollsCount > 0 ? unreadPollsCount : polls.filter((p) => !p.closed).length})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleWhiteboard}
            aria-label="Toggle collaborative whiteboard"
            aria-pressed={whiteboardOpen}
            title="Collaborative whiteboard (B)"
            className={`relative inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              whiteboardOpen
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            <PenTool className="h-4 w-4" />
            <span className="hidden md:inline">Board</span>
            {(whiteboardElements.length > 0 || unreadBoardUpdates) && (
              <span className="font-mono text-[11px] font-semibold text-cyan-300 tabular-nums">
                ({whiteboardElements.length || '!'})
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={handleToggleCaptions}
            aria-label={captionsVisible ? 'Hide live captions' : 'Show live captions'}
            aria-pressed={captionsVisible}
            title="Live captions & transcript (T)"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              captionsVisible || (sidePanelOpen && activeTab === 'transcript')
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <Subtitles className="h-4 w-4" />
            <span className="hidden lg:inline">Captions</span>
          </button>

          <button
            type="button"
            onClick={() => openPanelTab('notes')}
            aria-label="Toggle AI meeting notes"
            aria-pressed={sidePanelOpen && activeTab === 'notes'}
            title="AI meeting notes (N)"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              sidePanelOpen && activeTab === 'notes'
                ? 'border-indigo-500/50 bg-indigo-500/20 text-indigo-200'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span className="hidden lg:inline">AI Notes</span>
          </button>

          {recorder.supported && (
            <button
              type="button"
              onClick={recorder.toggleRecording}
              aria-label={recorder.isRecording ? 'Stop recording and download' : 'Start local recording'}
              aria-pressed={recorder.isRecording}
              title={
                recorder.isRecording
                  ? 'Stop & download recording (R)'
                  : 'Record meeting locally (R)'
              }
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
                recorder.isRecording
                  ? 'border-rose-500/60 bg-rose-500/20 text-rose-100 hover:bg-rose-500/30'
                  : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
              }`}
            >
              {recorder.isRecording ? (
                <>
                  <Square className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
                  <span className="font-mono tabular-nums">
                    {formatDuration(recorder.elapsedSec)}
                  </span>
                </>
              ) : (
                <>
                  <Circle className="h-3.5 w-3.5 text-rose-400" />
                  <span className="hidden xl:inline">Record</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={noiseSuppression.toggleSuppression}
            aria-label={
              noiseSuppression.isActive
                ? 'Disable noise suppression'
                : 'Enable noise suppression'
            }
            aria-pressed={noiseSuppression.isActive}
            title={`Noise suppression: ${noiseSuppression.mode}`}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              noiseSuppression.isActive
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#141A2E] text-slate-300 hover:bg-[#1B233D]'
            }`}
          >
            <AudioLines className="h-4 w-4" />
            <span className="hidden lg:inline">
              {noiseSuppression.isActive ? 'Noise Filter' : 'Raw Audio'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setEffectsOpen(true)}
            aria-label="Background effects"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs sm:text-sm font-medium transition-colors whitespace-nowrap ${
              effectActive
                ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <Layers className="h-4 w-4" />
            <span className="hidden md:inline">Effects</span>
          </button>

          <button
            type="button"
            onClick={() => setDevicesOpen(true)}
            aria-label="Audio and video devices"
            className="inline-flex min-h-[44px] items-center justify-center rounded-xl border border-white/10 bg-[#141A2E] px-3 py-2 text-slate-200 hover:bg-[#1B233D] transition-colors"
          >
            <Settings2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={handleLeaveMeeting}
            aria-label="Leave meeting"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
          >
            <PhoneOff className="h-4 w-4" />
            <span>Leave</span>
          </button>
        </div>
      </footer>

      <BackgroundEffectsPanel
        open={effectsOpen}
        onClose={() => setEffectsOpen(false)}
        config={background.config}
        customImageUrl={background.customImageUrl}
        hasActiveCamera={
          media.mediaState.videoEnabled &&
          Boolean(media.localStream?.getVideoTracks().some((t) => t.readyState === 'live'))
        }
        error={background.error}
        onSelectMode={background.setMode}
        onChangeBlurIntensity={background.setBlurIntensity}
        onSelectPreset={background.selectPreset}
        onSelectCustomImage={background.selectCustomImage}
        onUploadCustomImage={(file) => {
          background.uploadCustomImage(file);
        }}
        onClearCustomImage={background.clearCustomImage}
      />

      <DeviceSettingsPanel
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        audioInputs={media.audioInputs}
        videoInputs={media.videoInputs}
        audioOutputs={media.audioOutputs}
        selectedAudioInput={media.selectedAudioInput}
        selectedVideoInput={media.selectedVideoInput}
        selectedAudioOutput={media.selectedAudioOutput}
        onSelectAudioInput={(id) => void handleSwitchAudio(id)}
        onSelectVideoInput={(id) => void handleSwitchVideo(id)}
        onSelectAudioOutput={media.setAudioOutput}
        audioLevelStream={noiseSuppression.effectiveStream}
        audioEnabled={media.mediaState.audioEnabled}
        noiseSuppressionMode={noiseSuppression.mode}
        noiseSuppressionActive={noiseSuppression.isProcessing}
        noiseGateOpen={noiseSuppression.gateOpen}
        onSelectNoiseSuppressionMode={noiseSuppression.setMode}
      />
      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        shortcuts={MEETING_SHORTCUTS}
      />
      <MeetingAgendaSidebar
                open={agendaOpen}
                meetingTitle={roomSummary?.title || normalizedRoomId}
                onClose={() => setAgendaOpen(false)}
              />
      <AiCopilotSidebar
        open={copilotOpen}
        meetingTitle={roomSummary?.title || normalizedRoomId}
        transcriptEntries={transcriptEntries}
        onClose={() => setCopilotOpen(false)}
      />
      <RoomThemePanel
        open={themeOpen}
        theme={roomTheme}
        onChangeTheme={handleChangeRoomTheme}
        onClose={() => setThemeOpen(false)}
      />
      <AvatarCustomizerPanel
        open={avatarOpen}
        displayName={preferences.displayName}
        avatar={currentAvatar}
        statusBadge={currentStatusBadge}
        onChangeAvatar={handleChangeAvatar}
        onChangeStatusBadge={handleChangeStatusBadge}
        onClose={() => setAvatarOpen(false)}
      />
      <RoomBreakoutsPanel
        open={breakoutsModalOpen}
        isHost={hostId === userId}
        currentUserId={userId}
        breakoutOpen={breakoutOpen}
        breakoutRooms={breakoutRooms}
        participants={participants}
        onConfigureRooms={handleConfigureBreakoutRooms}
        onToggleBreakouts={handleToggleBreakoutRooms}
        onMoveParticipant={handleMoveBreakoutParticipant}
        onBroadcast={handleBroadcastBreakout}
        onClose={() => setBreakoutsModalOpen(false)}
      />
      <FloatingPipTile
        open={pipOpen}
        onClose={() => setPipOpen(false)}
        onRestore={() => setPipOpen(false)}
        localStream={background.effectiveStream || media.localStream}
        remoteStream={visibleRemoteParticipants[0] ? remoteStreams[visibleRemoteParticipants[0].userId] : null}
        activeParticipant={visibleRemoteParticipants[0] || participants.find((p) => p.userId === userId) || null}
        currentUserId={userId}
        isAudioEnabled={media.mediaState.audioEnabled}
        isVideoEnabled={media.mediaState.videoEnabled}
      />
      <CloudRecordingsModal
        open={cloudRecordingsOpen}
        roomId={normalizedRoomId}
        onClose={() => setCloudRecordingsOpen(false)}
      />
    </div>
  );
};
