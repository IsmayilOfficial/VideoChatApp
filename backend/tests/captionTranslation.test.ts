import { afterEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createApp } from '../src/app';

describe('Live Caption Translation API', () => {
  const originalKey = process.env.GEMINI_API_KEY;

  afterEach(() => {
    if (originalKey === undefined) {
      delete process.env.GEMINI_API_KEY;
    } else {
      process.env.GEMINI_API_KEY = originalKey;
    }
  });

  it('rejects unauthenticated requests to /api/ai/translate-caption', async () => {
    const { app, server } = createApp();
    try {
      const res = await request(app).post('/api/ai/translate-caption').send({
        text: 'Hello team',
        targetLanguage: 'es',
      });
      expect(res.status).toBe(401);
    } finally {
      server.close();
    }
  });

  it('validates translation payload fields', async () => {
    const { app, server } = createApp();
    try {
      const sessionRes = await request(app)
        .post('/api/auth/session')
        .send({ displayName: 'Jordan' });
      expect(sessionRes.status).toBe(200);

      const res = await request(app)
        .post('/api/ai/translate-caption')
        .set('Authorization', `Bearer ${sessionRes.body.token}`)
        .send({
          text: '   ',
          targetLanguage: 'es',
        });

      expect(res.status).toBe(400);
    } finally {
      server.close();
    }
  });

  it('returns 503 when GEMINI_API_KEY is missing', async () => {
    delete process.env.GEMINI_API_KEY;
    const { app, server } = createApp();
    try {
      const sessionRes = await request(app)
        .post('/api/auth/session')
        .send({ displayName: 'Jordan' });
      expect(sessionRes.status).toBe(200);

      const res = await request(app)
        .post('/api/ai/translate-caption')
        .set('Authorization', `Bearer ${sessionRes.body.token}`)
        .send({
          text: 'Let us deploy the update after lunch.',
          targetLanguage: 'fr',
          sourceLanguage: 'en-US',
        });

      expect(res.status).toBe(503);
      expect(res.body.error).toMatch(/GEMINI_API_KEY/i);
    } finally {
      server.close();
    }
  });
});
