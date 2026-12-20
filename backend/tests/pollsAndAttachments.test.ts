import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Room Polls & Chat File Attachments', () => {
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

  it('supports safe chat attachments and rejects disallowed MIME types or oversized files', async () => {
    const host = await createAuthenticatedClient('Host Sender');
    const guest = await createAuthenticatedClient('Guest Receiver');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Attachment Room' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await new Promise((r) => host.socket.emit('room:join', { roomId }, r));
      await new Promise((r) => guest.socket.emit('room:join', { roomId }, r));

      const sampleBase64 = Buffer.from('Meeting agenda notes\n- Launch prep').toString('base64');

      const incomingPromise = new Promise<{
        id: string;
        text: string;
        attachment?: { name: string; mimeType: string; size: number; dataBase64: string };
      }>((resolve) => {
        guest.socket.once('chat:message', resolve);
      });

      host.socket.emit('chat:send', {
        roomId,
        text: '',
        attachment: {
          name: 'agenda<>.txt',
          mimeType: 'text/plain',
          size: Buffer.from('Meeting agenda notes\n- Launch prep').length,
          dataBase64: sampleBase64,
        },
      });

      const delivered = await incomingPromise;
      expect(delivered.attachment?.mimeType).toBe('text/plain');
      expect(delivered.attachment?.name).toBe('agenda__.txt');
      expect(delivered.attachment?.dataBase64).toBe(sampleBase64);

      // Disallowed MIME (image/svg+xml) should not broadcast
      let receivedDisallowed = false;
      guest.socket.once('chat:message', () => {
        receivedDisallowed = true;
      });
      host.socket.emit('chat:send', {
        roomId,
        text: 'bad svg',
        attachment: {
          name: 'payload.svg',
          mimeType: 'image/svg+xml',
          size: 32,
          dataBase64: Buffer.from('<svg></svg>').toString('base64'),
        },
      });

      // Oversized payload (> 512 KB) should also be rejected
      const oversizedBase64 = Buffer.alloc(520 * 1024, 65).toString('base64');
      host.socket.emit('chat:send', {
        roomId,
        text: '',
        attachment: {
          name: 'large.txt',
          mimeType: 'text/plain',
          size: 520 * 1024,
          dataBase64: oversizedBase64,
        },
      });

      await new Promise((r) => setTimeout(r, 90));
      expect(receivedDisallowed).toBe(false);
    } finally {
      host.socket.disconnect();
      guest.socket.disconnect();
    }
  });

  it('creates, votes on, enforces permissions, and closes live room polls', async () => {
    const host = await createAuthenticatedClient('Poll Host');
    const creator = await createAuthenticatedClient('Poll Creator');
    const voter = await createAuthenticatedClient('Poll Voter');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Polls Room' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await new Promise((r) => host.socket.emit('room:join', { roomId }, r));
      await new Promise((r) => creator.socket.emit('room:join', { roomId }, r));
      await new Promise((r) => voter.socket.emit('room:join', { roomId }, r));

      const createdBroadcast = new Promise<{
        id: string;
        roomId: string;
        question: string;
        closed: boolean;
        options: Array<{ id: string; text: string; voterIds: string[] }>;
      }>((resolve) => {
        voter.socket.once('room:poll-created', resolve);
      });

      const createAck = await new Promise<{ ok: boolean; poll?: { id: string } }>((resolve) => {
        creator.socket.emit(
          'room:poll-create',
          {
            roomId,
            question: 'Ship on Thursday?',
            options: ['Yes, ship it', 'Wait until Monday'],
            allowMultiple: false,
          },
          resolve
        );
      });

      expect(createAck.ok).toBe(true);
      const poll = await createdBroadcast;
      expect(poll.question).toBe('Ship on Thursday?');
      expect(poll.options).toHaveLength(2);
      const [optA, optB] = poll.options;

      // Voter votes for optA
      const voteAck1 = await new Promise<{
        ok: boolean;
        poll?: { options: Array<{ id: string; voterIds: string[] }> };
      }>((resolve) => {
        voter.socket.emit(
          'room:poll-vote',
          { roomId, pollId: poll.id, optionId: optA.id },
          resolve
        );
      });
      expect(voteAck1.ok).toBe(true);
      expect(voteAck1.poll?.options.find((o) => o.id === optA.id)?.voterIds).toContain(voter.userId);

      // Single-choice vote switches from optA to optB
      const voteAck2 = await new Promise<{
        ok: boolean;
        poll?: { options: Array<{ id: string; voterIds: string[] }> };
      }>((resolve) => {
        voter.socket.emit(
          'room:poll-vote',
          { roomId, pollId: poll.id, optionId: optB.id },
          resolve
        );
      });
      expect(voteAck2.ok).toBe(true);
      expect(voteAck2.poll?.options.find((o) => o.id === optA.id)?.voterIds).not.toContain(
        voter.userId
      );
      expect(voteAck2.poll?.options.find((o) => o.id === optB.id)?.voterIds).toContain(voter.userId);

      // Unrelated third party cannot close creator's poll
      const deniedClose = await new Promise<{ ok: boolean }>((resolve) => {
        voter.socket.emit(
          'room:poll-close',
          { roomId, pollId: poll.id },
          resolve
        );
      });
      expect(deniedClose.ok).toBe(false);

      // Host can close creator's poll
      const closedBroadcast = new Promise<{
        id: string;
        closed: boolean;
      }>((resolve) => {
        creator.socket.once('room:poll-closed', resolve);
      });
      const hostClose = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit(
          'room:poll-close',
          { roomId, pollId: poll.id },
          resolve
        );
      });
      expect(hostClose.ok).toBe(true);
      const closedPoll = await closedBroadcast;
      expect(closedPoll.closed).toBe(true);

      // Voting after poll closes is rejected
      const closedVote = await new Promise<{ ok: boolean }>((resolve) => {
        creator.socket.emit(
          'room:poll-vote',
          { roomId, pollId: poll.id, optionId: optA.id },
          resolve
        );
      });
      expect(closedVote.ok).toBe(false);
    } finally {
      host.socket.disconnect();
      creator.socket.disconnect();
      voter.socket.disconnect();
    }
  });
});
