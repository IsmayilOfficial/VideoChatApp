import { useCallback, useEffect, useRef, useState } from 'react';
import { MediaState } from '../types/nexora';

export interface MediaDevicesState {
  audioInputs: MediaDeviceInfo[];
  videoInputs: MediaDeviceInfo[];
  audioOutputs: MediaDeviceInfo[];
  selectedAudioInput: string;
  selectedVideoInput: string;
  selectedAudioOutput: string;
  localStream: MediaStream | null;
  screenStream: MediaStream | null;
  mediaState: MediaState;
  permissionStatus: 'idle' | 'prompting' | 'granted' | 'denied' | 'unavailable';
  permissionError: string | null;
  startMedia: (opts?: { audioDeviceId?: string; videoDeviceId?: string }) => Promise<MediaStream | null>;
  stopAllMedia: () => void;
  toggleAudio: () => boolean;
  setAudioEnabled: (enabled: boolean) => boolean;
  toggleVideo: () => boolean;
  switchAudioInput: (deviceId: string) => Promise<MediaStreamTrack | null>;
  switchVideoInput: (deviceId: string) => Promise<MediaStreamTrack | null>;
  setAudioOutput: (deviceId: string) => void;
  startScreenShare: () => Promise<MediaStream | null>;
  stopScreenShare: () => MediaStreamTrack | null;
  refreshDevices: () => Promise<void>;
}

export function useMediaDevices(initialPrefs?: {
  audioInput?: string;
  videoInput?: string;
  audioOutput?: string;
  noiseSuppression?: boolean;
  echoCancellation?: boolean;
}): MediaDevicesState {
  const [audioInputs, setAudioInputs] = useState<MediaDeviceInfo[]>([]);
  const [videoInputs, setVideoInputs] = useState<MediaDeviceInfo[]>([]);
  const [audioOutputs, setAudioOutputs] = useState<MediaDeviceInfo[]>([]);
  const [selectedAudioInput, setSelectedAudioInput] = useState(initialPrefs?.audioInput || '');
  const [selectedVideoInput, setSelectedVideoInput] = useState(initialPrefs?.videoInput || '');
  const [selectedAudioOutput, setSelectedAudioOutput] = useState(initialPrefs?.audioOutput || '');

  const [localStream, setLocalStream] = useState<MediaStream | null>(null);
  const [screenStream, setScreenStream] = useState<MediaStream | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<
    'idle' | 'prompting' | 'granted' | 'denied' | 'unavailable'
  >('idle');
  const [permissionError, setPermissionError] = useState<string | null>(null);

  const [mediaState, setMediaState] = useState<MediaState>({
    audioEnabled: true,
    videoEnabled: true,
    screenSharing: false,
  });

  const localStreamRef = useRef<MediaStream | null>(null);
  const screenStreamRef = useRef<MediaStream | null>(null);

  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const mics = devices.filter((d) => d.kind === 'audioinput');
      const cams = devices.filter((d) => d.kind === 'videoinput');
      const speakers = devices.filter((d) => d.kind === 'audiooutput');
      setAudioInputs(mics);
      setVideoInputs(cams);
      setAudioOutputs(speakers);

      if (!selectedAudioInput && mics[0]?.deviceId) {
        setSelectedAudioInput(mics[0].deviceId);
      }
      if (!selectedVideoInput && cams[0]?.deviceId) {
        setSelectedVideoInput(cams[0].deviceId);
      }
      if (!selectedAudioOutput && speakers[0]?.deviceId) {
        setSelectedAudioOutput(speakers[0].deviceId);
      }
    } catch {
      // Ignore enumeration errors
    }
  }, [selectedAudioInput, selectedVideoInput, selectedAudioOutput]);

  useEffect(() => {
    void refreshDevices();
    const handler = () => void refreshDevices();
    navigator.mediaDevices?.addEventListener?.('devicechange', handler);
    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handler);
    };
  }, [refreshDevices]);

  const stopAllMedia = useCallback(() => {
    if (localStreamRef.current) {
      for (const track of localStreamRef.current.getTracks()) {
        track.stop();
      }
      localStreamRef.current = null;
      setLocalStream(null);
    }
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        track.stop();
      }
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    setMediaState((prev) => ({ ...prev, screenSharing: false }));
  }, []);

  useEffect(() => {
    return () => {
      stopAllMedia();
    };
  }, [stopAllMedia]);

  const startMedia = useCallback(
    async (opts?: { audioDeviceId?: string; videoDeviceId?: string }): Promise<MediaStream | null> => {
      if (!navigator.mediaDevices?.getUserMedia) {
        setPermissionStatus('unavailable');
        setPermissionError('Camera and microphone access requires a secure browser context (HTTPS).');
        setMediaState({ audioEnabled: false, videoEnabled: false, screenSharing: false });
        return null;
      }

      setPermissionStatus('prompting');
      setPermissionError(null);

      const audioId = opts?.audioDeviceId || selectedAudioInput;
      const videoId = opts?.videoDeviceId || selectedVideoInput;

      const audioConstraints: MediaTrackConstraints = {
        echoCancellation: initialPrefs?.echoCancellation ?? true,
        noiseSuppression: initialPrefs?.noiseSuppression ?? true,
        ...(audioId ? { deviceId: { exact: audioId } } : {}),
      };
      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 1280 },
        height: { ideal: 720 },
        ...(videoId ? { deviceId: { exact: videoId } } : {}),
      };

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: audioConstraints,
          video: videoConstraints,
        });

        if (localStreamRef.current) {
          for (const track of localStreamRef.current.getTracks()) {
            track.stop();
          }
        }

        localStreamRef.current = stream;
        setLocalStream(stream);
        setPermissionStatus('granted');
        setMediaState({
          audioEnabled: stream.getAudioTracks().some((t) => t.enabled),
          videoEnabled: stream.getVideoTracks().some((t) => t.enabled),
          screenSharing: false,
        });
        await refreshDevices();
        return stream;
      } catch (err) {
        // Fallback: try audio-only if camera failed or is absent
        try {
          const audioOnly = await navigator.mediaDevices.getUserMedia({
            audio: audioConstraints,
            video: false,
          });
          localStreamRef.current = audioOnly;
          setLocalStream(audioOnly);
          setPermissionStatus('granted');
          setPermissionError('No camera detected. Joined with audio only.');
          setMediaState({ audioEnabled: true, videoEnabled: false, screenSharing: false });
          await refreshDevices();
          return audioOnly;
        } catch {
          const name = (err as DOMException)?.name || '';
          if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
            setPermissionStatus('denied');
            setPermissionError(
              'Camera/microphone permission was denied. You can join in listen-only mode or update browser permissions.'
            );
          } else {
            setPermissionStatus('unavailable');
            setPermissionError(
              'No camera or microphone found. You can still join in listen-only mode.'
            );
          }
          setMediaState({ audioEnabled: false, videoEnabled: false, screenSharing: false });
          return null;
        }
      }
    },
    [
      initialPrefs?.echoCancellation,
      initialPrefs?.noiseSuppression,
      refreshDevices,
      selectedAudioInput,
      selectedVideoInput,
    ]
  );

  const setAudioEnabled = useCallback((enabled: boolean): boolean => {
    const stream = localStreamRef.current;
    if (!stream) {
      setMediaState((prev) => ({ ...prev, audioEnabled: false }));
      return false;
    }
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) {
      setMediaState((prev) => ({ ...prev, audioEnabled: false }));
      return false;
    }
    for (const track of tracks) {
      track.enabled = enabled;
    }
    setMediaState((prev) => ({ ...prev, audioEnabled: enabled }));
    return enabled;
  }, []);

  const toggleAudio = useCallback((): boolean => {
    const stream = localStreamRef.current;
    if (!stream) return false;
    const tracks = stream.getAudioTracks();
    if (tracks.length === 0) return false;
    const next = !tracks[0].enabled;
    return setAudioEnabled(next);
  }, [setAudioEnabled]);

  const toggleVideo = useCallback((): boolean => {
    const stream = localStreamRef.current;
    if (!stream) return false;
    const tracks = stream.getVideoTracks();
    if (tracks.length === 0) return false;
    const next = !tracks[0].enabled;
    for (const track of tracks) {
      track.enabled = next;
    }
    setMediaState((prev) => ({ ...prev, videoEnabled: next }));
    return next;
  }, []);

  const switchAudioInput = useCallback(
    async (deviceId: string): Promise<MediaStreamTrack | null> => {
      setSelectedAudioInput(deviceId);
      if (!navigator.mediaDevices?.getUserMedia) return null;
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: {
            deviceId: { exact: deviceId },
            echoCancellation: initialPrefs?.echoCancellation ?? true,
            noiseSuppression: initialPrefs?.noiseSuppression ?? true,
          },
          video: false,
        });
        const newTrack = newStream.getAudioTracks()[0] || null;
        if (!newTrack) return null;
        newTrack.enabled = mediaState.audioEnabled;

        if (localStreamRef.current) {
          for (const oldTrack of localStreamRef.current.getAudioTracks()) {
            oldTrack.stop();
            localStreamRef.current.removeTrack(oldTrack);
          }
          localStreamRef.current.addTrack(newTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        } else {
          localStreamRef.current = newStream;
          setLocalStream(newStream);
        }
        return newTrack;
      } catch {
        return null;
      }
    },
    [initialPrefs?.echoCancellation, initialPrefs?.noiseSuppression, mediaState.audioEnabled]
  );

  const switchVideoInput = useCallback(
    async (deviceId: string): Promise<MediaStreamTrack | null> => {
      setSelectedVideoInput(deviceId);
      if (!navigator.mediaDevices?.getUserMedia) return null;
      try {
        const newStream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } },
        });
        const newTrack = newStream.getVideoTracks()[0] || null;
        if (!newTrack) return null;
        newTrack.enabled = mediaState.videoEnabled;

        if (localStreamRef.current) {
          for (const oldTrack of localStreamRef.current.getVideoTracks()) {
            oldTrack.stop();
            localStreamRef.current.removeTrack(oldTrack);
          }
          localStreamRef.current.addTrack(newTrack);
          setLocalStream(new MediaStream(localStreamRef.current.getTracks()));
        } else {
          localStreamRef.current = newStream;
          setLocalStream(newStream);
        }
        return newTrack;
      } catch {
        return null;
      }
    },
    [mediaState.videoEnabled]
  );

  const startScreenShare = useCallback(async (): Promise<MediaStream | null> => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      return null;
    }
    try {
      const display = await navigator.mediaDevices.getDisplayMedia({
        video: true,
        audio: false,
      });
      screenStreamRef.current = display;
      setScreenStream(display);
      setMediaState((prev) => ({ ...prev, screenSharing: true }));
      return display;
    } catch {
      return null;
    }
  }, []);

  const stopScreenShare = useCallback((): MediaStreamTrack | null => {
    if (screenStreamRef.current) {
      for (const track of screenStreamRef.current.getTracks()) {
        track.stop();
      }
      screenStreamRef.current = null;
      setScreenStream(null);
    }
    setMediaState((prev) => ({ ...prev, screenSharing: false }));
    return localStreamRef.current?.getVideoTracks()[0] || null;
  }, []);

  return {
    audioInputs,
    videoInputs,
    audioOutputs,
    selectedAudioInput,
    selectedVideoInput,
    selectedAudioOutput,
    localStream,
    screenStream,
    mediaState,
    permissionStatus,
    permissionError,
    startMedia,
    stopAllMedia,
    toggleAudio,
    setAudioEnabled,
    toggleVideo,
    switchAudioInput,
    switchVideoInput,
    setAudioOutput: setSelectedAudioOutput,
    startScreenShare,
    stopScreenShare,
    refreshDevices,
  };
}
