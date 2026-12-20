import React, { useRef, useState, useEffect } from 'react';
import { Maximize2, Mic, MicOff, Video, X } from 'lucide-react';
import { RoomParticipant } from '../types/nexora';

interface FloatingPipTileProps {
  open: boolean;
  onClose: () => void;
  onRestore: () => void;
  localStream: MediaStream | null;
  remoteStream: MediaStream | null;
  activeParticipant: RoomParticipant | null;
  currentUserId: string;
  isAudioEnabled: boolean;
  isVideoEnabled: boolean;
}

export const FloatingPipTile: React.FC<FloatingPipTileProps> = ({
  open,
  onClose,
  onRestore,
  localStream,
  remoteStream,
  activeParticipant,
  currentUserId,
  isAudioEnabled,
  isVideoEnabled,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [position, setPosition] = useState({ x: 24, y: 24 });
  const draggingRef = useRef(false);
  const dragOffsetRef = useRef({ x: 0, y: 0 });

  const isRemote = Boolean(activeParticipant && activeParticipant.userId !== currentUserId);
  const streamToPlay = isRemote ? remoteStream : localStream;

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (streamToPlay) {
      video.srcObject = streamToPlay;
      void video.play().catch(() => {});
    } else {
      video.srcObject = null;
    }
  }, [streamToPlay]);

  if (!open) return null;

  const handlePointerDown = (e: React.PointerEvent) => {
    draggingRef.current = true;
    dragOffsetRef.current = {
      x: e.clientX - position.x,
      y: e.clientY - position.y,
    };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!draggingRef.current) return;
    setPosition({
      x: Math.max(12, Math.min(window.innerWidth - 300, e.clientX - dragOffsetRef.current.x)),
      y: Math.max(12, Math.min(window.innerHeight - 200, e.clientY - dragOffsetRef.current.y)),
    });
  };

  const handlePointerUp = (e: React.PointerEvent) => {
    draggingRef.current = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore
    }
  };

  const displayName = isRemote ? activeParticipant?.displayName : 'You';
  const audioOn = isRemote ? activeParticipant?.mediaState.audioEnabled : isAudioEnabled;
  const videoOn = isRemote ? activeParticipant?.mediaState.videoEnabled : isVideoEnabled;

  return (
    <div
      style={{ right: `${position.x}px`, bottom: `${position.y}px` }}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      className="fixed z-50 flex w-72 flex-col overflow-hidden rounded-2xl border border-cyan-400/50 bg-[#0B0F1A] shadow-2xl backdrop-blur-md cursor-grab active:cursor-grabbing"
    >
      <div className="flex items-center justify-between border-b border-white/10 bg-[#12182B] px-3 py-2">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
          <span className="h-2 w-2 rounded-full bg-emerald-400 animate-pulse" />
          <span className="truncate">{displayName} (PiP)</span>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onRestore}
            aria-label="Restore meeting view"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            title="Restore Full View"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close PiP"
            className="rounded p-1 text-slate-300 hover:bg-white/10 hover:text-white transition-colors"
            title="Close PiP"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div className="relative aspect-[16/10] bg-[#070913] flex items-center justify-center overflow-hidden">
        {videoOn && streamToPlay ? (
          <video
            ref={videoRef}
            playsInline
            muted={!isRemote}
            autoPlay
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400">
            <Video className="h-8 w-8 mb-1 text-slate-600" />
            <span className="text-[11px]">Camera Off</span>
          </div>
        )}

        <div className="absolute bottom-2 left-2 flex items-center gap-1.5 rounded-lg bg-black/60 px-2 py-1 text-[11px] text-white backdrop-blur-sm">
          {audioOn ? <Mic className="h-3 w-3 text-emerald-400" /> : <MicOff className="h-3 w-3 text-rose-400" />}
          <span className="truncate max-w-[140px]">{displayName}</span>
        </div>
      </div>
    </div>
  );
};
