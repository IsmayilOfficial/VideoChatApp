import React from 'react';
import { MotionConfig } from 'framer-motion';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/AppShell';
import { DirectCallView } from './components/DirectCallView';
import { IncomingCallModal } from './components/IncomingCallModal';
import { ToastContainer } from './components/ToastContainer';
import { NexoraProvider } from './context/NexoraContext';
import { DashboardPage } from './pages/DashboardPage';
import { HistoryPage } from './pages/HistoryPage';
import { MeetingRoomPage } from './pages/MeetingRoomPage';
import { MeetingsPage } from './pages/MeetingsPage';
import { SettingsPage } from './pages/SettingsPage';

export const App: React.FC = () => {
  return (
    <MotionConfig reducedMotion="user">
      <BrowserRouter>
        <NexoraProvider>
          <Routes>
            <Route path="/room/:roomId" element={<MeetingRoomPage />} />
            <Route
              path="/"
              element={
                <AppShell>
                  <DashboardPage />
                </AppShell>
              }
            />
            <Route
              path="/meetings"
              element={
                <AppShell>
                  <MeetingsPage />
                </AppShell>
              }
            />
            <Route
              path="/history"
              element={
                <AppShell>
                  <HistoryPage />
                </AppShell>
              }
            />
            <Route
              path="/settings"
              element={
                <AppShell>
                  <SettingsPage />
                </AppShell>
              }
            />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>

          <IncomingCallModal />
          <DirectCallView />
          <ToastContainer />
        </NexoraProvider>
      </BrowserRouter>
    </MotionConfig>
  );
};

export default App;
