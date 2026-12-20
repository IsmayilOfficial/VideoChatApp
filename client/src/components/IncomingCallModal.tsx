import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Phone, PhoneIncoming, PhoneOff, X } from 'lucide-react';
import { useNexora } from '../context/NexoraContext';
import { AnimatedStatusBadge, UserAvatar } from './UserAvatar';

export const IncomingCallModal: React.FC = () => {
  const {
    directCallPhase,
    incomingCall,
    activeDirectPeer,
    acceptDirectCall,
    rejectDirectCall,
    cancelDirectCall,
  } = useNexora();

  return (
    <AnimatePresence>
      {directCallPhase === 'incoming_ringing' && incomingCall && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Incoming video call"
            className="w-full max-w-sm rounded-2xl border border-indigo-500/30 bg-[#0D1221] p-6 text-center shadow-2xl"
          >
            <div className="flex justify-center">
              <UserAvatar
                name={incomingCall.fromName}
                avatar={incomingCall.fromAvatar}
                statusBadge={incomingCall.fromStatusBadge}
                size="lg"
                speaking
              />
            </div>

            <div className="mt-4 flex items-center justify-center gap-1.5 text-xs font-medium text-cyan-400">
              <PhoneIncoming className="h-3.5 w-3.5" />
              <span>Incoming NEXORA Call</span>
            </div>

            <h2 className="mt-2 font-display text-xl font-semibold text-slate-100">
              {incomingCall.fromName}
            </h2>
            <p className="mt-1 font-mono text-xs text-slate-400">{incomingCall.fromUserId}</p>
            {incomingCall.fromStatusBadge && incomingCall.fromStatusBadge !== 'active' && (
              <div className="mt-2 flex justify-center">
                <AnimatedStatusBadge statusBadge={incomingCall.fromStatusBadge} compact />
              </div>
            )}

            <div className="mt-6 grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={rejectDirectCall}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/20 transition-colors"
              >
                <PhoneOff className="h-4 w-4" />
                <span>Decline</span>
              </button>
              <button
                type="button"
                onClick={() => void acceptDirectCall()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-indigo-500 transition-colors"
              >
                <Phone className="h-4 w-4" />
                <span>Answer</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}

      {directCallPhase === 'outgoing_ringing' && activeDirectPeer && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
        >
          <motion.div
            initial={{ scale: 0.95, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            exit={{ scale: 0.95, opacity: 0 }}
            transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
            role="dialog"
            aria-modal="true"
            aria-label="Outgoing video call"
            className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#0D1221] p-6 text-center shadow-2xl"
          >
            <div className="flex justify-center">
              <UserAvatar
                name={activeDirectPeer.peerName}
                avatar={activeDirectPeer.peerAvatar}
                statusBadge={activeDirectPeer.peerStatusBadge}
                size="lg"
              />
            </div>

            <p className="mt-4 text-xs font-medium text-indigo-300">Calling...</p>
            <h2 className="mt-1 font-display text-xl font-semibold text-slate-100">
              {activeDirectPeer.peerUserId}
            </h2>
            <p className="mt-1 text-xs text-slate-400">Waiting for recipient to answer</p>

            <div className="mt-6">
              <button
                type="button"
                onClick={cancelDirectCall}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-medium text-white hover:bg-rose-500 transition-colors"
              >
                <X className="h-4 w-4" />
                <span>Cancel Call</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
