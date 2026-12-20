import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Custom Avatars & Animated Status Badges Sync', () => {
  const { app, server, io } = createApp();
  let baseUrl = '';

  beforeAll(async () => {
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => {
        const addr = server.address() as AddressInfo;
        baseUrl = `http://127.0.0.1:${addr.port}`;
        resolve();
      });
    });
  });

  afterAll(async () => {
    io.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  async function createAuthenticatedClient(name: string): Promise<{
    userId: string;
    token: string;
    socket: Socket;
  }> {
    const res = await request(app)
      .post('/api/auth/session')
      .send({ displayName: name })
      .expect(200);

    const { userId, token } = res.body as { userId: string; token: string };
    const socket = ioClient(baseUrl, {
      auth: { token },
      transports: ['websocket'],
      forceNew: true,
    });

    await new Promise<void>((resolve, reject) => {
      socket.on('connect', () => resolve());
      socket.on('connect_error', (err) => reject(err));
    });

    return { userId, token, socket };
  }

  it('hydrates avatar and statusBadge on room:join and broadcasts live room:profile-update changes', async () => {
    const host = await createAuthenticatedClient('Host One');
    const guest = await createAuthenticatedClient('Guest Two');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Avatar Sync Room' })
        .expect(201);

      const roomId = roomRes.body.id as string;

      const hostAvatar = {
        style: 'badge-icon' as const,
        gradientId: 'cyan-ocean' as const,
        iconId: 'headphones' as const,
        frameRing: 'prism' as const,
        customImageUrl: null,
      };

      await new Promise<void>((resolve) => {
        host.socket.emit(
          'room:join',
          {
            roomId,
            avatar: hostAvatar,
            statusBadge: 'presenting',
          },
          resolve
        );
      });

      const guestJoinedRes = await new Promise<{
        ok: boolean;
        participants: Array<{
          userId: string;
          avatar?: typeof hostAvatar;
          statusBadge?: string;
        }>;
      }>((resolve) => {
        guest.socket.emit(
          'room:join',
          {
            roomId,
            avatar: {
              style: 'initials',
              gradientId: 'emerald-mint',
              iconId: 'sparkles',
              frameRing: 'aurora',
              customImageUrl: null,
            },
            statusBadge: 'listening',
          },
          resolve
        );
      });

      expect(guestJoinedRes.ok).toBe(true);
      const syncedHost = guestJoinedRes.participants.find((p) => p.userId === host.userId);
      expect(syncedHost?.avatar?.gradientId).toBe('cyan-ocean');
      expect(syncedHost?.avatar?.iconId).toBe('headphones');
      expect(syncedHost?.statusBadge).toBe('presenting');

      // Live profile update from guest reaches host
      const hostReceivedProfile = new Promise<{
        roomId: string;
        userId: string;
        statusBadge?: string;
        avatar?: { gradientId: string; frameRing: string };
      }>((resolve) => {
        host.socket.once('room:participant-profile', resolve);
      });

      const updateRes = await new Promise<{ ok: boolean }>((resolve) => {
        guest.socket.emit(
          'room:profile-update',
          {
            roomId,
            statusBadge: 'brb',
            avatar: {
              style: 'initials',
              gradientId: 'rose-crimson',
              iconId: 'sparkles',
              frameRing: 'pulse',
              customImageUrl: null,
            },
          },
          resolve
        );
      });

      expect(updateRes.ok).toBe(true);
      const broadcasted = await hostReceivedProfile;
      expect(broadcasted.userId).toBe(guest.userId);
      expect(broadcasted.statusBadge).toBe('brb');
      expect(broadcasted.avatar?.gradientId).toBe('rose-crimson');
      expect(broadcasted.avatar?.frameRing).toBe('pulse');

      // Reject unsafe SVG data URI payloads
      const unsafeUpdateRes = await new Promise<{ ok: boolean; error?: string }>((resolve) => {
        guest.socket.emit(
          'room:profile-update',
          {
            roomId,
            avatar: {
              style: 'custom',
              gradientId: 'indigo-violet',
              iconId: 'sparkles',
              frameRing: 'aurora',
              customImageUrl: 'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
            },
          },
          resolve
        );
      });

      expect(unsafeUpdateRes.ok).toBe(false);
    } finally {
      host.socket.disconnect();
      guest.socket.disconnect();
    }
  });

  it('propagates avatar and statusBadge through direct call:initiate and call:accept', async () => {
    const caller = await createAuthenticatedClient('Caller A');
    const callee = await createAuthenticatedClient('Callee B');

    try {
      const incomingPromise = new Promise<{
        callId: string;
        fromAvatar?: { gradientId: string };
        fromStatusBadge?: string;
      }>((resolve) => {
        callee.socket.once('call:incoming', resolve);
      });

      const initRes = await new Promise<{ ok: boolean; callId?: string }>((resolve) => {
        caller.socket.emit(
          'call:initiate',
          {
            targetUserId: callee.userId,
            avatar: {
              style: 'badge-icon',
              gradientId: 'amber-solar',
              iconId: 'zap',
              frameRing: 'aurora',
              customImageUrl: null,
            },
            statusBadge: 'focus',
          },
          resolve
        );
      });

      expect(initRes.ok).toBe(true);
      const incoming = await incomingPromise;
      expect(incoming.fromAvatar?.gradientId).toBe('amber-solar');
      expect(incoming.fromStatusBadge).toBe('focus');

      const acceptedPromise = new Promise<{
        byAvatar?: { gradientId: string };
        byStatusBadge?: string;
      }>((resolve) => {
        caller.socket.once('call:accepted', resolve);
      });

      await new Promise<void>((resolve) => {
        callee.socket.emit(
          'call:accept',
          {
            callId: incoming.callId,
            avatar: {
              style: 'initials',
              gradientId: 'aurora-prism',
              iconId: 'sparkles',
              frameRing: 'prism',
              customImageUrl: null,
            },
            statusBadge: 'listening',
          },
          resolve
        );
      });

      const accepted = await acceptedPromise;
      expect(accepted.byAvatar?.gradientId).toBe('aurora-prism');
      expect(accepted.byStatusBadge).toBe('listening');
    } finally {
      caller.socket.disconnect();
      callee.socket.disconnect();
    }
  });
});
