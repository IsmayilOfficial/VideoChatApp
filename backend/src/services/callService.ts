import crypto from 'crypto';
import { config } from '../config/env';
import {
  DirectCallRecord,
  ParticipantStatusBadge,
  UserAvatarConfig,
} from '../types/signaling';

export class CallService {
  private calls = new Map<string, DirectCallRecord>();
  private userActiveCall = new Map<string, string>();

  isUserBusy(userId: string): boolean {
    return this.userActiveCall.has(userId);
  }

  getActiveCallForUser(userId: string): DirectCallRecord | undefined {
    const callId = this.userActiveCall.get(userId);
    if (!callId) return undefined;
    return this.calls.get(callId);
  }

  getCall(callId: string): DirectCallRecord | undefined {
    return this.calls.get(callId);
  }

  initiateCall(params: {
    callerId: string;
    callerName: string;
    callerAvatar?: UserAvatarConfig;
    callerStatusBadge?: ParticipantStatusBadge;
    calleeId: string;
    calleeName: string;
    onTimeout: (record: DirectCallRecord) => void;
  }): { ok: true; record: DirectCallRecord } | { ok: false; code: 'self' | 'caller_busy' | 'callee_busy'; message: string } {
    if (params.callerId === params.calleeId) {
      return { ok: false, code: 'self', message: 'You cannot call your own NEXORA ID.' };
    }

    if (this.userActiveCall.has(params.callerId)) {
      return { ok: false, code: 'caller_busy', message: 'You already have an active or ringing call.' };
    }

    if (this.userActiveCall.has(params.calleeId)) {
      return { ok: false, code: 'callee_busy', message: 'The recipient is currently on another call.' };
    }

    const callId = crypto.randomUUID();
    const record: DirectCallRecord = {
      callId,
      callerId: params.callerId,
      callerName: params.callerName,
      callerAvatar: params.callerAvatar,
      callerStatusBadge: params.callerStatusBadge,
      calleeId: params.calleeId,
      calleeName: params.calleeName,
      state: 'ringing',
      createdAt: Date.now(),
    };

    record.timeoutHandle = setTimeout(() => {
      const current = this.calls.get(callId);
      if (!current || current.state !== 'ringing') return;
      current.state = 'timeout';
      this.cleanupCall(callId);
      params.onTimeout(current);
    }, config.callRingTimeoutMs);

    this.calls.set(callId, record);
    this.userActiveCall.set(params.callerId, callId);
    this.userActiveCall.set(params.calleeId, callId);

    return { ok: true, record };
  }

  acceptCall(callId: string, userId: string): { ok: true; record: DirectCallRecord } | { ok: false; message: string } {
    const record = this.calls.get(callId);
    if (!record) {
      return { ok: false, message: 'Call session no longer exists.' };
    }
    if (record.calleeId !== userId) {
      return { ok: false, message: 'Only the call recipient can accept this call.' };
    }
    if (record.state !== 'ringing') {
      return { ok: false, message: `Cannot accept call in state ${record.state}.` };
    }

    if (record.timeoutHandle) {
      clearTimeout(record.timeoutHandle);
      record.timeoutHandle = undefined;
    }
    record.state = 'accepted';
    record.acceptedAt = Date.now();
    return { ok: true, record };
  }

  rejectCall(callId: string, userId: string): DirectCallRecord | null {
    const record = this.calls.get(callId);
    if (!record || record.calleeId !== userId || record.state !== 'ringing') {
      return null;
    }
    record.state = 'rejected';
    this.cleanupCall(callId);
    return record;
  }

  cancelCall(callId: string, userId: string): DirectCallRecord | null {
    const record = this.calls.get(callId);
    if (!record || record.callerId !== userId || record.state !== 'ringing') {
      return null;
    }
    record.state = 'cancelled';
    this.cleanupCall(callId);
    return record;
  }

  endCall(callId: string, userId: string): DirectCallRecord | null {
    const record = this.calls.get(callId);
    if (!record) return null;
    if (record.callerId !== userId && record.calleeId !== userId) {
      return null;
    }
    record.state = 'ended';
    this.cleanupCall(callId);
    return record;
  }

  canRelayCallSignal(callId: string, senderId: string, targetId: string): boolean {
    const record = this.calls.get(callId);
    if (!record) return false;
    if (record.state !== 'ringing' && record.state !== 'accepted') return false;
    return (
      (record.callerId === senderId && record.calleeId === targetId) ||
      (record.calleeId === senderId && record.callerId === targetId)
    );
  }

  private cleanupCall(callId: string): void {
    const record = this.calls.get(callId);
    if (!record) return;
    if (record.timeoutHandle) {
      clearTimeout(record.timeoutHandle);
      record.timeoutHandle = undefined;
    }
    if (this.userActiveCall.get(record.callerId) === callId) {
      this.userActiveCall.delete(record.callerId);
    }
    if (this.userActiveCall.get(record.calleeId) === callId) {
      this.userActiveCall.delete(record.calleeId);
    }
    this.calls.delete(callId);
  }
}

export const callService = new CallService();
