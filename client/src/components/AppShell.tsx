import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Clock,
  LayoutDashboard,
  Plus,
  RefreshCw,
  Settings,
  Video,
  WifiOff,
} from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { createMeetingRoom } from '../services/api';
import { getInitials } from '../utils/formatters';
import { CreateRoomModal } from './CreateRoomModal';
import { NexoraLogo } from './NexoraLogo';

const navItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/meetings', label: 'Meetings', icon: Video },
  { to: '/history', label: 'History', icon: Clock },
  { to: '/settings', label: 'Settings', icon: Settings },
];

const pageTitles: Record<string, string> = {
  '/': 'Dashboard',
  '/meetings': 'Meetings & Direct Calls',
  '/history': 'Call History',
  '/settings': 'Profile & Devices',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { preferences, userId, socketStatus, sessionToken, pushToast } = useNexora();
  const location = useLocation();
  const navigate = useNavigate();
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [creatingInstant, setCreatingInstant] = useState(false);

  const pageTitle = pageTitles[location.pathname] || 'Workspace';

  const handleInstantMeeting = async () => {
    if (!sessionToken) {
      setCreateModalOpen(true);
      return;
    }
    setCreatingInstant(true);
    try {
      const room = await createMeetingRoom(sessionToken, {
        title: `${preferences.displayName}'s Meeting`,
      });
      navigate(`/room/${room.id}`);
    } catch (err) {
      pushToast({
        type: 'error',
        title: 'Failed to Start Meeting',
        message: err instanceof Error ? err.message : 'Unable to create meeting.',
      });
    } finally {
      setCreatingInstant(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-[#070913] text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col border-r border-white/10 bg-[#0A0E1B]">
        <div className="flex h-16 items-center border-b border-white/10 px-6">
          <Link to="/" className="focus-visible:outline-none">
            <NexoraLogo />
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-5">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/'}
                className={({ isActive }) =>
                  `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors whitespace-nowrap ${
                    isActive
                      ? 'bg-indigo-600/15 text-indigo-200 border border-indigo-500/30'
                      : 'text-slate-400 hover:bg-white/[0.04] hover:text-slate-100 border border-transparent'
                  }`
                }
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t border-white/10 p-4">
          <button
            type="button"
            onClick={() => setCreateModalOpen(true)}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2.5 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Custom Room Options</span>
          </button>

          <Link
            to="/settings"
            className="flex items-center gap-3 rounded-xl p-2 hover:bg-white/[0.04] transition-colors"
          >
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-indigo-400/30 bg-indigo-500/15 font-display text-xs font-semibold text-indigo-200">
              {getInitials(preferences.displayName)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium text-slate-100">
                {preferences.displayName}
              </p>
              <div className="flex items-center gap-1.5 text-xs text-slate-400">
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 rounded-full ${
                    socketStatus === 'connected'
                      ? 'bg-emerald-400'
                      : socketStatus === 'reconnecting' || socketStatus === 'connecting'
                        ? 'bg-amber-400'
                        : 'bg-rose-400'
                  }`}
                />
                <span className="truncate font-mono">{userId || 'Connecting...'}</span>
              </div>
            </div>
          </Link>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex min-w-0 flex-1 flex-col pb-20 lg:pb-0">
        {/* Top Bar Contract: Context title / Status / Primary CTA */}
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-white/10 bg-[#070913]/90 px-4 sm:px-8 backdrop-blur-md">
          <div className="flex items-center gap-3 min-w-0">
            <div className="lg:hidden">
              <Link to="/">
                <NexoraLogo compact />
              </Link>
            </div>
            <h1 className="truncate font-display text-base sm:text-lg font-semibold text-slate-100">
              {pageTitle}
            </h1>
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-400">
              <span
                aria-hidden="true"
                className={`h-2 w-2 rounded-full ${
                  socketStatus === 'connected'
                    ? 'bg-emerald-400'
                    : socketStatus === 'reconnecting' || socketStatus === 'connecting'
                      ? 'bg-amber-400'
                      : 'bg-rose-400'
                }`}
              />
              <span>
                {socketStatus === 'connected'
                  ? 'Signaling Online'
                  : socketStatus === 'reconnecting'
                    ? 'Reconnecting'
                    : socketStatus === 'connecting'
                      ? 'Connecting'
                      : 'Disconnected'}
              </span>
            </div>

            <button
              type="button"
              disabled={creatingInstant}
              onClick={() => void handleInstantMeeting()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-indigo-600 px-4 py-2 text-xs sm:text-sm font-medium text-white hover:bg-indigo-500 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
            >
              <Video className="h-4 w-4" />
              <span>{creatingInstant ? 'Starting...' : 'New Meeting'}</span>
            </button>
          </div>
        </header>

        {/* Live Reconnection Banner */}
        {(socketStatus === 'disconnected' || socketStatus === 'reconnecting') && (
          <div className="flex items-center justify-center gap-2 border-b border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-200">
            {socketStatus === 'reconnecting' ? (
              <>
                <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                <span>Connection interrupted. Reconnecting to NEXORA signaling...</span>
              </>
            ) : (
              <>
                <WifiOff className="h-3.5 w-3.5" />
                <span>Signaling server disconnected. Check your network connection.</span>
              </>
            )}
          </div>
        )}

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-8 sm:py-8">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation (within 15% mobile sticky height cap) */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-white/10 bg-[#0A0E1B]/95 px-2 py-1.5 backdrop-blur-md lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === '/'}
              className={({ isActive }) =>
                `flex min-h-[44px] min-w-[64px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors ${
                  isActive ? 'text-indigo-300' : 'text-slate-400 hover:text-slate-200'
                }`
              }
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
      </nav>

      <CreateRoomModal open={createModalOpen} onClose={() => setCreateModalOpen(false)} />
    </div>
  );
};
