import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { createMeetingRoom, createSession, fetchIceConfig } from '../services/api';
import {
  appendCallHistory,
  BackupImportResult,
  clearCallHistory,
  deleteContact,
  deleteSavedWhiteboard,
  deleteScheduledMeeting,
  deleteMeetingRecord,
  importWorkspaceBackup,
  loadCallHistory,
  loadContacts,
  loadPreferences,
  loadSavedMeetingRecords,
  loadSavedWhiteboards,
  loadScheduledMeetings,
  saveContact as persistContact,
  saveMeetingRecord,
  savePreferences,
  saveScheduledMeeting,
  saveWhiteboardSnapshot as persistWhiteboardSnapshot,
  toggleActionItemInRecord,
  toggleContactFavorite,
} from '../services/storage';
import { playSoundCue, startRingingLoop } from '../utils/soundCues';
import {
  normalizeParticipantStatus,
  normalizeUserAvatarConfig,
} from '../constants/avatars';
import {
  CallHistoryEntry,
  ConnectionQualityMetrics,
  ContactEntry,
  DirectCallPhase,
  IceConfiguration,
  IncomingCallPayload,
  ParticipantStatusBadge,
  PresenceInfo,
  PresenceStatus,
  RoomSummary,
  SavedMeetingRecord,
  SavedWhiteboardSnapshot,
  ScheduledMeeting,
  SocketConnectionStatus,
  ToastItem,
  UserAvatarConfig,
  UserPreferences,
  WhiteboardElement,
} from '../types/nexora';
import { PeerEngine } from '../webrtc/PeerEngine';
import { useMediaDevices } from '../hooks/useMediaDevices';
import { useNoiseSuppression } from '../hooks/useNoiseSuppression';
import { useVirtualBackground } from '../hooks/useVirtualBackground';

interface ActiveDirectPeer {
  callId: string;
  peerUserId: string;
  peerName: string;
  peerAvatar?: UserAvatarConfig;
  peerStatusBadge?: ParticipantStatusBadge;
  direction: 'outgoing' | 'incoming';
  startedAt: number;
}

interface NexoraContextValue {
  sessionToken: string | null;
  userId: string;
  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => Promise<void>;
  socket: Socket | null;
  socketStatus: SocketConnectionStatus;
  iceConfig: IceConfiguration;
  history: CallHistoryEntry[];
  recordHistory: (entry: CallHistoryEntry) => void;
  clearHistory: () => void;
  savedRecords: Record<string, SavedMeetingRecord>;
  saveRecord: (record: SavedMeetingRecord) => void;
  removeRecord: (historyId: string) => void;
  toggleSavedActionItem: (historyId: string, actionId: string) => void;
  contacts: ContactEntry[];
  presenceMap: Record<string, PresenceInfo>;
  saveContact: (input: { userId: string; name: string; note?: string; favorite?: boolean }) => void;
  removeContact: (userId: string) => void;
  toggleFavoriteContact: (userId: string) => void;
  scheduledMeetings: ScheduledMeeting[];
  createScheduledMeeting: (input: {
    title: string;
    scheduledFor: number;
    waitingRoomEnabled?: boolean;
    passcode?: string;
  }) => ScheduledMeeting;
  removeScheduledMeeting: (id: string) => void;
  launchScheduledMeeting: (meeting: ScheduledMeeting) => Promise<RoomSummary | null>;
  savedWhiteboards: SavedWhiteboardSnapshot[];
  saveWhiteboardSnapshot: (input: {
    id?: string;
    roomId: string;
    title: string;
    elements: WhiteboardElement[];
  }) => SavedWhiteboardSnapshot[];
  removeSavedWhiteboard: (id: string) => void;
  restoreWorkspaceBackup: (raw: unknown) => BackupImportResult;
  toasts: ToastItem[];
  pushToast: (toast: Omit<ToastItem, 'id'>) => void;
  dismissToast: (id: string) => void;

  // Direct 1:1 Call Lifecycle
  directCallPhase: DirectCallPhase;
  activeDirectPeer: ActiveDirectPeer | null;
  incomingCall: IncomingCallPayload | null;
  directRemoteStream: MediaStream | null;
  directConnectionState: RTCPeerConnectionState;
  directQuality: ConnectionQualityMetrics;
  directCallDurationSec: number;
  directMedia: ReturnType<typeof useMediaDevices>;
  directBackground: ReturnType<typeof useVirtualBackground>;
  directNoiseSuppression: ReturnType<typeof useNoiseSuppression>;
  initiateDirectCall: (targetUserId: string) => Promise<void>;
  acceptDirectCall: () => Promise<void>;
  rejectDirectCall: () => void;
  cancelDirectCall: () => void;
  endDirectCall: () => void;
  toggleDirectScreenShare: () => Promise<void>;
}

const NexoraContext = createContext<NexoraContextValue | null>(null);

const DEFAULT_ICE: IceConfiguration = {
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],
  iceTransportPolicy: 'all',
  turnConfigured: false,
};

export const NexoraProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preferences, setPreferences] = useState<UserPreferences>(() => loadPreferences());
  const [sessionToken, setSessionToken] = useState<string | null>(null);
  const [userId, setUserId] = useState<string>(() => preferences.userId || '');
  const [socketStatus, setSocketStatus] = useState<SocketConnectionStatus>('connecting');
  const [iceConfig, setIceConfig] = useState<IceConfiguration>(DEFAULT_ICE);
  const [history, setHistory] = useState<CallHistoryEntry[]>(() => loadCallHistory());
  const [savedRecords, setSavedRecords] = useState<Record<string, SavedMeetingRecord>>(() =>
    loadSavedMeetingRecords()
  );
  const [contacts, setContacts] = useState<ContactEntry[]>(() => loadContacts());
  const [presenceMap, setPresenceMap] = useState<Record<string, PresenceInfo>>({});
  const [scheduledMeetings, setScheduledMeetings] = useState<ScheduledMeeting[]>(() =>
    loadScheduledMeetings()
  );
  const [savedWhiteboards, setSavedWhiteboards] = useState<SavedWhiteboardSnapshot[]>(() =>
    loadSavedWhiteboards()
  );
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const [directCallPhase, setDirectCallPhase] = useState<DirectCallPhase>('idle');
  const [activeDirectPeer, setActiveDirectPeer] = useState<ActiveDirectPeer | null>(null);
  const [incomingCall, setIncomingCall] = useState<IncomingCallPayload | null>(null);
  const [directRemoteStream, setDirectRemoteStream] = useState<MediaStream | null>(null);
  const [directConnectionState, setDirectConnectionState] =
    useState<RTCPeerConnectionState>('new');
  const [directQuality, setDirectQuality] = useState<ConnectionQualityMetrics>({
    tier: 'unknown',
    rttMs: null,
    packetLossPct: null,
    bitrateKbps: null,
  });
  const [directCallDurationSec, setDirectCallDurationSec] = useState(0);

  const [socketInstance, setSocketInstance] = useState<Socket | null>(null);
  const socketRef = useRef<Socket | null>(null);
  const peerEngineRef = useRef<PeerEngine | null>(null);
  const directCallPhaseRef = useRef<DirectCallPhase>('idle');
  const activeDirectPeerRef = useRef<ActiveDirectPeer | null>(null);
  const incomingCallRef = useRef<IncomingCallPayload | null>(null);
  const iceConfigRef = useRef<IceConfiguration>(DEFAULT_ICE);

  directCallPhaseRef.current = directCallPhase;
  activeDirectPeerRef.current = activeDirectPeer;
  incomingCallRef.current = incomingCall;
  iceConfigRef.current = iceConfig;

  const directMedia = useMediaDevices({
    audioInput: preferences.preferredAudioInput,
    videoInput: preferences.preferredVideoInput,
    audioOutput: preferences.preferredAudioOutput,
    noiseSuppression: preferences.noiseSuppression,
    echoCancellation: preferences.echoCancellation,
  });

  const directBackground = useVirtualBackground(directMedia.localStream, {
    enabled: directCallPhase !== 'idle',
    videoEnabled: directMedia.mediaState.videoEnabled,
    paused: directMedia.mediaState.screenSharing,
    initialConfig: preferences.virtualBackground,
    onConfigChange: (nextBg) => {
      setPreferences((prev) => {
        const next = { ...prev, virtualBackground: nextBg };
        savePreferences(next);
        return next;
      });
    },
  });
  const directNoiseSuppression = useNoiseSuppression(directMedia.localStream, {
    enabled: directCallPhase !== 'idle',
    initialMode: preferences.noiseSuppression
      ? preferences.noiseSuppressionMode || 'balanced'
      : 'off',
    audioEnabled: directMedia.mediaState.audioEnabled,
    onModeChange: (nextMode) => {
      setPreferences((prev) => {
        const next = {
          ...prev,
          noiseSuppression: nextMode !== 'off',
          noiseSuppressionMode: nextMode,
        };
        savePreferences(next);
        return next;
      });
    },
  });
  const directEffectiveStreamRef = useRef<MediaStream | null>(null);
  directEffectiveStreamRef.current = directBackground.effectiveStream;

  // Replace outbound WebRTC audio track whenever noise suppression toggles or mic changes
  const directEffectiveAudioTrack =
    directNoiseSuppression.effectiveStream?.getAudioTracks()[0] || null;
  useEffect(() => {
    if (
      !peerEngineRef.current ||
      (directCallPhase !== 'connecting' && directCallPhase !== 'connected')
    ) {
      return;
    }
    if (!directEffectiveAudioTrack || !directNoiseSuppression.effectiveStream) return;
    void peerEngineRef.current.replaceTrack(
      'audio',
      directEffectiveAudioTrack,
      directNoiseSuppression.effectiveStream
    );
  }, [
    directCallPhase,
    directEffectiveAudioTrack,
    directNoiseSuppression.effectiveStream,
  ]);

  // Replace outbound WebRTC video track whenever processed/raw track changes
  const directEffectiveVideoTrack =
    directBackground.effectiveStream?.getVideoTracks()[0] || null;
  useEffect(() => {
    if (
      !peerEngineRef.current ||
      directMedia.mediaState.screenSharing ||
      (directCallPhase !== 'connecting' && directCallPhase !== 'connected')
    ) {
      return;
    }
    if (!directEffectiveVideoTrack || !directBackground.effectiveStream) return;
    void peerEngineRef.current.replaceTrack(
      'video',
      directEffectiveVideoTrack,
      directBackground.effectiveStream
    );
  }, [
    directBackground.effectiveStream,
    directCallPhase,
    directEffectiveVideoTrack,
    directMedia.mediaState.screenSharing,
  ]);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { ...toast, id }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4500);
  }, []);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const recordHistory = useCallback((entry: CallHistoryEntry) => {
    setHistory(appendCallHistory(entry));
  }, []);

  const handleClearHistory = useCallback(() => {
    clearCallHistory();
    setHistory([]);
    setSavedRecords({});
  }, []);

  const saveRecord = useCallback((record: SavedMeetingRecord) => {
    setSavedRecords(saveMeetingRecord(record));
  }, []);

  const removeRecord = useCallback((historyId: string) => {
    setSavedRecords(deleteMeetingRecord(historyId));
  }, []);

  const toggleSavedActionItem = useCallback((historyId: string, actionId: string) => {
    setSavedRecords(toggleActionItemInRecord(historyId, actionId));
  }, []);

  const handleSaveContact = useCallback(
    (input: { userId: string; name: string; note?: string; favorite?: boolean }) => {
      const updated = persistContact(input);
      setContacts(updated);
    },
    []
  );

  const handleRemoveContact = useCallback((targetUserId: string) => {
    const updated = deleteContact(targetUserId);
    setContacts(updated);
  }, []);

  const handleToggleFavoriteContact = useCallback((targetUserId: string) => {
    const updated = toggleContactFavorite(targetUserId);
    setContacts(updated);
  }, []);

  const handleCreateScheduledMeeting = useCallback(
    (input: {
      title: string;
      scheduledFor: number;
      waitingRoomEnabled?: boolean;
      passcode?: string;
    }): ScheduledMeeting => {
      const beforeIds = new Set(scheduledMeetings.map((m) => m.id));
      const updated = saveScheduledMeeting(input);
      setScheduledMeetings(updated);
      return updated.find((m) => !beforeIds.has(m.id)) || updated[0];
    },
    [scheduledMeetings]
  );

  const handleRemoveScheduledMeeting = useCallback((id: string) => {
    setScheduledMeetings(deleteScheduledMeeting(id));
  }, []);

  const launchScheduledMeeting = useCallback(
    async (meeting: ScheduledMeeting): Promise<RoomSummary | null> => {
      if (!sessionToken) {
        pushToast({
          type: 'warning',
          title: 'Connecting',
          message: 'Please wait for your NEXORA session to initialize.',
        });
        return null;
      }
      try {
        return await createMeetingRoom(sessionToken, {
          title: meeting.title,
          waitingRoomEnabled: meeting.waitingRoomEnabled,
          passcode: meeting.passcode,
          customRoomId: meeting.roomCode,
        });
      } catch (err) {
        pushToast({
          type: 'error',
          title: 'Unable to Launch Meeting',
          message: err instanceof Error ? err.message : 'Please try again.',
        });
        return null;
      }
    },
    [pushToast, sessionToken]
  );

  const handleSaveWhiteboardSnapshot = useCallback(
    (input: { id?: string; roomId: string; title: string; elements: WhiteboardElement[] }) => {
      const updated = persistWhiteboardSnapshot(input);
      setSavedWhiteboards(updated);
      return updated;
    },
    []
  );

  const handleRemoveSavedWhiteboard = useCallback((id: string) => {
    setSavedWhiteboards(deleteSavedWhiteboard(id));
  }, []);

  const restoreWorkspaceBackup = useCallback((raw: unknown): BackupImportResult => {
    const res = importWorkspaceBackup(raw);
    if (res.ok) {
      setPreferences(loadPreferences());
      setContacts(loadContacts());
      setScheduledMeetings(loadScheduledMeetings());
      setHistory(loadCallHistory());
      setSavedRecords(loadSavedMeetingRecords());
      setSavedWhiteboards(loadSavedWhiteboards());
    }
    return res;
  }, []);

  const cleanupDirectCall = useCallback(
    (finalStatus?: CallHistoryEntry['status']) => {
      const active = activeDirectPeerRef.current;
      if (active && finalStatus) {
        const durationSec =
          directCallPhaseRef.current === 'connected'
            ? Math.max(1, Math.floor((Date.now() - active.startedAt) / 1000))
            : 0;
        recordHistory({
          id: active.callId,
          kind: 'direct',
          targetId: active.peerUserId,
          title: active.peerName || active.peerUserId,
          direction: active.direction,
          status: finalStatus,
          startedAt: active.startedAt,
          durationSec,
        });
      }

      if (peerEngineRef.current) {
        peerEngineRef.current.destroy();
        peerEngineRef.current = null;
      }
      directMedia.stopAllMedia();
      setDirectCallPhase('idle');
      setActiveDirectPeer(null);
      setIncomingCall(null);
      setDirectRemoteStream(null);
      setDirectConnectionState('new');
      setDirectCallDurationSec(0);
      setDirectQuality({
        tier: 'unknown',
        rttMs: null,
        packetLossPct: null,
        bitrateKbps: null,
      });
    },
    [directMedia, recordHistory]
  );

  // Duration ticker while direct call is connected
  useEffect(() => {
    if (directCallPhase !== 'connected' || !activeDirectPeer) {
      setDirectCallDurationSec(0);
      return;
    }
    const timer = setInterval(() => {
      setDirectCallDurationSec(Math.floor((Date.now() - activeDirectPeer.startedAt) / 1000));
    }, 1000);
    return () => clearInterval(timer);
  }, [directCallPhase, activeDirectPeer]);

  // Web Audio sound cues for call ringtones, connect, and hangup
  const prevDirectPhaseRef = useRef<DirectCallPhase>('idle');
  useEffect(() => {
    const enabled = preferences.soundCuesEnabled !== false;
    const prev = prevDirectPhaseRef.current;
    prevDirectPhaseRef.current = directCallPhase;

    if (directCallPhase === 'incoming_ringing') {
      return startRingingLoop('incoming_ring', enabled);
    }
    if (directCallPhase === 'outgoing_ringing') {
      return startRingingLoop('outgoing_ring', enabled);
    }
    if (directCallPhase === 'connected' && prev !== 'connected') {
      playSoundCue('connected', enabled);
    } else if (directCallPhase === 'idle' && (prev === 'connected' || prev === 'connecting')) {
      playSoundCue('ended', enabled);
    }
  }, [directCallPhase, preferences.soundCuesEnabled]);

  const setupPeerEngine = useCallback(
    (params: {
      callId: string;
      peerUserId: string;
      polite: boolean;
      localStream: MediaStream | null;
      initiateOffer: boolean;
    }) => {
      if (peerEngineRef.current) {
        peerEngineRef.current.destroy();
      }
      const engine = new PeerEngine({
        iceServers: iceConfigRef.current.iceServers as RTCIceServer[],
        polite: params.polite,
        localStream: params.localStream,
        callbacks: {
          onSignalSdp: (sdp) => {
            const eventName = sdp.type === 'offer' ? 'webrtc:offer' : 'webrtc:answer';
            socketRef.current?.emit(eventName, {
              targetUserId: params.peerUserId,
              callId: params.callId,
              sdp,
            });
          },
          onIceCandidate: (candidate) => {
            socketRef.current?.emit('webrtc:ice-candidate', {
              targetUserId: params.peerUserId,
              callId: params.callId,
              candidate,
            });
          },
          onRemoteStream: (stream) => {
            setDirectRemoteStream(new MediaStream(stream.getTracks()));
          },
          onConnectionStateChange: (state) => {
            setDirectConnectionState(state);
            if (state === 'connected') {
              setDirectCallPhase('connected');
            } else if (state === 'failed') {
              pushToast({
                type: 'error',
                title: 'Connection Lost',
                message: 'WebRTC media connection failed. Check network or TURN configuration.',
              });
            }
          },
          onQualityUpdate: (metrics) => {
            setDirectQuality(metrics);
          },
        },
      });
      peerEngineRef.current = engine;
      if (params.initiateOffer) {
        void engine.createAndSendOffer();
      }
      return engine;
    },
    [pushToast]
  );

  // Initialize session and Socket.IO
  const connectWithSession = useCallback(
    async (displayName: string, requestedId?: string) => {
      setSocketStatus('connecting');
      try {
        const session = await createSession(displayName, requestedId);
        setSessionToken(session.token);
        setUserId(session.userId);
        setPreferences((prev) => {
          const next = { ...prev, userId: session.userId, displayName: session.displayName };
          savePreferences(next);
          return next;
        });

        try {
          const ice = await fetchIceConfig(session.token);
          setIceConfig(ice);
        } catch {
          // Keep fallback STUN
        }

        if (socketRef.current) {
          socketRef.current.disconnect();
          socketRef.current = null;
        }

        const resolveSocketUrl = (): string | undefined => {
          const configured = import.meta.env.VITE_SOCKET_URL?.trim();
          if (!configured) return undefined;
          try {
            const parsed = new URL(configured);
            const isLocalTarget =
              parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1';
            if (isLocalTarget && parsed.host !== window.location.host) {
              return undefined;
            }
            if (window.location.protocol === 'https:' && parsed.protocol === 'http:') {
              return undefined;
            }
            return configured;
          } catch {
            return undefined;
          }
        };

        const socketUrl = resolveSocketUrl();
        const socket = io(socketUrl, {
          auth: { token: session.token },
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 1000,
          reconnectionDelayMax: 5000,
        });

        socket.on('connect', () => {
          setSocketStatus('connected');
        });

        socket.on('disconnect', () => {
          setSocketStatus('disconnected');
        });

        socket.io.on('reconnect_attempt', () => {
          setSocketStatus('reconnecting');
        });

        socket.io.on('reconnect', () => {
          setSocketStatus('connected');
          pushToast({
            type: 'success',
            title: 'Connection Restored',
            message: 'Signaling channel reconnected.',
          });
        });

        socket.on('session:ready', (data: { userId: string; displayName: string }) => {
          setUserId(data.userId);
        });

        // Direct Call Signaling Listeners
        socket.on('call:incoming', (payload: IncomingCallPayload) => {
          if (directCallPhaseRef.current !== 'idle') {
            socket.emit('call:reject', { callId: payload.callId });
            return;
          }
          setIncomingCall(payload);
          setDirectCallPhase('incoming_ringing');
        });

        socket.on(
          'call:accepted',
          async (payload: {
            callId: string;
            byUserId: string;
            byName: string;
            byAvatar?: UserAvatarConfig;
            byStatusBadge?: ParticipantStatusBadge;
          }) => {
            const active = activeDirectPeerRef.current;
            if (!active || active.callId !== payload.callId) return;

            setActiveDirectPeer({
              ...active,
              peerName: payload.byName || active.peerName,
              peerAvatar: payload.byAvatar ? normalizeUserAvatarConfig(payload.byAvatar) : active.peerAvatar,
              peerStatusBadge: payload.byStatusBadge
                ? normalizeParticipantStatus(payload.byStatusBadge)
                : active.peerStatusBadge,
              startedAt: Date.now(),
            });
            setDirectCallPhase('connecting');

            const stream = directMedia.localStream || (await directMedia.startMedia());
            setupPeerEngine({
              callId: payload.callId,
              peerUserId: payload.byUserId,
              polite: false,
              localStream: stream,
              initiateOffer: true,
            });
          }
        );

        socket.on('call:rejected', (payload: { callId: string }) => {
          if (activeDirectPeerRef.current?.callId !== payload.callId) return;
          pushToast({
            type: 'warning',
            title: 'Call Declined',
            message: 'The recipient declined your call.',
          });
          cleanupDirectCall('rejected');
        });

        socket.on('call:cancelled', (payload: { callId: string }) => {
          if (incomingCallRef.current?.callId !== payload.callId) return;
          recordHistory({
            id: payload.callId,
            kind: 'direct',
            targetId: incomingCallRef.current.fromUserId,
            title: incomingCallRef.current.fromName,
            direction: 'incoming',
            status: 'missed',
            startedAt: incomingCallRef.current.createdAt,
            durationSec: 0,
          });
          pushToast({
            type: 'info',
            title: 'Call Cancelled',
            message: `${incomingCallRef.current.fromName} cancelled the call.`,
          });
          cleanupDirectCall();
        });

        socket.on('call:timeout', (payload: { callId: string }) => {
          if (
            activeDirectPeerRef.current?.callId !== payload.callId &&
            incomingCallRef.current?.callId !== payload.callId
          ) {
            return;
          }
          if (incomingCallRef.current?.callId === payload.callId) {
            recordHistory({
              id: payload.callId,
              kind: 'direct',
              targetId: incomingCallRef.current.fromUserId,
              title: incomingCallRef.current.fromName,
              direction: 'incoming',
              status: 'missed',
              startedAt: incomingCallRef.current.createdAt,
              durationSec: 0,
            });
          }
          pushToast({
            type: 'warning',
            title: 'No Answer',
            message: 'The call timed out without an answer.',
          });
          cleanupDirectCall('timeout');
        });

        socket.on('call:ended', (payload: { callId: string; reason?: string }) => {
          if (activeDirectPeerRef.current?.callId !== payload.callId) return;
          pushToast({
            type: 'info',
            title: payload.reason === 'peer_disconnected' ? 'Peer Disconnected' : 'Call Ended',
            message:
              payload.reason === 'peer_disconnected'
                ? 'The remote participant disconnected.'
                : 'The call has ended.',
          });
          cleanupDirectCall('completed');
        });

        socket.on(
          'call:missed',
          (payload: { fromUserId: string; fromName: string; timestamp: number }) => {
            recordHistory({
              id: `missed-${payload.timestamp}`,
              kind: 'direct',
              targetId: payload.fromUserId,
              title: payload.fromName,
              direction: 'incoming',
              status: 'missed',
              startedAt: payload.timestamp,
              durationSec: 0,
            });
            pushToast({
              type: 'info',
              title: 'Missed Call',
              message: `${payload.fromName} tried calling while you were busy.`,
            });
          }
        );

        socket.on(
          'webrtc:offer',
          async (payload: {
            fromUserId: string;
            callId?: string;
            roomId?: string;
            sdp: RTCSessionDescriptionInit;
          }) => {
            if (payload.roomId) return; // Handled by Room page
            if (
              !payload.callId ||
              activeDirectPeerRef.current?.callId !== payload.callId ||
              !peerEngineRef.current
            ) {
              return;
            }
            await peerEngineRef.current.handleRemoteSdp(payload.sdp);
          }
        );

        socket.on(
          'webrtc:answer',
          async (payload: {
            fromUserId: string;
            callId?: string;
            roomId?: string;
            sdp: RTCSessionDescriptionInit;
          }) => {
            if (payload.roomId) return;
            if (
              !payload.callId ||
              activeDirectPeerRef.current?.callId !== payload.callId ||
              !peerEngineRef.current
            ) {
              return;
            }
            await peerEngineRef.current.handleRemoteSdp(payload.sdp);
          }
        );

        socket.on(
          'webrtc:ice-candidate',
          async (payload: {
            fromUserId: string;
            callId?: string;
            roomId?: string;
            candidate: RTCIceCandidateInit;
          }) => {
            if (payload.roomId) return;
            if (
              !payload.callId ||
              activeDirectPeerRef.current?.callId !== payload.callId ||
              !peerEngineRef.current
            ) {
              return;
            }
            await peerEngineRef.current.handleRemoteIceCandidate(payload.candidate);
          }
        );

        socketRef.current = socket;
        setSocketInstance(socket);
      } catch (err) {
        setSocketStatus('disconnected');
        pushToast({
          type: 'error',
          title: 'Session Error',
          message: err instanceof Error ? err.message : 'Unable to establish NEXORA session.',
        });
      }
    },
    [cleanupDirectCall, directMedia, pushToast, recordHistory, setupPeerEngine]
  );

  useEffect(() => {
    void connectWithSession(preferences.displayName, preferences.userId);
    return () => {
      socketRef.current?.disconnect();
      socketRef.current = null;
    };
    // Initial boot only
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Subscribe to real-time presence updates for saved contacts
  useEffect(() => {
    if (!socketInstance || socketStatus !== 'connected') {
      if (socketStatus === 'disconnected') {
        setPresenceMap({});
      }
      return;
    }

    const handlePresenceUpdate = (payload: {
      userId: string;
      status: PresenceStatus;
      displayName?: string;
    }) => {
      setPresenceMap((prev) => ({
        ...prev,
        [payload.userId]: {
          status: payload.status,
          displayName: payload.displayName,
        },
      }));
    };

    socketInstance.on('presence:update', handlePresenceUpdate);

    const watchedIds = contacts.map((c) => c.userId);
    socketInstance.emit(
      'presence:subscribe',
      { userIds: watchedIds },
      (res?: { ok?: boolean; statuses?: Record<string, PresenceInfo> }) => {
        if (res?.ok && res.statuses) {
          setPresenceMap(res.statuses);
        }
      }
    );

    return () => {
      socketInstance.off('presence:update', handlePresenceUpdate);
    };
  }, [contacts, socketInstance, socketStatus]);

  const updatePreferences = useCallback(
    async (patch: Partial<UserPreferences>) => {
      const next = { ...preferences, ...patch };
      setPreferences(next);
      savePreferences(next);
      if (patch.displayName && patch.displayName.trim() !== preferences.displayName) {
        await connectWithSession(next.displayName, next.userId);
      }
    },
    [connectWithSession, preferences]
  );

  const initiateDirectCall = useCallback(
    async (targetUserId: string) => {
      const normalized = targetUserId.trim().toUpperCase();
      if (!socketRef.current || socketStatus !== 'connected') {
        pushToast({
          type: 'error',
          title: 'Offline',
          message: 'Signaling server is not connected yet.',
        });
        return;
      }
      if (!/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(normalized)) {
        pushToast({
          type: 'error',
          title: 'Invalid Call ID',
          message: 'Enter a valid NEXORA ID (example: NX-ABCD-1234).',
        });
        return;
      }

      await directMedia.startMedia();

      socketRef.current.emit(
        'call:initiate',
        {
          targetUserId: normalized,
          avatar: normalizeUserAvatarConfig(preferences.avatar),
          statusBadge: normalizeParticipantStatus(preferences.statusBadge),
        },
        (res: { ok: boolean; callId?: string; error?: string }) => {
          if (!res?.ok || !res.callId) {
            directMedia.stopAllMedia();
            pushToast({
              type: 'warning',
              title: 'Unable to Connect',
              message: res?.error || 'Could not initiate call.',
            });
            return;
          }
          const matchedContact = contacts.find((c) => c.userId === normalized);
          setActiveDirectPeer({
            callId: res.callId,
            peerUserId: normalized,
            peerName: matchedContact?.name || normalized,
            direction: 'outgoing',
            startedAt: Date.now(),
          });
          setDirectCallPhase('outgoing_ringing');
        }
      );
    },
    [contacts, directMedia, preferences.avatar, preferences.statusBadge, pushToast, socketStatus]
  );

  const acceptDirectCall = useCallback(async () => {
    const incoming = incomingCallRef.current;
    if (!incoming || !socketRef.current) return;

    const stream = await directMedia.startMedia();
    setActiveDirectPeer({
      callId: incoming.callId,
      peerUserId: incoming.fromUserId,
      peerName: incoming.fromName,
      peerAvatar: incoming.fromAvatar
        ? normalizeUserAvatarConfig(incoming.fromAvatar)
        : undefined,
      peerStatusBadge: incoming.fromStatusBadge
        ? normalizeParticipantStatus(incoming.fromStatusBadge)
        : undefined,
      direction: 'incoming',
      startedAt: Date.now(),
    });
    setIncomingCall(null);
    setDirectCallPhase('connecting');

    setupPeerEngine({
      callId: incoming.callId,
      peerUserId: incoming.fromUserId,
      polite: true,
      localStream: stream,
      initiateOffer: false,
    });

    socketRef.current.emit(
      'call:accept',
      {
        callId: incoming.callId,
        avatar: normalizeUserAvatarConfig(preferences.avatar),
        statusBadge: normalizeParticipantStatus(preferences.statusBadge),
      },
      (res: { ok: boolean; error?: string }) => {
        if (!res?.ok) {
          pushToast({
            type: 'error',
            title: 'Call Expired',
            message: res?.error || 'The call is no longer available.',
          });
          cleanupDirectCall();
        }
      }
    );
  }, [
    cleanupDirectCall,
    directMedia,
    preferences.avatar,
    preferences.statusBadge,
    pushToast,
    setupPeerEngine,
  ]);

  const rejectDirectCall = useCallback(() => {
    const incoming = incomingCallRef.current;
    if (!incoming) return;
    socketRef.current?.emit('call:reject', { callId: incoming.callId });
    recordHistory({
      id: incoming.callId,
      kind: 'direct',
      targetId: incoming.fromUserId,
      title: incoming.fromName,
      direction: 'incoming',
      status: 'rejected',
      startedAt: incoming.createdAt,
      durationSec: 0,
    });
    cleanupDirectCall();
  }, [cleanupDirectCall, recordHistory]);

  const cancelDirectCall = useCallback(() => {
    const active = activeDirectPeerRef.current;
    if (!active) return;
    socketRef.current?.emit('call:cancel', { callId: active.callId });
    cleanupDirectCall('cancelled');
  }, [cleanupDirectCall]);

  const endDirectCall = useCallback(() => {
    const active = activeDirectPeerRef.current;
    if (!active) {
      cleanupDirectCall();
      return;
    }
    socketRef.current?.emit('call:end', { callId: active.callId });
    cleanupDirectCall('completed');
  }, [cleanupDirectCall]);

  const toggleDirectScreenShare = useCallback(async () => {
    if (directMedia.mediaState.screenSharing) {
      const cameraTrack = directMedia.stopScreenShare();
      const restoredStream = directEffectiveStreamRef.current || directMedia.localStream;
      const restoredTrack =
        directBackground.config.mode !== 'none'
          ? restoredStream?.getVideoTracks()[0] || cameraTrack
          : cameraTrack;
      await peerEngineRef.current?.replaceTrack(
        'video',
        restoredTrack,
        restoredStream || undefined
      );
      return;
    }
    const display = await directMedia.startScreenShare();
    const screenTrack = display?.getVideoTracks()[0];
    if (screenTrack) {
      await peerEngineRef.current?.replaceTrack('video', screenTrack, display);
      screenTrack.onended = () => {
        const cameraTrack = directMedia.stopScreenShare();
        const restoredStream = directEffectiveStreamRef.current || directMedia.localStream;
        const restoredTrack =
          directBackground.config.mode !== 'none'
            ? restoredStream?.getVideoTracks()[0] || cameraTrack
            : cameraTrack;
        void peerEngineRef.current?.replaceTrack(
          'video',
          restoredTrack,
          restoredStream || undefined
        );
      };
    }
  }, [directBackground.config.mode, directMedia]);

  return (
    <NexoraContext.Provider
      value={{
        sessionToken,
        userId,
        preferences,
        updatePreferences,
        socket: socketInstance,
        socketStatus,
        iceConfig,
        history,
        recordHistory,
        clearHistory: handleClearHistory,
        savedRecords,
        saveRecord,
        removeRecord,
        toggleSavedActionItem,
        contacts,
        presenceMap,
        saveContact: handleSaveContact,
        removeContact: handleRemoveContact,
        toggleFavoriteContact: handleToggleFavoriteContact,
        scheduledMeetings,
        createScheduledMeeting: handleCreateScheduledMeeting,
        removeScheduledMeeting: handleRemoveScheduledMeeting,
        launchScheduledMeeting,
        savedWhiteboards,
        saveWhiteboardSnapshot: handleSaveWhiteboardSnapshot,
        removeSavedWhiteboard: handleRemoveSavedWhiteboard,
        restoreWorkspaceBackup,
        toasts,
        pushToast,
        dismissToast,
        directCallPhase,
        activeDirectPeer,
        incomingCall,
        directRemoteStream,
        directConnectionState,
        directQuality,
        directCallDurationSec,
        directMedia,
        directBackground,
        directNoiseSuppression,
        initiateDirectCall,
        acceptDirectCall,
        rejectDirectCall,
        cancelDirectCall,
        endDirectCall,
        toggleDirectScreenShare,
      }}
    >
      {children}
    </NexoraContext.Provider>
  );
};

export function useNexora(): NexoraContextValue {
  const ctx = useContext(NexoraContext);
  if (!ctx) {
    throw new Error('useNexora must be used inside NexoraProvider');
  }
  return ctx;
}
