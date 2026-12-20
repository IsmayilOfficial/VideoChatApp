import { Router } from 'express';
import { requireSessionAuth } from '../middleware/security';
import {
  createRoomSchema,
  createSessionSchema,
  generateMeetingNotesSchema,
  roomIdParamSchema,
  verifyRoomSchema,
} from '../middleware/validation';
import { getIceConfiguration } from '../services/iceService';
import { generateMeetingNotes, MeetingNotesError } from '../services/meetingNotesService';
import { roomService } from '../services/roomService';
import { issueSessionToken } from '../services/tokenService';

export function createApiRouter(): Router {
  const router = Router();

  router.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'nexora-signaling',
      timestamp: Date.now(),
    });
  });

  router.post('/auth/session', (req, res) => {
    const parsed = createSessionSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid session payload.' });
      return;
    }

    const session = issueSessionToken(parsed.data.displayName, parsed.data.userId);
    res.json(session);
  });

  router.get('/ice-config', requireSessionAuth, (_req, res) => {
    res.json(getIceConfiguration());
  });

  router.post('/rooms', requireSessionAuth, (req, res) => {
    const parsed = createRoomSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid room settings.' });
      return;
    }

    const room = roomService.createRoom({
      hostId: req.userSession!.userId,
      title: parsed.data.title,
      waitingRoomEnabled: parsed.data.waitingRoomEnabled,
      passcode: parsed.data.passcode || undefined,
      customRoomId: parsed.data.customRoomId,
    });

    res.status(201).json(roomService.getPublicSummary(room.id));
  });

  router.get('/rooms/:roomId', (req, res) => {
    const parsedId = roomIdParamSchema.safeParse(req.params.roomId);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid room code format.' });
      return;
    }

    const summary = roomService.getPublicSummary(parsedId.data);
    if (!summary) {
      res.status(404).json({ error: 'Meeting room not found or has ended.' });
      return;
    }

    res.json(summary);
  });

  router.post('/rooms/:roomId/verify', (req, res) => {
    const parsedId = roomIdParamSchema.safeParse(req.params.roomId);
    if (!parsedId.success) {
      res.status(400).json({ error: 'Invalid room code format.' });
      return;
    }

    const parsedBody = verifyRoomSchema.safeParse(req.body ?? {});
    if (!parsedBody.success) {
      res.status(400).json({ error: 'Invalid verification payload.' });
      return;
    }

    const result = roomService.verifyAccess(parsedId.data, parsedBody.data.passcode);
    if (!result.ok) {
      res.status(403).json({ ok: false, error: result.reason });
      return;
    }

    res.json({ ok: true });
  });

  router.post('/ai/meeting-notes', requireSessionAuth, async (req, res) => {
    const parsed = generateMeetingNotesSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid meeting notes payload.',
      });
      return;
    }

    try {
      const notes = await generateMeetingNotes(parsed.data);
      res.json(notes);
    } catch (err) {
      if (err instanceof MeetingNotesError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to generate meeting notes.',
      });
    }
  });

  return router;
}
