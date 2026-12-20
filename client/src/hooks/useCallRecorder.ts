import { useCallback, useEffect, useRef, useState } from 'react';
import { uploadCloudRecording } from '../services/api';
import { CloudRecording, TranscriptEntry } from '../types/nexora';

export interface RecordingParticipantSource {
  id: string;
  name: string;
  audioStream: MediaStream | null;
  videoStream: MediaStream | null;
}

interface UseCallRecorderOptions {
  sessionTitle: string;
  roomId?: string;
  sessionToken?: string;
  sources: RecordingParticipantSource[];
  transcriptEntries?: TranscriptEntry[];
  autoUploadToCloud?: boolean;
  onSaved?: (filename: string) => void;
  onCloudUploaded?: (recording: CloudRecording) => void;
  onError?: (message: string) => void;
}

interface AttachedVideo {
  video: HTMLVideoElement;
  streamId: string;
  name: string;
}

function getSupportedMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
    'video/mp4',
  ];
  for (const type of candidates) {
    if (typeof MediaRecorder.isTypeSupported !== 'function' || MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}

function sanitizeFilenameSlug(value: string): string {
  const clean = value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 42);
  return clean || 'nexora-session';
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'NX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

export function useCallRecorder({
  sessionTitle,
  roomId = 'general',
  sessionToken,
  sources,
  transcriptEntries = [],
  autoUploadToCloud = true,
  onSaved,
  onCloudUploaded,
  onError,
}: UseCallRecorderOptions) {
  const supported =
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof HTMLCanvasElement !== 'undefined' &&
    typeof HTMLCanvasElement.prototype.captureStream === 'function';

  const [isRecording, setIsRecording] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);

  const sourcesRef = useRef(sources);
  const titleRef = useRef(sessionTitle);
  const roomIdRef = useRef(roomId);
  const sessionTokenRef = useRef(sessionToken);
  const transcriptEntriesRef = useRef(transcriptEntries);
  const autoUploadToCloudRef = useRef(autoUploadToCloud);
  const onSavedRef = useRef(onSaved);
  const onCloudUploadedRef = useRef(onCloudUploaded);
  const onErrorRef = useRef(onError);

  sourcesRef.current = sources;
  titleRef.current = sessionTitle;
  roomIdRef.current = roomId;
  sessionTokenRef.current = sessionToken;
  transcriptEntriesRef.current = transcriptEntries;
  autoUploadToCloudRef.current = autoUploadToCloud;
  onSavedRef.current = onSaved;
  onCloudUploadedRef.current = onCloudUploaded;
  onErrorRef.current = onError;

  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<BlobPart[]>([]);
  const drawTimerRef = useRef<number | null>(null);
  const clockTimerRef = useRef<number | null>(null);
  const startedAtRef = useRef<number>(0);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const combinedStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const audioNodesRef = useRef<Map<string, MediaStreamAudioSourceNode>>(new Map());
  const videoElementsRef = useRef<Map<string, AttachedVideo>>(new Map());

  const syncTracksToMixer = useCallback(() => {
    const currentSources = sourcesRef.current;

    // 1. Sync Video Elements
    const activeIds = new Set(currentSources.map((s) => s.id));
    for (const [id, entry] of videoElementsRef.current.entries()) {
      if (!activeIds.has(id)) {
        entry.video.srcObject = null;
        videoElementsRef.current.delete(id);
      }
    }

    for (const source of currentSources) {
      const videoTrack = source.videoStream?.getVideoTracks()[0];
      const streamId = videoTrack && videoTrack.readyState === 'live' ? videoTrack.id : 'none';
      const existing = videoElementsRef.current.get(source.id);

      if (!existing) {
        const video = document.createElement('video');
        video.muted = true;
        video.playsInline = true;
        video.autoplay = true;
        if (source.videoStream && streamId !== 'none') {
          video.srcObject = source.videoStream;
          void video.play().catch(() => {});
        }
        videoElementsRef.current.set(source.id, {
          video,
          streamId,
          name: source.name,
        });
      } else {
        existing.name = source.name;
        if (existing.streamId !== streamId) {
          existing.streamId = streamId;
          if (source.videoStream && streamId !== 'none') {
            existing.video.srcObject = source.videoStream;
            void existing.video.play().catch(() => {});
          } else {
            existing.video.srcObject = null;
          }
        }
      }
    }

    // 2. Sync Audio Tracks into AudioContext destination
    const audioCtx = audioCtxRef.current;
    const audioDest = audioDestRef.current;
    if (audioCtx && audioDest) {
      const liveTrackMap = new Map<string, MediaStreamTrack>();
      for (const source of currentSources) {
        const audioTrack = source.audioStream?.getAudioTracks()[0];
        if (audioTrack && audioTrack.readyState === 'live') {
          liveTrackMap.set(audioTrack.id, audioTrack);
        }
      }

      for (const [trackId, node] of audioNodesRef.current.entries()) {
        if (!liveTrackMap.has(trackId)) {
          try {
            node.disconnect();
          } catch {
            // Ignore
          }
          audioNodesRef.current.delete(trackId);
        }
      }

      for (const [trackId, track] of liveTrackMap.entries()) {
        if (!audioNodesRef.current.has(trackId)) {
          try {
            const node = audioCtx.createMediaStreamSource(new MediaStream([track]));
            node.connect(audioDest);
            audioNodesRef.current.set(trackId, node);
          } catch {
            // Ignore invalid audio track
          }
        }
      }
    }
  }, []);

  useEffect(() => {
    if (isRecording) {
      syncTracksToMixer();
    }
  }, [isRecording, sources, syncTracksToMixer]);

  const cleanupResources = useCallback(() => {
    if (drawTimerRef.current !== null) {
      window.clearInterval(drawTimerRef.current);
      drawTimerRef.current = null;
    }
    if (clockTimerRef.current !== null) {
      window.clearInterval(clockTimerRef.current);
      clockTimerRef.current = null;
    }
    for (const entry of videoElementsRef.current.values()) {
      entry.video.srcObject = null;
    }
    videoElementsRef.current.clear();

    for (const node of audioNodesRef.current.values()) {
      try {
        node.disconnect();
      } catch {
        // Ignore
      }
    }
    audioNodesRef.current.clear();

    if (combinedStreamRef.current) {
      for (const track of combinedStreamRef.current.getTracks()) {
        track.stop();
      }
      combinedStreamRef.current = null;
    }

    if (audioCtxRef.current) {
      void audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    audioDestRef.current = null;
    canvasRef.current = null;
    recorderRef.current = null;
  }, []);

  const drawCompositeFrame = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const width = canvas.width;
    const height = canvas.height;

    ctx.fillStyle = '#070913';
    ctx.fillRect(0, 0, width, height);

    const activeSources = sourcesRef.current;
    const count = Math.max(1, activeSources.length);
    const cols = count === 1 ? 1 : count <= 4 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const gap = 16;
    const cellW = Math.floor((width - gap * (cols + 1)) / cols);
    const cellH = Math.floor((height - gap * (rows + 1)) / rows);

    activeSources.forEach((source, index) => {
      const col = index % cols;
      const row = Math.floor(index / cols);
      const x = gap + col * (cellW + gap);
      const y = gap + row * (cellH + gap);

      ctx.save();
      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.clip();

      ctx.fillStyle = '#0D1221';
      ctx.fillRect(x, y, cellW, cellH);

      const attached = videoElementsRef.current.get(source.id);
      const video = attached?.video;
      const hasLiveVideo =
        Boolean(video && video.srcObject && video.readyState >= 2 && video.videoWidth > 0) &&
        Boolean(source.videoStream?.getVideoTracks().some((t) => t.readyState === 'live' && t.enabled));

      if (hasLiveVideo && video) {
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const scale = Math.max(cellW / vw, cellH / vh);
        const dw = vw * scale;
        const dh = vh * scale;
        const dx = x + (cellW - dw) / 2;
        const dy = y + (cellH - dh) / 2;
        ctx.drawImage(video, dx, dy, dw, dh);
      } else {
        ctx.fillStyle = '#141B33';
        ctx.beginPath();
        ctx.arc(x + cellW / 2, y + cellH / 2 - 10, 40, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#C7D2FE';
        ctx.font = '600 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(getInitials(source.name), x + cellW / 2, y + cellH / 2 - 10);
      }

      // Bottom scrim + participant name
      const scrim = ctx.createLinearGradient(0, y + cellH - 54, 0, y + cellH);
      scrim.addColorStop(0, 'rgba(7, 9, 19, 0)');
      scrim.addColorStop(1, 'rgba(7, 9, 19, 0.85)');
      ctx.fillStyle = scrim;
      ctx.fillRect(x, y + cellH - 54, cellW, 54);

      ctx.fillStyle = '#F1F5F9';
      ctx.font = '500 16px sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'bottom';
      ctx.fillText(source.name, x + 16, y + cellH - 14);

      ctx.restore();

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
      ctx.lineWidth = 1.5;
      drawRoundedRect(ctx, x, y, cellW, cellH, 16);
      ctx.stroke();
    });
  }, []);

  const stopRecording = useCallback(() => {
    const recorder = recorderRef.current;
    if (!recorder || recorder.state === 'inactive') {
      cleanupResources();
      setIsRecording(false);
      setElapsedSec(0);
      return;
    }
    try {
      recorder.stop();
    } catch {
      cleanupResources();
      setIsRecording(false);
      setElapsedSec(0);
    }
  }, [cleanupResources]);

  const startRecording = useCallback(() => {
    if (!supported) {
      onErrorRef.current?.('Browser recording is not supported in this browser.');
      return;
    }
    if (recorderRef.current && recorderRef.current.state !== 'inactive') {
      return;
    }

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      canvasRef.current = canvas;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const audioCtx = new AudioCtx();
        if (audioCtx.state === 'suspended') {
          void audioCtx.resume().catch(() => {});
        }
        const dest = audioCtx.createMediaStreamDestination();
        audioCtxRef.current = audioCtx;
        audioDestRef.current = dest;
      }

      syncTracksToMixer();
      drawCompositeFrame();

      const canvasStream = canvas.captureStream(24);
      const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];
      const mixedAudioTrack = audioDestRef.current?.stream.getAudioTracks()[0];
      if (mixedAudioTrack) {
        tracks.push(mixedAudioTrack);
      }

      const combinedStream = new MediaStream(tracks);
      combinedStreamRef.current = combinedStream;

      const mimeType = getSupportedMimeType();
      const recorder = mimeType
        ? new MediaRecorder(combinedStream, { mimeType, videoBitsPerSecond: 2_200_000 })
        : new MediaRecorder(combinedStream);

      chunksRef.current = [];
      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const recordedMime = recorder.mimeType || mimeType || 'video/webm';
        const ext = recordedMime.includes('mp4') ? 'mp4' : 'webm';
        const blob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];

        cleanupResources();
        setIsRecording(false);
        setElapsedSec(0);

        if (blob.size === 0) {
          onErrorRef.current?.('Recording stopped with no captured media data.');
          return;
        }

        const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 16);
        const filename = `nexora-${sanitizeFilenameSlug(titleRef.current)}-${stamp}.${ext}`;
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
        window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
        onSavedRef.current?.(filename);

        if (autoUploadToCloudRef.current) {
          const recDuration = Math.max(1, Math.floor((Date.now() - startedAtRef.current) / 1000));
          void uploadCloudRecording(
            {
              title: titleRef.current,
              roomId: roomIdRef.current,
              durationSec: recDuration,
              blob,
              transcriptEntries: transcriptEntriesRef.current,
            },
            sessionTokenRef.current
          )
            .then((cloudRec) => {
              onCloudUploadedRef.current?.(cloudRec);
            })
            .catch((err) => {
              console.warn('[NEXORA] Auto cloud recording upload skipped or failed:', err);
            });
        }
      };

      recorder.onerror = () => {
        cleanupResources();
        setIsRecording(false);
        setElapsedSec(0);
        onErrorRef.current?.('Recording stopped unexpectedly due to a media encoder error.');
      };

      recorderRef.current = recorder;
      startedAtRef.current = Date.now();
      setElapsedSec(0);
      setIsRecording(true);

      drawTimerRef.current = window.setInterval(drawCompositeFrame, Math.round(1000 / 24));
      clockTimerRef.current = window.setInterval(() => {
        setElapsedSec(Math.floor((Date.now() - startedAtRef.current) / 1000));
      }, 1000);

      recorder.start(1000);
    } catch (err) {
      cleanupResources();
      setIsRecording(false);
      setElapsedSec(0);
      onErrorRef.current?.(
        err instanceof Error ? err.message : 'Unable to start local meeting recording.'
      );
    }
  }, [cleanupResources, drawCompositeFrame, supported, syncTracksToMixer]);

  const toggleRecording = useCallback(() => {
    if (isRecording) {
      stopRecording();
    } else {
      startRecording();
    }
  }, [isRecording, startRecording, stopRecording]);

  useEffect(() => {
    return () => {
      if (recorderRef.current && recorderRef.current.state !== 'inactive') {
        try {
          recorderRef.current.stop();
        } catch {
          cleanupResources();
        }
      } else {
        cleanupResources();
      }
    };
  }, [cleanupResources]);

  return {
    supported,
    isRecording,
    elapsedSec,
    startRecording,
    stopRecording,
    toggleRecording,
  };
}
