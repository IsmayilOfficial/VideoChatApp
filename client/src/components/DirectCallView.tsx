import {
  AudioLines,
  Circle,
  FileText,
  Keyboard,
  Layers,
  ListChecks,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  Monitor,
  MonitorOff,
  MoreHorizontal,
  PhoneOff,
  PictureInPicture2,
  Settings2,
  Signal,
  Square,
  Subtitles,
  Video,
  VideoOff,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getCaptionTranslationOption } from '../constants/captionLanguages';
import { useNexora } from '../context/NexoraContext';
import { useAudioLevel } from '../hooks/useAudioLevel';
import { useCallKeyboardShortcuts } from '../hooks/useCallKeyboardShortcuts';
import {
  RecordingParticipantSource,
  useCallRecorder,
} from '../hooks/useCallRecorder';
import { useCaptionTranslation } from '../hooks/useCaptionTranslation';
import { useSpeakerStats } from '../hooks/useSpeakerStats';
import { useSpeechTranscription } from '../hooks/useSpeechTranscription';
import { generateMeetingNotesApi } from '../services/api';
import { GeneratedMeetingNotes, SpeakerStatEntry, TranscriptEntry } from '../types/nexora';
import { formatDuration } from '../utils/formatters';
import { AudioLevelIndicator } from './AudioLevelIndicator';
import { BackgroundEffectsPanel } from './BackgroundEffectsPanel';
import { DeviceSettingsPanel } from './DeviceSettingsPanel';
import {
  KeyboardShortcutsModal,
  ShortcutEntry,
} from './KeyboardShortcutsModal';
import { ActiveCaptionLine, LiveCaptionsBar } from './LiveCaptionsBar';
import { MeetingNotesPanel } from './MeetingNotesPanel';
import { NexoraLogo } from './NexoraLogo';
import { InterimCaptionItem, TranscriptPanel } from './TranscriptPanel';
import { VideoTile } from './VideoTile';

const DIRECT_CALL_SHORTCUTS: ShortcutEntry[] = [
  { keys: 'M', label: 'Mute / unmute microphone' },
  { keys: 'V', label: 'Turn camera on / off' },
  { keys: 'S', label: 'Start / stop screen share' },
  { keys: 'T', label: 'Toggle live transcript panel' },
  { keys: 'N', label: 'Toggle AI meeting notes panel' },
  { keys: 'R', label: 'Start / stop recording download' },
  { keys: 'F', label: 'Toggle fullscreen' },
  { keys: '?', label: 'Show / hide shortcuts' },
];

type DirectSideTab = 'transcript' | 'notes';

export const DirectCallView: React.FC = () => {
  const {
    socket,
    sessionToken,
    userId,
    directCallPhase,
    activeDirectPeer,
    preferences,
    directRemoteStream,
    directConnectionState,
    directQuality,
    directCallDurationSec,
    directMedia,
    directBackground,
    directNoiseSuppression,
    endDirectCall,
    toggleDirectScreenShare,
    updatePreferences,
    saveRecord,
    pushToast,
  } = useNexora();

  const containerRef = useRef<HTMLDivElement | null>(null);
  const recentCaptionTimerRef = useRef<number | null>(null);
  const moreMenuRef = useRef<HTMLDivElement | null>(null);
  const latestSpeakerStatsRef = useRef<SpeakerStatEntry[]>([]);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isMiniView, setIsMiniView] = useState(false);
  const [devicesOpen, setDevicesOpen] = useState(false);
  const [effectsOpen, setEffectsOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [sideOpen, setSideOpen] = useState(false);
  const [sideTab, setSideTab] = useState<DirectSideTab>('transcript');
  const [captionsVisible, setCaptionsVisible] = useState(false);
  const [transcriptEntries, setTranscriptEntries] = useState<TranscriptEntry[]>([]);
  const [remoteInterim, setRemoteInterim] = useState<(InterimCaptionItem & { expiresAt: number }) | null>(null);
  const [recentFinalCaption, setRecentFinalCaption] = useState<ActiveCaptionLine | null>(null);
  const [meetingNotes, setMeetingNotes] = useState<GeneratedMeetingNotes | null>(null);
  const [notesLoading, setNotesLoading] = useState(false);
  const [notesError, setNotesError] = useState<string | null>(null);

  const isCallVisible = directCallPhase === 'connecting' || directCallPhase === 'connected';
  const { level: localMicLevel } = useAudioLevel(
    isCallVisible ? directNoiseSuppression.effectiveStream : null,
    directMedia.mediaState.audioEnabled
  );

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
    active: isCallVisible,
    audioEnabled: directMedia.mediaState.audioEnabled,
    onFinalTranscript: (text, language) => {
      if (!activeDirectPeer) return;
      const entry: TranscriptEntry = {
        id:
          typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
            ? crypto.randomUUID()
            : `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        callId: activeDirectPeer.callId,
        senderId: userId,
        senderName: preferences.displayName,
        text,
        isFinal: true,
        language,
        timestamp: Date.now(),
      };
      setTranscriptEntries((prev) => [...prev.slice(-499), entry]);
      showFinalCaptionBanner({
        id: entry.id,
        speakerName: 'You',
        text,
        language,
        isInterim: false,
        isSelf: true,
      });
      socket?.emit('call:transcript', {
        callId: activeDirectPeer.callId,
        targetUserId: activeDirectPeer.peerUserId,
        text,
        isFinal: true,
        language,
      });
    },
    onInterimTranscript: (text, language) => {
      if (!activeDirectPeer || !text.trim()) return;
      socket?.emit('call:transcript', {
        callId: activeDirectPeer.callId,
        targetUserId: activeDirectPeer.peerUserId,
        text,
        isFinal: false,
        language,
      });
    },
  });

  const captionTranslation = useCaptionTranslation({
    sessionToken,
    targetLanguage: preferences.preferredCaptionTranslationLang || 'off',
    entries: transcriptEntries,
    onChangeTargetLanguage: (lang) => {
      void updatePreferences({ preferredCaptionTranslationLang: lang });
    },
  });

  const speakerParticipants = useMemo(() => {
    const list = [
      {
        userId: userId || 'local',
        displayName: preferences.displayName,
      },
    ];
    if (activeDirectPeer) {
      list.push({
        userId: activeDirectPeer.peerUserId,
        displayName: activeDirectPeer.peerName || activeDirectPeer.peerUserId,
      });
    }
    return list;
  }, [activeDirectPeer, preferences.displayName, userId]);

  const speakerStats = useSpeakerStats({
    active: isCallVisible,
    currentUserId: userId,
    participants: speakerParticipants,
    entries: transcriptEntries,
  });

  latestSpeakerStatsRef.current = speakerStats.stats;

  useEffect(() => {
    if (!moreMenuOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMoreMenuOpen(false);
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (moreMenuRef.current && !moreMenuRef.current.contains(e.target as Node)) {
        setMoreMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [moreMenuOpen]);

  useEffect(() => {
    if (!isCallVisible) {
      setTranscriptEntries([]);
      setRemoteInterim(null);
      setRecentFinalCaption(null);
      setMeetingNotes(null);
      setNotesError(null);
      setSideOpen(false);
      setMoreMenuOpen(false);
      setCaptionsVisible(false);
      setIsMiniView(false);
      transcription.setEnabled(false);
      speakerStats.resetStats();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCallVisible]);

  // Persist transcript & AI notes continuously to local storage keyed by active callId
  useEffect(() => {
    if (!isCallVisible || !activeDirectPeer) return;
    if (transcriptEntries.length === 0 && !meetingNotes) return;
    saveRecord({
      historyId: activeDirectPeer.callId,
      kind: 'direct',
      targetId: activeDirectPeer.peerUserId,
      title: activeDirectPeer.peerName || activeDirectPeer.peerUserId,
      startedAt: activeDirectPeer.startedAt,
      updatedAt: Date.now(),
      durationSec: Math.max(1, directCallDurationSec),
      participants: [preferences.displayName, activeDirectPeer.peerName || activeDirectPeer.peerUserId],
      transcriptEntries,
      notes: meetingNotes,
      speakerStats: latestSpeakerStatsRef.current,
    });
  }, [
    activeDirectPeer,
    directCallDurationSec,
    isCallVisible,
    meetingNotes,
    preferences.displayName,
    saveRecord,
    transcriptEntries,
  ]);

  useEffect(() => {
    if (!socket || !isCallVisible || !activeDirectPeer) return;

    const handleCallTranscript = (entry: TranscriptEntry) => {
      if (entry.callId !== activeDirectPeer.callId) return;
      if (entry.isFinal) {
        setTranscriptEntries((prev) => {
          if (prev.some((item) => item.id === entry.id)) return prev;
          return [...prev.slice(-499), entry];
        });
        setRemoteInterim(null);
        showFinalCaptionBanner({
          id: entry.id,
          speakerName: entry.senderName,
          text: entry.text,
          language: entry.language,
          isInterim: false,
          isSelf: false,
        });
      } else {
        setRemoteInterim({
          senderId: entry.senderId,
          senderName: entry.senderName,
          text: entry.text,
          expiresAt: Date.now() + 4000,
        });
      }
    };

    socket.on('call:transcript', handleCallTranscript);
    return () => {
      socket.off('call:transcript', handleCallTranscript);
    };
  }, [activeDirectPeer, isCallVisible, showFinalCaptionBanner, socket]);

  useEffect(() => {
    if (!remoteInterim) return;
    const remaining = Math.max(200, remoteInterim.expiresAt - Date.now());
    const timer = window.setTimeout(() => setRemoteInterim(null), remaining);
    return () => window.clearTimeout(timer);
  }, [remoteInterim]);

  useEffect(() => {
    return () => {
      if (recentCaptionTimerRef.current !== null) {
        window.clearTimeout(recentCaptionTimerRef.current);
      }
    };
  }, []);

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
      // Ignore fullscreen failure
    }
  };

  const openSideTab = (tab: DirectSideTab) => {
    if (sideOpen && sideTab === tab) {
      setSideOpen(false);
      return;
    }
    setSideTab(tab);
    setSideOpen(true);
  };

  const handleToggleCaptions = () => {
    setCaptionsVisible((prev) => {
      const next = !prev;
      if (transcription.supported) {
        transcription.setEnabled(next);
      }
      if (next && !sideOpen) {
        setSideTab('transcript');
        setSideOpen(true);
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

  const localDisplayStream = directMedia.mediaState.screenSharing
    ? directMedia.screenStream
    : directBackground.effectiveStream;

  const recordingSources = useMemo<RecordingParticipantSource[]>(() => {
    const list: RecordingParticipantSource[] = [];
    if (activeDirectPeer) {
      list.push({
        id: activeDirectPeer.peerUserId,
        name: activeDirectPeer.peerName || activeDirectPeer.peerUserId,
        audioStream: directRemoteStream,
        videoStream: directRemoteStream,
      });
    }
    list.push({
      id: userId || 'local',
      name: preferences.displayName,
      audioStream: directNoiseSuppression.effectiveStream,
      videoStream: localDisplayStream,
    });
    return list;
  }, [
    activeDirectPeer,
    directNoiseSuppression.effectiveStream,
    directRemoteStream,
    localDisplayStream,
    preferences.displayName,
    userId,
  ]);

  const recorder = useCallRecorder({
    sessionTitle: activeDirectPeer
      ? `call-${activeDirectPeer.peerName || activeDirectPeer.peerUserId}`
      : 'direct-call',
    sources: recordingSources,
    onSaved: (filename) => {
      pushToast({
        type: 'success',
        title: 'Recording Downloaded',
        message: `Saved ${filename} to your device.`,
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

  useEffect(() => {
    if (!isCallVisible && recorder.isRecording) {
      recorder.stopRecording();
    }
  }, [isCallVisible, recorder]);

  const handleEndCallClick = () => {
    if (activeDirectPeer && (transcriptEntries.length > 0 || meetingNotes || speakerStats.totalSpeakingSec > 0)) {
      saveRecord({
        historyId: activeDirectPeer.callId,
        kind: 'direct',
        targetId: activeDirectPeer.peerUserId,
        title: activeDirectPeer.peerName || activeDirectPeer.peerUserId,
        startedAt: activeDirectPeer.startedAt,
        updatedAt: Date.now(),
        durationSec: Math.max(1, directCallDurationSec),
        participants: [preferences.displayName, activeDirectPeer.peerName || activeDirectPeer.peerUserId],
        transcriptEntries,
        notes: meetingNotes,
        speakerStats: speakerStats.stats,
      });
    }
    if (recorder.isRecording) {
      recorder.stopRecording();
    }
    endDirectCall();
  };

  const handleGenerateNotes = async () => {
    if (!sessionToken || !activeDirectPeer) {
      setNotesError('Session token unavailable.');
      return;
    }
    if (transcriptEntries.length === 0) {
      setNotesError('Enable Live Captions first so AI has spoken dialogue to summarize.');
      return;
    }
    setNotesLoading(true);
    setNotesError(null);
    try {
      const generated = await generateMeetingNotesApi(sessionToken, {
        sessionTitle: `Call with ${activeDirectPeer.peerName || activeDirectPeer.peerUserId}`,
        sessionType: 'direct',
        participants: [
          preferences.displayName,
          activeDirectPeer.peerName || activeDirectPeer.peerUserId,
        ],
        durationSec: directCallDurationSec,
        transcriptEntries: transcriptEntries.map((e) => ({
          senderName: e.senderId === userId ? preferences.displayName : e.senderName,
          text: e.text,
          timestamp: e.timestamp,
        })),
      });
      setMeetingNotes(generated);
      pushToast({
        type: 'success',
        title: 'AI Call Notes Ready',
        message: `Extracted ${generated.actionItems.length} action item(s).`,
      });
    } catch (err) {
      setNotesError(err instanceof Error ? err.message : 'Unable to generate call notes.');
    } finally {
      setNotesLoading(false);
    }
  };

  const handleToggleNoteActionItem = (actionId: string) => {
    setMeetingNotes((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        actionItems: prev.actionItems.map((item) =>
          item.id === actionId ? { ...item, completed: !item.completed } : item
        ),
      };
    });
  };

  useCallKeyboardShortcuts(isCallVisible, {
    onToggleAudio: directMedia.toggleAudio,
    onToggleVideo: directMedia.toggleVideo,
    onToggleScreenShare: () => void toggleDirectScreenShare(),
    onToggleTranscript: () => openSideTab('transcript'),
    onToggleNotes: () => openSideTab('notes'),
    onToggleRecord: recorder.toggleRecording,
    onToggleFullscreen: () => void toggleFullscreen(),
    onToggleHelp: () => setShortcutsOpen((open) => !open),
  });

  if (!isCallVisible) {
    return null;
  }

  const translationBadge =
    captionTranslation.targetLanguage !== 'off'
      ? getCaptionTranslationOption(captionTranslation.targetLanguage).shortLabel
      : null;

  const activeCaption: ActiveCaptionLine | null = transcription.interimText.trim()
    ? {
        speakerName: 'You',
        text: transcription.interimText.trim(),
        isInterim: true,
        isSelf: true,
      }
    : remoteInterim
    ? {
        speakerName: remoteInterim.senderName,
        text: remoteInterim.text,
        isInterim: true,
        isSelf: false,
      }
    : recentFinalCaption
    ? {
        ...recentFinalCaption,
        translatedText:
          recentFinalCaption.id && captionTranslation.targetLanguage !== 'off'
            ? captionTranslation.translationsByEntryId[recentFinalCaption.id] || null
            : null,
        translationBadge,
      }
    : null;

  const effectActive = directBackground.config.mode !== 'none';
  const moreActiveCount =
    (recorder.isRecording ? 1 : 0) +
    (directNoiseSuppression.isActive ? 1 : 0) +
    (effectActive ? 1 : 0);

  const qualityColor =
    directQuality.tier === 'excellent' || directQuality.tier === 'good'
      ? 'text-emerald-400'
      : directQuality.tier === 'fair'
        ? 'text-amber-400'
        : directQuality.tier === 'poor'
          ? 'text-rose-400'
          : 'text-slate-400';

  if (isMiniView) {
    return (
      <div
        role="region"
        aria-label="Floating call mini view"
        className="fixed right-4 bottom-4 z-40 w-80 overflow-hidden rounded-2xl border border-indigo-400/35 bg-[#0B0F1A]/95 text-slate-100 shadow-2xl backdrop-blur-md"
      >
        <div className="p-2 pb-0">
          <VideoTile
            stream={directRemoteStream}
            name={activeDirectPeer?.peerName || 'Remote Participant'}
            avatar={activeDirectPeer?.peerAvatar}
            statusBadge={activeDirectPeer?.peerStatusBadge}
            audioEnabled={true}
            videoEnabled={Boolean(directRemoteStream?.getVideoTracks().length)}
            audioOutputId={directMedia.selectedAudioOutput}
            compact
            className="aspect-video w-full"
          />
        </div>
        <div className="flex items-center justify-between gap-2 px-3 py-2.5">
          <div className="min-w-0">
            <p className="truncate text-xs font-semibold text-slate-100">
              {activeDirectPeer?.peerName || 'Direct Call'}
            </p>
            <p className="font-mono text-[11px] text-cyan-300 tabular-nums">
              {formatDuration(directCallDurationSec)}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={directMedia.toggleAudio}
              aria-label={directMedia.mediaState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
              className={`rounded-lg border p-2 transition-colors ${
                directMedia.mediaState.audioEnabled
                  ? 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
                  : 'border-rose-500/40 bg-rose-500/20 text-rose-200'
              }`}
            >
              {directMedia.mediaState.audioEnabled ? (
                <Mic className="h-3.5 w-3.5" />
              ) : (
                <MicOff className="h-3.5 w-3.5" />
              )}
            </button>
            <button
              type="button"
              onClick={() => setIsMiniView(false)}
              aria-label="Expand call view"
              title="Expand to full call"
              className="rounded-lg border border-white/10 bg-[#141A2E] p-2 text-slate-200 hover:bg-[#1B233D] transition-colors"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={handleEndCallClick}
              aria-label="End call"
              className="rounded-lg bg-rose-600 p-2 text-white hover:bg-rose-500 transition-colors"
            >
              <PhoneOff className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="fixed inset-0 z-40 flex flex-col bg-[#070913] text-slate-100"
    >
      {/* Top Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between border-b border-white/10 bg-[#0B0F1A]/90 px-4 sm:px-6 backdrop-blur-md">
        <div className="flex items-center gap-4 min-w-0">
          <NexoraLogo compact />
          <div className="flex min-w-0 items-center gap-2 text-xs sm:text-sm">
            <span className="truncate font-medium text-slate-100">
              {activeDirectPeer?.peerName || 'Direct Call'}
            </span>
            <span className="hidden sm:inline text-slate-500">·</span>
            <span className="hidden sm:inline font-mono text-xs text-slate-400">
              {activeDirectPeer?.peerUserId}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-4 text-xs shrink-0">
          <div className={`flex items-center gap-1.5 ${qualityColor}`}>
            <Signal className="h-3.5 w-3.5" />
            <span className="hidden sm:inline capitalize">
              {directQuality.tier !== 'unknown'
                ? `${directQuality.tier}${directQuality.rttMs !== null ? ` (${directQuality.rttMs}ms)` : ''}`
                : directConnectionState}
            </span>
          </div>
          <span className="font-mono text-slate-200 tabular-nums">
            {formatDuration(directCallDurationSec)}
          </span>
          <button
            type="button"
            onClick={() => setIsMiniView(true)}
            aria-label="Minimize to mini view"
            title="Mini View (Picture-in-Picture)"
            className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
          >
            <PictureInPicture2 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            aria-label="Keyboard shortcuts"
            title="Keyboard shortcuts (?)"
            className="hidden sm:inline-flex rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
          >
            <Keyboard className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => void toggleFullscreen()}
            aria-label={isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            className="rounded-lg p-2 text-slate-300 hover:bg-white/5 hover:text-white transition-colors"
          >
            {isFullscreen ? <Minimize2 className="h-4 w-4" /> : <Maximize2 className="h-4 w-4" />}
          </button>
        </div>
      </header>

      {/* Main Video Stage + Optional Transcript Drawer */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <main className="relative flex-1 overflow-hidden p-3 sm:p-5">
          <div className="grid h-full grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-2">
            <VideoTile
              stream={directRemoteStream}
              name={activeDirectPeer?.peerName || 'Remote Participant'}
              avatar={activeDirectPeer?.peerAvatar}
              statusBadge={activeDirectPeer?.peerStatusBadge}
              audioEnabled={true}
              videoEnabled={Boolean(directRemoteStream?.getVideoTracks().length)}
              audioOutputId={directMedia.selectedAudioOutput}
              onAudioActivity={(_lvl, spk) =>
                speakerStats.reportSpeaking(activeDirectPeer?.peerUserId || 'peer', spk)
              }
              className="h-full min-h-[240px]"
            />
            <VideoTile
              stream={localDisplayStream}
              audioLevelStream={directNoiseSuppression.effectiveStream}
              name={preferences.displayName}
              avatar={preferences.avatar}
              statusBadge={preferences.statusBadge}
              isLocal
              muted
              audioEnabled={directMedia.mediaState.audioEnabled}
              videoEnabled={directMedia.mediaState.videoEnabled}
              screenSharing={directMedia.mediaState.screenSharing}
              onAudioActivity={(_lvl, spk) => speakerStats.reportSpeaking(userId || 'local', spk)}
              className="h-full min-h-[200px]"
            />
          </div>
          <LiveCaptionsBar
            visible={captionsVisible}
            caption={activeCaption}
            listening={transcription.listening && directMedia.mediaState.audioEnabled}
          />
        </main>

        {sideOpen && (
          <aside className="fixed inset-y-14 right-0 z-30 flex w-full max-w-xs flex-col border-l border-white/10 bg-[#0B0F1A] shadow-2xl sm:w-80 lg:static lg:inset-auto">
            <div className="grid grid-cols-2 gap-1 border-b border-white/10 p-1.5">
              <button
                type="button"
                onClick={() => openSideTab('transcript')}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sideTab === 'transcript'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Transcript
              </button>
              <button
                type="button"
                onClick={() => openSideTab('notes')}
                className={`rounded-lg py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  sideTab === 'notes'
                    ? 'bg-indigo-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                AI Notes
              </button>
            </div>

            <div className="min-h-0 flex-1">
              {sideTab === 'transcript' ? (
                <TranscriptPanel
                  entries={transcriptEntries}
                  currentUserId={userId}
                  sessionTitle={`Call with ${activeDirectPeer?.peerName || 'Participant'}`}
                  sessionStartedAt={activeDirectPeer?.startedAt}
                  supported={transcription.supported}
                  enabled={transcription.enabled}
                  listening={transcription.listening}
                  audioEnabled={directMedia.mediaState.audioEnabled}
                  language={transcription.language}
                  translationLanguage={captionTranslation.targetLanguage}
                  translationsByEntryId={captionTranslation.translationsByEntryId}
                  translating={captionTranslation.translating}
                  translationError={captionTranslation.error}
                  speakerStats={speakerStats.stats}
                  totalSpeakingSec={speakerStats.totalSpeakingSec}
                  error={transcription.error}
                  localInterimText={transcription.interimText}
                  remoteInterims={remoteInterim ? [remoteInterim] : []}
                  onToggleTranscription={handleToggleTranscriptionInPanel}
                  onChangeLanguage={transcription.setLanguage}
                  onChangeTranslationLanguage={captionTranslation.setTargetLanguage}
                  onClearEntries={() => setTranscriptEntries([])}
                  onExported={(format) =>
                    pushToast({
                      type: 'success',
                      title: 'Transcript Exported',
                      message: `Downloaded transcript as .${format.toUpperCase()}.`,
                    })
                  }
                  onClose={() => setSideOpen(false)}
                />
              ) : (
                <MeetingNotesPanel
                  notes={meetingNotes}
                  loading={notesLoading}
                  error={notesError}
                  transcriptCount={transcriptEntries.length}
                  sessionTitle={`Call with ${activeDirectPeer?.peerName || 'Participant'}`}
                  participants={[
                    preferences.displayName,
                    activeDirectPeer?.peerName || activeDirectPeer?.peerUserId || 'Participant',
                  ]}
                  onGenerate={() => void handleGenerateNotes()}
                  onToggleActionItem={handleToggleNoteActionItem}
                  onExported={(format) =>
                    pushToast({
                      type: 'success',
                      title: 'Notes Exported',
                      message: `Downloaded AI call notes as .${format.toUpperCase()}.`,
                    })
                  }
                  onClose={() => setSideOpen(false)}
                />
              )}
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Controls Dock */}
      <footer className="flex shrink-0 items-center justify-center border-t border-white/10 bg-[#0B0F1A]/95 px-4 py-3 backdrop-blur-md">
        <div className="flex flex-wrap items-center justify-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={directMedia.toggleAudio}
            aria-label={directMedia.mediaState.audioEnabled ? 'Mute microphone' : 'Unmute microphone'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              directMedia.mediaState.audioEnabled
                ? 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
                : 'border-rose-500/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            }`}
          >
            {directMedia.mediaState.audioEnabled ? (
              <Mic className="h-4 w-4" />
            ) : (
              <MicOff className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {directMedia.mediaState.audioEnabled ? 'Mute' : 'Unmute'}
            </span>
            {directMedia.mediaState.audioEnabled && (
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
            onClick={directMedia.toggleVideo}
            aria-label={directMedia.mediaState.videoEnabled ? 'Turn off camera' : 'Turn on camera'}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              directMedia.mediaState.videoEnabled
                ? 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
                : 'border-rose-500/40 bg-rose-500/20 text-rose-200 hover:bg-rose-500/30'
            }`}
          >
            {directMedia.mediaState.videoEnabled ? (
              <Video className="h-4 w-4" />
            ) : (
              <VideoOff className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {directMedia.mediaState.videoEnabled ? 'Camera' : 'Start Video'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => void toggleDirectScreenShare()}
            aria-label={
              directMedia.mediaState.screenSharing ? 'Stop sharing screen' : 'Share screen'
            }
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              directMedia.mediaState.screenSharing
                ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                : 'border-white/10 bg-[#141A2E] text-slate-100 hover:bg-[#1B233D]'
            }`}
          >
            {directMedia.mediaState.screenSharing ? (
              <MonitorOff className="h-4 w-4" />
            ) : (
              <Monitor className="h-4 w-4" />
            )}
            <span className="hidden sm:inline">
              {directMedia.mediaState.screenSharing ? 'Stop Share' : 'Share Screen'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleToggleCaptions}
            aria-label={captionsVisible ? 'Hide live captions' : 'Show live captions'}
            aria-pressed={captionsVisible}
            title="Live captions (T)"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              captionsVisible
                ? 'border-cyan-400/50 bg-cyan-500/15 text-cyan-200 hover:bg-cyan-500/25'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <Subtitles className="h-4 w-4" />
            <span className="hidden md:inline">Captions</span>
            {translationBadge && (
              <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-100">
                {translationBadge}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => openSideTab('transcript')}
            aria-label="Toggle transcript panel"
            aria-pressed={sideOpen && sideTab === 'transcript'}
            title="Transcript & Speaker Stats (T)"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              sideOpen && sideTab === 'transcript'
                ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <FileText className="h-4 w-4" />
            <span className="hidden lg:inline">Transcript</span>
          </button>

          <button
            type="button"
            onClick={() => openSideTab('notes')}
            aria-label="Toggle AI call notes"
            aria-pressed={sideOpen && sideTab === 'notes'}
            title="AI call notes (N)"
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
              sideOpen && sideTab === 'notes'
                ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-200 hover:bg-indigo-500/30'
                : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
            }`}
          >
            <ListChecks className="h-4 w-4" />
            <span className="hidden lg:inline">AI Notes</span>
          </button>

          <div ref={moreMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setMoreMenuOpen((o) => !o)}
              aria-label="More call tools"
              aria-expanded={moreMenuOpen}
              aria-haspopup="menu"
              className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                moreMenuOpen || recorder.isRecording
                  ? 'border-indigo-400/60 bg-indigo-500/20 text-indigo-100 hover:bg-indigo-500/30'
                  : 'border-white/10 bg-[#141A2E] text-slate-200 hover:bg-[#1B233D]'
              }`}
            >
              <MoreHorizontal className="h-4 w-4" />
              <span className="hidden md:inline">More</span>
              {moreActiveCount > 0 && (
                <span className="rounded bg-cyan-500/25 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-cyan-100 tabular-nums">
                  {recorder.isRecording ? formatDuration(recorder.elapsedSec) : moreActiveCount}
                </span>
              )}
            </button>

            {moreMenuOpen && (
              <div
                role="menu"
                aria-label="More call tools menu"
                className="absolute bottom-full right-0 z-50 mb-3 w-64 rounded-2xl border border-white/15 bg-[#0B1020]/98 p-2 shadow-2xl backdrop-blur-xl"
              >
                <div className="space-y-0.5">
                  {recorder.supported && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        recorder.toggleRecording();
                        setMoreMenuOpen(false);
                      }}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                        recorder.isRecording
                          ? 'bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
                          : 'text-slate-200 hover:bg-white/8'
                      }`}
                    >
                      <span className="flex items-center gap-2">
                        {recorder.isRecording ? (
                          <Square className="h-3.5 w-3.5 fill-rose-400 text-rose-400" />
                        ) : (
                          <Circle className="h-3.5 w-3.5 text-rose-400" />
                        )}
                        <span>{recorder.isRecording ? 'Stop Recording' : 'Record Call'}</span>
                      </span>
                      <kbd className="rounded border border-white/10 bg-[#0A0F1D] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                        R
                      </kbd>
                    </button>
                  )}

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => directNoiseSuppression.toggleSuppression()}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      directNoiseSuppression.isActive
                        ? 'bg-indigo-500/20 text-cyan-100 hover:bg-indigo-500/30'
                        : 'text-slate-200 hover:bg-white/8'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <AudioLines className="h-4 w-4 text-slate-400" />
                      <span>
                        {directNoiseSuppression.isActive ? 'Noise Filter: On' : 'Noise Filter: Off'}
                      </span>
                    </span>
                    {directNoiseSuppression.isActive && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        {directNoiseSuppression.mode}
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setEffectsOpen(true);
                      setMoreMenuOpen(false);
                    }}
                    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors ${
                      effectActive
                        ? 'bg-indigo-500/20 text-cyan-100 hover:bg-indigo-500/30'
                        : 'text-slate-200 hover:bg-white/8'
                    }`}
                  >
                    <span className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-slate-400" />
                      <span>Background Effects</span>
                    </span>
                    {effectActive && (
                      <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 font-mono text-[10px] text-cyan-200">
                        On
                      </span>
                    )}
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setDevicesOpen(true);
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-white/8 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Settings2 className="h-4 w-4 text-slate-400" />
                      <span>Audio &amp; Video Devices</span>
                    </span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setShortcutsOpen(true);
                      setMoreMenuOpen(false);
                    }}
                    className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-200 hover:bg-white/8 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Keyboard className="h-4 w-4 text-slate-400" />
                      <span>Keyboard Shortcuts</span>
                    </span>
                    <kbd className="rounded border border-white/10 bg-[#0A0F1D] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                      ?
                    </kbd>
                  </button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleEndCallClick}
            aria-label="End call"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-rose-600 px-5 py-2.5 text-sm font-medium text-white hover:bg-rose-500 transition-colors whitespace-nowrap"
          >
            <PhoneOff className="h-4 w-4" />
            <span>End Call</span>
          </button>
        </div>
      </footer>

      <BackgroundEffectsPanel
        open={effectsOpen}
        onClose={() => setEffectsOpen(false)}
        config={directBackground.config}
        customImageUrl={directBackground.customImageUrl}
        hasActiveCamera={
          directMedia.mediaState.videoEnabled &&
          Boolean(directMedia.localStream?.getVideoTracks().some((t) => t.readyState === 'live'))
        }
        error={directBackground.error}
        onSelectMode={directBackground.setMode}
        onChangeBlurIntensity={directBackground.setBlurIntensity}
        onSelectPreset={directBackground.selectPreset}
        onSelectCustomImage={directBackground.selectCustomImage}
        onUploadCustomImage={(file) => {
          directBackground.uploadCustomImage(file);
        }}
        onClearCustomImage={directBackground.clearCustomImage}
      />

      <DeviceSettingsPanel
        open={devicesOpen}
        onClose={() => setDevicesOpen(false)}
        audioInputs={directMedia.audioInputs}
        videoInputs={directMedia.videoInputs}
        audioOutputs={directMedia.audioOutputs}
        selectedAudioInput={directMedia.selectedAudioInput}
        selectedVideoInput={directMedia.selectedVideoInput}
        selectedAudioOutput={directMedia.selectedAudioOutput}
        onSelectAudioInput={(id) => void directMedia.switchAudioInput(id)}
        onSelectVideoInput={(id) => void directMedia.switchVideoInput(id)}
        onSelectAudioOutput={directMedia.setAudioOutput}
        audioLevelStream={directNoiseSuppression.effectiveStream}
        audioEnabled={directMedia.mediaState.audioEnabled}
        noiseSuppressionMode={directNoiseSuppression.mode}
        noiseSuppressionActive={directNoiseSuppression.isProcessing}
        noiseGateOpen={directNoiseSuppression.gateOpen}
        onSelectNoiseSuppressionMode={directNoiseSuppression.setMode}
      />

      <KeyboardShortcutsModal
        open={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
        shortcuts={DIRECT_CALL_SHORTCUTS}
      />
    </div>
  );
};
