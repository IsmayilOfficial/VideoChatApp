import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('AI Meeting Notes API', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('rejects unauthenticated requests to /api/ai/meeting-notes', async () => {
    const { app, server } = createApp();
    try {
      const res = await request(app)
        .post('/api/ai/meeting-notes')
        .send({
          sessionTitle: 'Team Sync',
          sessionType: 'room',
          transcriptEntries: [
            { senderName: 'Alex', text: 'Let us ship on Friday.', timestamp: Date.now() },
          ],
        });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('validates that at least one transcript or chat entry is provided', async () => {
    const { app, server } = createApp();
    try {
      const sessionRes = await request(app)
        .post('/api/auth/session')
        .send({ displayName: 'Alex Rivera' });
      expect(sessionRes.status).toBe(200);

      const res = await request(app)
        .post('/api/ai/meeting-notes')
        .set('Authorization', `Bearer ${sessionRes.body.token}`)
        .send({
          sessionTitle: 'Empty Sync',
          sessionType: 'room',
          transcriptEntries: [],
          chatMessages: [],
        });

      expect(res.status).toBe(400);
      expect(res.body.error).toMatch(/Provide at least one/i);
    } finally {
      server.close();
    }
  });

  it('returns 503 with clear error when GEMINI_API_KEY is not configured', async () => {
    delete process.env.GEMINI_API_KEY;
    const { app, server } = createApp();
    try {
      const sessionRes = await request(app)
        .post('/api/auth/session')
        .send({ displayName: 'Alex Rivera' });
      expect(sessionRes.status).toBe(200);

      const res = await request(app)
        .post('/api/ai/meeting-notes')
        .set('Authorization', `Bearer ${sessionRes.body.token}`)
        .send({
          sessionTitle: 'Architecture Review',
          sessionType: 'room',
          participants: ['Alex Rivera', 'Maya'],
          transcriptEntries: [
            { senderName: 'Alex Rivera', text: 'We decided to keep local storage.', timestamp: 1_700_000_000_000 },
          ],
        });

      expect(res.status).toBe(503);
      expect(res.body.error).toMatch(/GEMINI_API_KEY/i);
    } finally {
      server.close();
    }
  });
});
