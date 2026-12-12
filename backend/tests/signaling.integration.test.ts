import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Backend API & Signaling Integration', () => {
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

  it('serves health and protects /api/ice-config without session token', async () => {
    const health = await request(app).get('/api/health').expect(200);
    expect(health.body.status).toBe('ok');

    await request(app).get('/api/ice-config').expect(401);

    const auth = await request(app)
      .post('/api/auth/session')
      .send({ displayName: 'Alice' })
      .expect(200);

    const ice = await request(app)
      .get('/api/ice-config')
      .set('Authorization', `Bearer ${auth.body.token}`)
      .expect(200);

    expect(Array.isArray(ice.body.iceServers)).toBe(true);
  });

  it('rejects unauthenticated Socket.IO connections', async () => {
    const badSocket = ioClient(baseUrl, {
      transports: ['websocket'],
      forceNew: true,
      reconnection: false,
    });

    const err = await new Promise<Error>((resolve) => {
      badSocket.on('connect_error', (e) => resolve(e));
    });
    expect(err.message).toMatch(/Unauthorized/i);
    badSocket.disconnect();
  });

  it('enforces direct call lifecycle, busy detection, authorized SDP relay, and scoped call end', async () => {
    const alice = await createAuthenticatedClient('Alice');
    const bob = await createAuthenticatedClient('Bob');
    const charlie = await createAuthenticatedClient('Charlie');

    try {
      const incomingPromise = new Promise<{ callId: string; fromUserId: string }>((resolve) => {
        bob.socket.once('call:incoming', resolve);
      });

      const initRes = await new Promise<{ ok: boolean; callId: string }>((resolve) => {
        alice.socket.emit('call:initiate', { targetUserId: bob.userId }, resolve);
      });
      expect(initRes.ok).toBe(true);

      const incoming = await incomingPromise;
      expect(incoming.callId).toBe(initRes.callId);
      expect(incoming.fromUserId).toBe(alice.userId);

      // Charlie tries calling busy Bob -> rejected with callee_busy
      const busyRes = await new Promise<{ ok: boolean; code?: string }>((resolve) => {
        charlie.socket.emit('call:initiate', { targetUserId: bob.userId }, resolve);
      });
      expect(busyRes.ok).toBe(false);
      expect(busyRes.code).toBe('callee_busy');

      // Bob accepts
      const acceptedPromise = new Promise<{ callId: string }>((resolve) => {
        alice.socket.once('call:accepted', resolve);
      });
      const acceptAck = await new Promise<{ ok: boolean }>((resolve) => {
        bob.socket.emit('call:accept', { callId: initRes.callId }, resolve);
      });
      expect(acceptAck.ok).toBe(true);
      await acceptedPromise;

      // Authorized WebRTC offer relay from Alice -> Bob
      const offerPromise = new Promise<{ fromUserId: string; sdp: { type: string } }>((resolve) => {
        bob.socket.once('webrtc:offer', resolve);
      });
      alice.socket.emit('webrtc:offer', {
        targetUserId: bob.userId,
        callId: initRes.callId,
        sdp: { type: 'offer', sdp: 'v=0\r\n' },
      });
      const offer = await offerPromise;
      expect(offer.fromUserId).toBe(alice.userId);

      // Unauthorized spoof attempt from Charlie -> Bob must NOT be delivered
      let spoofDelivered = false;
      bob.socket.once('webrtc:offer', () => {
        spoofDelivered = true;
      });
      charlie.socket.emit('webrtc:offer', {
        targetUserId: bob.userId,
        callId: initRes.callId,
        sdp: { type: 'offer', sdp: 'v=0\r\n' },
      });
      await new Promise((r) => setTimeout(r, 80));
      expect(spoofDelivered).toBe(false);

      // Scoped call:end notifies Bob ONLY, not Charlie
      let charlieNotified = false;
      charlie.socket.once('call:ended', () => {
        charlieNotified = true;
      });
      const bobEnded = new Promise<{ callId: string }>((resolve) => {
        bob.socket.once('call:ended', resolve);
      });
      alice.socket.emit('call:end', { callId: initRes.callId });
      const endedPayload = await bobEnded;
      expect(endedPayload.callId).toBe(initRes.callId);
      await new Promise((r) => setTimeout(r, 50));
      expect(charlieNotified).toBe(false);
    } finally {
      alice.socket.disconnect();
      bob.socket.disconnect();
      charlie.socket.disconnect();
    }
  });

  it('enforces room passcode verification, waiting room admission, and session chat membership', async () => {
    const host = await createAuthenticatedClient('Host User');
    const guest = await createAuthenticatedClient('Guest User');
    const outsider = await createAuthenticatedClient('Outsider');

    try {
      const created = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({
          title: 'Security Sync',
          waitingRoomEnabled: true,
          passcode: 'secret123',
        })
        .expect(201);

      const roomId = created.body.id as string;
      expect(created.body.requiresPasscode).toBe(true);
      expect(created.body.waitingRoomEnabled).toBe(true);

      // Wrong passcode blocked
      await request(app)
        .post(`/api/rooms/${roomId}/verify`)
        .send({ passcode: 'wrong' })
        .expect(403);

      await request(app)
        .post(`/api/rooms/${roomId}/verify`)
        .send({ passcode: 'secret123' })
        .expect(200);

      // Host joins room directly
      const hostJoin = await new Promise<{ ok: boolean; status: string }>((resolve) => {
        host.socket.emit('room:join', { roomId }, resolve);
      });
      expect(hostJoin.ok).toBe(true);
      expect(hostJoin.status).toBe('joined');

      // Guest enters waiting room
      const waitingPromise = new Promise<{ waiting: Array<{ userId: string }> }>((resolve) => {
        host.socket.once('room:waiting-updated', resolve);
      });
      const guestJoin = await new Promise<{ ok: boolean; status: string }>((resolve) => {
        guest.socket.emit('room:join', { roomId, passcode: 'secret123' }, resolve);
      });
      expect(guestJoin.ok).toBe(true);
      expect(guestJoin.status).toBe('waiting');
      const waitingEvent = await waitingPromise;
      expect(waitingEvent.waiting[0].userId).toBe(guest.userId);

      // Host admits guest
      const admittedPromise = new Promise<{ roomId: string }>((resolve) => {
        guest.socket.once('room:admitted', resolve);
      });
      host.socket.emit('room:admit', { roomId, targetUserId: guest.userId });
      await admittedPromise;

      // Outsider cannot send chat to room
      const outsiderChat = await new Promise<{ ok: boolean }>((resolve) => {
        outsider.socket.emit('chat:send', { roomId, text: 'Intruder message' }, resolve);
      });
      expect(outsiderChat.ok).toBe(false);

      // Guest sends valid chat message
      const chatPromise = new Promise<{ senderId: string; text: string }>((resolve) => {
        host.socket.once('chat:message', resolve);
      });
      const guestChat = await new Promise<{ ok: boolean }>((resolve) => {
        guest.socket.emit('chat:send', { roomId, text: 'Hello from guest' }, resolve);
      });
      expect(guestChat.ok).toBe(true);
      const msg = await chatPromise;
      expect(msg.senderId).toBe(guest.userId);
      expect(msg.text).toBe('Hello from guest');

      // Host ends meeting for all
      const endedPromise = new Promise<{ roomId: string }>((resolve) => {
        guest.socket.once('room:ended', resolve);
      });
      host.socket.emit('room:end-all', { roomId });
      await endedPromise;
    } finally {
      host.socket.disconnect();
      guest.socket.disconnect();
      outsider.socket.disconnect();
    }
  });
});
