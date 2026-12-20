import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Presence, Custom Room Codes & Host Moderation', () => {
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

  it('tracks real-time presence transitions across online, in_call, and offline', async () => {
    const watcher = await createAuthenticatedClient('Watcher');
    const peer = await createAuthenticatedClient('Peer');
    const offlineId = 'NX-OFFL-0001';

    try {
      const subRes = await new Promise<{
        ok: boolean;
        statuses: Record<string, { status: string; displayName?: string }>;
      }>((resolve) => {
        watcher.socket.emit(
          'presence:subscribe',
          { userIds: [peer.userId, offlineId] },
          resolve
        );
      });

      expect(subRes.ok).toBe(true);
      expect(subRes.statuses[peer.userId]?.status).toBe('online');
      expect(subRes.statuses[offlineId]?.status).toBe('offline');

      // Peer creates and joins a room -> watcher receives in_call update
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${peer.token}`)
        .send({ title: 'Presence Test Room' })
        .expect(201);

      const inCallUpdate = new Promise<{ userId: string; status: string }>((resolve) => {
        watcher.socket.once('presence:update', resolve);
      });

      await new Promise((resolve) => {
        peer.socket.emit('room:join', { roomId: roomRes.body.id }, resolve);
      });

      const busyPayload = await inCallUpdate;
      expect(busyPayload.userId).toBe(peer.userId);
      expect(busyPayload.status).toBe('in_call');

      // Peer leaves room -> watcher receives online update
      const backOnlineUpdate = new Promise<{ userId: string; status: string }>((resolve) => {
        watcher.socket.once('presence:update', resolve);
      });
      peer.socket.emit('room:leave', { roomId: roomRes.body.id });
      const onlinePayload = await backOnlineUpdate;
      expect(onlinePayload.userId).toBe(peer.userId);
      expect(onlinePayload.status).toBe('online');

      // Peer disconnects -> watcher receives offline update
      const offlineUpdate = new Promise<{ userId: string; status: string }>((resolve) => {
        watcher.socket.once('presence:update', resolve);
      });
      peer.socket.disconnect();
      const offlinePayload = await offlineUpdate;
      expect(offlinePayload.userId).toBe(peer.userId);
      expect(offlinePayload.status).toBe('offline');
    } finally {
      watcher.socket.disconnect();
      peer.socket.disconnect();
    }
  });

  it('supports customRoomId launch and host-only mute-all / lower-all-hands controls', async () => {
    const host = await createAuthenticatedClient('Host Leader');
    const guest = await createAuthenticatedClient('Guest Member');

    try {
      const customCode = 'team-sync-2026';
      const created = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({
          title: 'Scheduled Team Sync',
          customRoomId: customCode,
        })
        .expect(201);

      expect(created.body.id).toBe(customCode);

      await new Promise((resolve) => {
        host.socket.emit(
          'room:join',
          {
            roomId: customCode,
            mediaState: { audioEnabled: true, videoEnabled: true, screenSharing: false },
          },
          resolve
        );
      });

      await new Promise((resolve) => {
        guest.socket.emit(
          'room:join',
          {
            roomId: customCode,
            mediaState: { audioEnabled: true, videoEnabled: true, screenSharing: false },
          },
          resolve
        );
      });

      // Guest raises hand
      const handPromise = new Promise<{ userId: string; raised: boolean }>((resolve) => {
        host.socket.once('room:hand-updated', resolve);
      });
      guest.socket.emit('room:hand', { roomId: customCode, raised: true });
      const handEvent = await handPromise;
      expect(handEvent.userId).toBe(guest.userId);
      expect(handEvent.raised).toBe(true);

      // Guest cannot trigger mute-all
      let unauthorizedMute = false;
      host.socket.once('room:muted-all', () => {
        unauthorizedMute = true;
      });
      guest.socket.emit('room:mute-all', { roomId: customCode });
      await new Promise((r) => setTimeout(r, 80));
      expect(unauthorizedMute).toBe(false);

      // Host mutes all -> guest receives muted-all event with guest userId
      const mutedAllPromise = new Promise<{
        roomId: string;
        byHostId: string;
        mutedUserIds: string[];
      }>((resolve) => {
        guest.socket.once('room:muted-all', resolve);
      });
      host.socket.emit('room:mute-all', { roomId: customCode });
      const mutedAll = await mutedAllPromise;
      expect(mutedAll.roomId).toBe(customCode);
      expect(mutedAll.byHostId).toBe(host.userId);
      expect(mutedAll.mutedUserIds).toContain(guest.userId);
      expect(mutedAll.mutedUserIds).not.toContain(host.userId);

      // Host lowers all hands -> guest receives all-hands-lowered
      const loweredPromise = new Promise<{
        roomId: string;
        byHostId: string;
        loweredUserIds: string[];
      }>((resolve) => {
        guest.socket.once('room:all-hands-lowered', resolve);
      });
      host.socket.emit('room:lower-all-hands', { roomId: customCode });
      const lowered = await loweredPromise;
      expect(lowered.roomId).toBe(customCode);
      expect(lowered.loweredUserIds).toContain(guest.userId);
    } finally {
      host.socket.disconnect();
      guest.socket.disconnect();
    }
  });
});
