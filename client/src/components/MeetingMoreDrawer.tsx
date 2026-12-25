import React, { useEffect, useRef } from 'react';
import {
  AudioLines,
  BarChart3,
  Bot,
  Circle,
  Cloud,
  FileText,
  Keyboard,
  Layers,
  LayoutGrid,
  ListOrdered,
  Maximize2,
  Minimize2,
  Palette,
  PenTool,
  PictureInPicture2,
  Settings2,
  Sparkles,
  Split,
  Square,
} from 'lucide-react';
import { formatDuration } from '../utils/formatters';

export interface MeetingMoreDrawerProps {
  open: boolean;
  onClose: () => void;
  // Active states & counts
  copilotOpen: boolean;
  notesOpen: boolean;
  whiteboardOpen: boolean;
  whiteboardCount: number;
  unreadBoardUpdates: boolean;
  pollsOpen: boolean;
  pollsBadgeCount: number;
  agendaOpen: boolean;
  recorderSupported: boolean;
  isRecording: boolean;
  recordingElapsedSec: number;
  noiseSuppressionActive: boolean;
  noiseSuppressionMode: string;
  effectActive: boolean;
  hasCustomRoomTheme: boolean;
  pipOpen: boolean;
  breakoutOpen: boolean;
  layoutMode: 'gallery' | 'spotlight';
  isFullscreen: boolean;
  // Actions
  onToggleCopilot: () => void;
  onToggleNotes: () => void;
  onToggleWhiteboard: () => void;
  onTogglePolls: () => void;
  onToggleAgenda: () => void;
  onToggleRecording: () => void;
  onOpenCloudRecordings: () => void;
  onToggleNoiseSuppression: () => void;
  onOpenEffects: () => void;
  onOpenTheme: () => void;
  onOpenAvatar: () => void;
  onOpenDevices: () => void;
  onOpenBreakouts: () => void;
  onTogglePipTile: () => void;
  onToggleBrowserPip: () => void;
  onToggleLayout: () => void;
  onOpenShortcuts: () => void;
  onToggleFullscreen: () => void;
}

interface DrawerRowProps {
  icon: React.FC<{ className?: string }>;
  label: string;
  hint?: string;
  active?: boolean;
  danger?: boolean;
  badge?: string | null;
  onClick: () => void;
}

const DrawerRow: React.FC<DrawerRowProps> = ({
  icon: Icon,
  label,
  hint,
  active = false,
  danger = false,
  badge,
  onClick,
}) => (
  <button
    type="button"
    role="menuitem"
    onClick={onClick}
    className={`flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-400 ${
      danger
        ? 'bg-rose-500/15 text-rose-200 hover:bg-rose-500/25'
        : active
          ? 'bg-indigo-500/20 text-cyan-100 hover:bg-indigo-500/30'
          : 'text-slate-200 hover:bg-white/8'
    }`}
  >
    <span className="flex min-w-0 items-center gap-2.5">
      <Icon
        className={`h-4 w-4 shrink-0 ${
          danger ? 'text-rose-400' : active ? 'text-cyan-300' : 'text-slate-400'
        }`}
      />
      <span className="truncate">{label}</span>
    </span>
    <span className="flex shrink-0 items-center gap-1.5">
      {badge && (
        <span
          className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
            danger
              ? 'bg-rose-500/25 text-rose-100'
              : 'bg-cyan-500/20 text-cyan-200'
          }`}
        >
          {badge}
        </span>
      )}
      {hint && (
        <kbd className="rounded border border-white/10 bg-[#0A0F1D] px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
          {hint}
        </kbd>
      )}
    </span>
  </button>
);

export const MeetingMoreDrawer: React.FC<MeetingMoreDrawerProps> = ({
  open,
  onClose,
  copilotOpen,
  notesOpen,
  whiteboardOpen,
  whiteboardCount,
  unreadBoardUpdates,
  pollsOpen,
  pollsBadgeCount,
  agendaOpen,
  recorderSupported,
  isRecording,
  recordingElapsedSec,
  noiseSuppressionActive,
  noiseSuppressionMode,
  effectActive,
  hasCustomRoomTheme,
  pipOpen,
  breakoutOpen,
  layoutMode,
  isFullscreen,
  onToggleCopilot,
  onToggleNotes,
  onToggleWhiteboard,
  onTogglePolls,
  onToggleAgenda,
  onToggleRecording,
  onOpenCloudRecordings,
  onToggleNoiseSuppression,
  onOpenEffects,
  onOpenTheme,
  onOpenAvatar,
  onOpenDevices,
  onOpenBreakouts,
  onTogglePipTile,
  onToggleBrowserPip,
  onToggleLayout,
  onOpenShortcuts,
  onToggleFullscreen,
}) => {
  const panelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    const handleClickOutside = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        const targetEl = e.target as HTMLElement | null;
        if (targetEl?.closest('[data-more-drawer-trigger="true"]')) {
          return;
        }
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    document.addEventListener('mousedown', handleClickOutside);
    return () => {
      window.removeEventListener('keydown', handleKey);
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [open, onClose]);

  if (!open) return null;

  const runAndClose = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <div
      ref={panelRef}
      role="menu"
      aria-label="More meeting tools"
      className="absolute bottom-full right-0 z-50 mb-3 w-[320px] sm:w-[440px] max-h-[72vh] overflow-y-auto rounded-2xl border border-white/15 bg-[#0B1020]/98 p-3.5 shadow-2xl backdrop-blur-xl"
    >
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {/* Column 1 */}
        <div className="space-y-3">
          <div>
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              AI &amp; Collaboration
            </p>
            <div className="space-y-0.5">
              <DrawerRow
                icon={Bot}
                label="AI Co-Pilot"
                active={copilotOpen}
                onClick={() => runAndClose(onToggleCopilot)}
              />
              <DrawerRow
                icon={FileText}
                label="AI Notes"
                hint="N"
                active={notesOpen}
                onClick={() => runAndClose(onToggleNotes)}
              />
              <DrawerRow
                icon={PenTool}
                label="Whiteboard"
                hint="B"
                active={whiteboardOpen}
                badge={
                  whiteboardCount > 0 || unreadBoardUpdates
                    ? String(whiteboardCount || '!')
                    : null
                }
                onClick={() => runAndClose(onToggleWhiteboard)}
              />
              <DrawerRow
                icon={BarChart3}
                label="Polls"
                active={pollsOpen}
                badge={pollsBadgeCount > 0 ? String(pollsBadgeCount) : null}
                onClick={() => runAndClose(onTogglePolls)}
              />
              <DrawerRow
                icon={ListOrdered}
                label="Agenda & Timer"
                active={agendaOpen}
                onClick={() => runAndClose(onToggleAgenda)}
              />
              <DrawerRow
                icon={Split}
                label="Breakout Rooms"
                active={breakoutOpen}
                badge={breakoutOpen ? 'Live' : null}
                onClick={() => runAndClose(onOpenBreakouts)}
              />
            </div>
          </div>

          <div>
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Recording &amp; Media
            </p>
            <div className="space-y-0.5">
              {recorderSupported && (
                <DrawerRow
                  icon={isRecording ? Square : Circle}
                  label={isRecording ? 'Stop Recording' : 'Record Meeting'}
                  hint="R"
                  danger={isRecording}
                  badge={isRecording ? formatDuration(recordingElapsedSec) : null}
                  onClick={() => runAndClose(onToggleRecording)}
                />
              )}
              <DrawerRow
                icon={Cloud}
                label="Cloud Recordings"
                onClick={() => runAndClose(onOpenCloudRecordings)}
              />
            </div>
          </div>
        </div>

        {/* Column 2 */}
        <div className="space-y-3">
          <div>
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              Audio, Video &amp; Studio
            </p>
            <div className="space-y-0.5">
              <DrawerRow
                icon={AudioLines}
                label={noiseSuppressionActive ? 'Noise Filter: On' : 'Noise Filter: Off'}
                active={noiseSuppressionActive}
                badge={noiseSuppressionActive ? noiseSuppressionMode : null}
                onClick={() => {
                  onToggleNoiseSuppression();
                }}
              />
              <DrawerRow
                icon={Layers}
                label="Background Effects"
                active={effectActive}
                badge={effectActive ? 'On' : null}
                onClick={() => runAndClose(onOpenEffects)}
              />
              <DrawerRow
                icon={Palette}
                label="Room Theme"
                hint="G"
                active={hasCustomRoomTheme}
                onClick={() => runAndClose(onOpenTheme)}
              />
              <DrawerRow
                icon={Sparkles}
                label="Avatar & Status"
                onClick={() => runAndClose(onOpenAvatar)}
              />
              <DrawerRow
                icon={Settings2}
                label="Audio & Video Devices"
                onClick={() => runAndClose(onOpenDevices)}
              />
            </div>
          </div>

          <div>
            <p className="px-2 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
              View &amp; Shortcuts
            </p>
            <div className="space-y-0.5">
              <DrawerRow
                icon={LayoutGrid}
                label={layoutMode === 'gallery' ? 'Spotlight View' : 'Gallery View'}
                hint="L"
                onClick={() => runAndClose(onToggleLayout)}
              />
              <DrawerRow
                icon={PictureInPicture2}
                label="Floating Mini Tile"
                active={pipOpen}
                onClick={() => runAndClose(onTogglePipTile)}
              />
              <DrawerRow
                icon={PictureInPicture2}
                label="Browser PiP Window"
                onClick={() => runAndClose(onToggleBrowserPip)}
              />
              <DrawerRow
                icon={isFullscreen ? Minimize2 : Maximize2}
                label={isFullscreen ? 'Exit Fullscreen' : 'Enter Fullscreen'}
                hint="F"
                onClick={() => runAndClose(onToggleFullscreen)}
              />
              <DrawerRow
                icon={Keyboard}
                label="Keyboard Shortcuts"
                hint="?"
                onClick={() => runAndClose(onOpenShortcuts)}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
