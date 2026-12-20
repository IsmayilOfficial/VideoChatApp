import { AddressInfo } from 'net';
import request from 'supertest';
import { io as ioClient, Socket } from 'socket.io-client';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';

describe('NEXORA Collaborative Room Whiteboard', () => {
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

  it('syncs pen, shape, and sticky elements across participants and hydrates late joiners', async () => {
    const host = await createClient('Board Host');
    const guest = await createClient('Board Guest');
    const lateJoiner = await createClient('Late Joiner');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Design Jam' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await new Promise((r) => host.socket.emit('room:join', { roomId }, r));
      await new Promise((r) => guest.socket.emit('room:join', { roomId }, r));

      // Host draws a rectangle
      const addedOnGuest = new Promise<{ id: string; kind: string; authorId: string }>((resolve) => {
        guest.socket.once('room:whiteboard-added', resolve);
      });
      const addAck = await new Promise<{ ok: boolean; element?: { id: string } }>((resolve) => {
        host.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'rect_1',
              kind: 'rect',
              x: 100,
              y: 120,
              width: 240,
              height: 140,
              color: '#38BDF8',
              strokeWidth: 4,
            },
          },
          resolve
        );
      });
      expect(addAck.ok).toBe(true);
      const broadcastRect = await addedOnGuest;
      expect(broadcastRect.id).toBe('rect_1');
      expect(broadcastRect.authorId).toBe(host.userId);

      // Idempotent retry should return existing element without duplicating
      await new Promise((r) =>
        host.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'rect_1',
              kind: 'rect',
              x: 100,
              y: 120,
              width: 240,
              height: 140,
              color: '#38BDF8',
              strokeWidth: 4,
            },
          },
          r
        )
      );

      // Guest adds and edits a sticky note
      await new Promise((r) =>
        guest.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'sticky_1',
              kind: 'sticky',
              x: 420,
              y: 200,
              width: 220,
              height: 160,
              text: 'Initial idea',
              color: '#FEF08A',
            },
          },
          r
        )
      );

      const updatedOnHost = new Promise<{ id: string; text?: string; x?: number }>((resolve) => {
        host.socket.once('room:whiteboard-updated', resolve);
      });
      const updateAck = await new Promise<{ ok: boolean }>((resolve) => {
        guest.socket.emit(
          'room:whiteboard-update',
          {
            roomId,
            elementId: 'sticky_1',
            patch: { x: 480, text: 'Ship collaborative board\u0007' },
          },
          resolve
        );
      });
      expect(updateAck.ok).toBe(true);
      const updatedSticky = await updatedOnHost;
      expect(updatedSticky.x).toBe(480);
      expect(updatedSticky.text).toBe('Ship collaborative board');

      // Late joiner receives full whiteboard state on room:join
      const lateAck = await new Promise<{
        ok: boolean;
        whiteboard?: Array<{ id: string }>;
      }>((resolve) => {
        lateJoiner.socket.emit('room:join', { roomId }, resolve);
      });
      expect(lateAck.ok).toBe(true);
      expect(lateAck.whiteboard?.map((e) => e.id)).toEqual(['rect_1', 'sticky_1']);

      // Delete single element
      const deletedOnLate = new Promise<{ elementId: string }>((resolve) => {
        lateJoiner.socket.once('room:whiteboard-deleted', resolve);
      });
      const deleteAck = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit('room:whiteboard-delete', { roomId, elementId: 'rect_1' }, resolve);
      });
      expect(deleteAck.ok).toBe(true);
      expect((await deletedOnLate).elementId).toBe('rect_1');

      // Clear board
      const clearedOnGuest = new Promise<{ clearedBy: string }>((resolve) => {
        guest.socket.once('room:whiteboard-cleared', resolve);
      });
      const clearAck = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit('room:whiteboard-clear', { roomId }, resolve);
      });
      expect(clearAck.ok).toBe(true);
      expect((await clearedOnGuest).clearedBy).toBe(host.userId);
    } finally {
      host.socket.disconnect();
      guest.socket.disconnect();
      lateJoiner.socket.disconnect();
    }
  });

  it('rejects malformed coordinates, invalid hex colors, and non-participant writes', async () => {
    const host = await createClient('Strict Host');
    const outsider = await createClient('Outsider');

    try {
      const roomRes = await request(app)
        .post('/api/rooms')
        .set('Authorization', `Bearer ${host.token}`)
        .send({ title: 'Guarded Board' })
        .expect(201);
      const roomId = roomRes.body.id as string;

      await new Promise((r) => host.socket.emit('room:join', { roomId }, r));

      const badColorAck = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'pen_bad_color',
              kind: 'pen',
              points: [{ x: 10, y: 20 }],
              color: 'javascript:alert(1)',
              strokeWidth: 4,
            },
          },
          resolve
        );
      });
      expect(badColorAck.ok).toBe(false);

      const badBoundsAck = await new Promise<{ ok: boolean }>((resolve) => {
        host.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'rect_oob',
              kind: 'rect',
              x: 99999,
              y: 10,
              width: 100,
              height: 100,
              color: '#38BDF8',
              strokeWidth: 3,
            },
          },
          resolve
        );
      });
      expect(badBoundsAck.ok).toBe(false);

      const outsiderAck = await new Promise<{ ok: boolean }>((resolve) => {
        outsider.socket.emit(
          'room:whiteboard-add',
          {
            roomId,
            element: {
              id: 'pen_outsider',
              kind: 'pen',
              points: [{ x: 20, y: 30 }],
              color: '#38BDF8',
              strokeWidth: 3,
            },
          },
          resolve
        );
      });
      expect(outsiderAck.ok).toBe(false);
    } finally {
      host.socket.disconnect();
      outsider.socket.disconnect();
    }
  });
});
