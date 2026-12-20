import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Breakout Rooms', () => {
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

  async function createClient(name: string): Promise<{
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

  it('configures, opens, isolates WebRTC & chat per group, allows live moves, broadcasts, and recalls everyone', async () => {
    const host = await createClient('Host Alex');
    const guestA = await createClient('Guest Alice');
    const guestB = await createClient('Guest Bob');
    const guestC = await createClient('Guest Cara');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Workshop Room' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await Promise.all([
        new Promise((r) => host.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => guestA.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => guestB.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => guestC.socket.emit('room:join', { roomId }, r)),
      ]);

      // Non-host cannot configure breakout rooms
      const deniedConfigure = await new Promise<{ ok: boolean }>((resolve) => {
        guestA.socket.emit(
          'room:breakout-configure',
          {
            roomId,
            rooms: [{ id: 'br-1', name: 'Alpha' }, { id: 'br-2', name: 'Beta' }],
            autoAssign: true,
          },
          resolve
        );
      });
      expect(deniedConfigure.ok).toBe(false);

      // Host configures 2 rooms with explicit assignment: Alice & Cara in Alpha, Bob in Beta
      const configAck = await new Promise<{
        ok: boolean;
        rooms: Array<{ id: string; name: string; assignedUserIds: string[] }>;
      }>((resolve) => {
        host.socket.emit(
          'room:breakout-configure',
          {
            roomId,
            rooms: [
              { id: 'br-alpha', name: 'Design Pod', assignedUserIds: [guestA.userId, guestC.userId] },
              { id: 'br-beta', name: 'Eng Pod', assignedUserIds: [guestB.userId] },
            ],
            autoAssign: false,
          },
          resolve
        );
      });
      expect(configAck.ok).toBe(true);
      expect(configAck.rooms).toHaveLength(2);

      // Host opens breakouts -> verify participants receive open state
      const stateOnGuestA = new Promise<{
        open: boolean;
        participants: Array<{ userId: string; breakoutRoomId?: string | null }>;
      }>((resolve) => {
        const onState = (payload: {
          open: boolean;
          participants: Array<{ userId: string; breakoutRoomId?: string | null }>;
        }) => {
          if (!payload.open) return;
          guestA.socket.off('room:breakout-state', onState);
          resolve(payload);
        };
        guestA.socket.on('room:breakout-state', onState);
      });
      const openAck = await new Promise<{ ok: boolean; open: boolean }>((resolve) => {
        host.socket.emit('room:breakout-toggle', { roomId, open: true }, resolve);
      });
      expect(openAck.ok).toBe(true);
      expect(openAck.open).toBe(true);

      const openedState = await stateOnGuestA;
      expect(openedState.open).toBe(true);
      expect(openedState.participants.find((p) => p.userId === guestA.userId)?.breakoutRoomId).toBe('br-alpha');
      expect(openedState.participants.find((p) => p.userId === guestB.userId)?.breakoutRoomId).toBe('br-beta');
      expect(openedState.participants.find((p) => p.userId === host.userId)?.breakoutRoomId).toBeNull();

      // WebRTC offer from Alice -> Cara (same breakout room) succeeds; Alice -> Bob (different room) is blocked
      const offerToCara = new Promise<{ fromUserId: string }>((resolve) => {
        guestC.socket.once('webrtc:offer', resolve);
      });
      let bobReceivedCrossRoomOffer = false;
      const crossOfferListener = () => {
        bobReceivedCrossRoomOffer = true;
      };
      guestB.socket.on('webrtc:offer', crossOfferListener);

      guestA.socket.emit('webrtc:offer', {
        targetUserId: guestB.userId,
        roomId,
        sdp: { type: 'offer', sdp: 'v=0 cross-room' },
      });
      guestA.socket.emit('webrtc:offer', {
        targetUserId: guestC.userId,
        roomId,
        sdp: { type: 'offer', sdp: 'v=0 same-room' },
      });

      const relayedOffer = await offerToCara;
      expect(relayedOffer.fromUserId).toBe(guestA.userId);
      await new Promise((r) => setTimeout(r, 60));
      expect(bobReceivedCrossRoomOffer).toBe(false);
      guestB.socket.off('webrtc:offer', crossOfferListener);

      // Chat message from Alice is delivered to Cara (same breakout), NOT to Bob or Host
      const chatToCara = new Promise<{ text: string }>((resolve) => {
        guestC.socket.once('chat:message', resolve);
      });
      let bobGotAliceChat = false;
      const bobChatListener = () => {
        bobGotAliceChat = true;
      };
      guestB.socket.on('chat:message', bobChatListener);

      await new Promise((r) =>
        guestA.socket.emit('chat:send', { roomId, text: 'Alpha pod update' }, r)
      );
      expect((await chatToCara).text).toBe('Alpha pod update');
      await new Promise((r) => setTimeout(r, 60));
      expect(bobGotAliceChat).toBe(false);
      guestB.socket.off('chat:message', bobChatListener);

      // Host broadcasts announcement across all breakout rooms
      const broadcastOnBob = new Promise<{ senderName: string; message: string }>((resolve) => {
        guestB.socket.once('room:breakout-broadcast', resolve);
      });
      const broadcastAck = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit(
          'room:breakout-broadcast',
          { roomId, message: 'Wrapping up in 2 minutes!' },
          resolve
        );
      });
      expect(broadcastAck.ok).toBe(true);
      expect((await broadcastOnBob).message).toBe('Wrapping up in 2 minutes!');

      // Host manually moves Bob into Alpha pod live
      const moveAck = await new Promise<{
        ok: boolean;
        participants: Array<{ userId: string; breakoutRoomId?: string | null }>;
      }>((resolve) => {
        host.socket.emit(
          'room:breakout-move',
          { roomId, targetUserId: guestB.userId, breakoutRoomId: 'br-alpha' },
          resolve
        );
      });
      expect(moveAck.ok).toBe(true);
      expect(moveAck.participants.find((p) => p.userId === guestB.userId)?.breakoutRoomId).toBe('br-alpha');

      // Participant Alice can return herself to Main Stage (null) but cannot move someone else
      const deniedMove = await new Promise<{ ok: boolean }>((resolve) => {
        guestA.socket.emit(
          'room:breakout-move',
          { roomId, targetUserId: guestB.userId, breakoutRoomId: null },
          resolve
        );
      });
      expect(deniedMove.ok).toBe(false);

      const selfReturnAck = await new Promise<{
        ok: boolean;
        participants: Array<{ userId: string; breakoutRoomId?: string | null }>;
      }>((resolve) => {
        guestA.socket.emit(
          'room:breakout-move',
          { roomId, targetUserId: guestA.userId, breakoutRoomId: null },
          resolve
        );
      });
      expect(selfReturnAck.ok).toBe(true);
      expect(selfReturnAck.participants.find((p) => p.userId === guestA.userId)?.breakoutRoomId).toBeNull();

      // Host recalls everyone back to Main Stage
      const closeAck = await new Promise<{
        ok: boolean;
        open: boolean;
        participants: Array<{ userId: string; breakoutRoomId?: string | null }>;
      }>((resolve) => {
        host.socket.emit('room:breakout-toggle', { roomId, open: false }, resolve);
      });
      expect(closeAck.ok).toBe(true);
      expect(closeAck.open).toBe(false);
      expect(closeAck.participants.every((p) => p.breakoutRoomId === null)).toBe(true);
    } finally {
      host.socket.disconnect();
      guestA.socket.disconnect();
      guestB.socket.disconnect();
      guestC.socket.disconnect();
    }
  });

  it('auto-assigns non-host participants round-robin across rooms', async () => {
    const host = await createClient('Auto Host');
    const p1 = await createClient('User One');
    const p2 = await createClient('User Two');
    const p3 = await createClient('User Three');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Auto Assign Room' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await Promise.all([
        new Promise((r) => host.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => p1.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => p2.socket.emit('room:join', { roomId }, r)),
        new Promise((r) => p3.socket.emit('room:join', { roomId }, r)),
      ]);

      const ack = await new Promise<{
        ok: boolean;
        rooms: Array<{ id: string; assignedUserIds: string[] }>;
      }>((resolve) => {
        host.socket.emit(
          'room:breakout-configure',
          {
            roomId,
            rooms: [{ name: 'Room A' }, { name: 'Room B' }],
            autoAssign: true,
          },
          resolve
        );
      });

      expect(ack.ok).toBe(true);
      const allAssigned = ack.rooms.flatMap((r) => r.assignedUserIds);
      expect(allAssigned).not.toContain(host.userId);
      expect(new Set(allAssigned)).toEqual(new Set([p1.userId, p2.userId, p3.userId]));
      expect(ack.rooms[0].assignedUserIds.length).toBe(2);
      expect(ack.rooms[1].assignedUserIds.length).toBe(1);
    } finally {
      host.socket.disconnect();
      p1.socket.disconnect();
      p2.socket.disconnect();
      p3.socket.disconnect();
    }
  });
});
