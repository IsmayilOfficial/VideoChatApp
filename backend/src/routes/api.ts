import { Router } from 'express';
import { requireSessionAuth } from '../middleware/security';
import {
  createRoomSchema,
  createSessionSchema,
  generateMeetingNotesSchema,
  recordingTranscriptEntrySchema,
  roomIdParamSchema,
  translateCaptionSchema,
  uploadRecordingJsonSchema,
  verifyRoomSchema,
} from '../middleware/validation';
import {
  CaptionTranslationError,
  translateCaptionLine,
} from '../services/captionTranslationService';
import { getIceConfiguration } from '../services/iceService';
import { generateMeetingNotes, MeetingNotesError } from '../services/meetingNotesService';
import { recordingStorageService } from '../services/recordingStorageService';
import { roomService } from '../services/roomService';
import { issueSessionToken, verifySessionToken } from '../services/tokenService';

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

  router.post('/ai/translate-caption', requireSessionAuth, async (req, res) => {
    const parsed = translateCaptionSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message || 'Invalid caption translation payload.',
      });
      return;
    }

    try {
      const result = await translateCaptionLine(parsed.data);
      res.json(result);
    } catch (err) {
      if (err instanceof CaptionTranslationError) {
        res.status(err.statusCode).json({ error: err.message });
        return;
      }
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Unable to translate caption.',
      });
    }
  });

  // Helper to extract session if present (optional auth)
  const extractOptionalSession = (req: import('express').Request) => {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.slice('Bearer '.length).trim();
      return verifySessionToken(token);
    }
    return null;
  };

  // List all cloud recordings
  router.get('/recordings', (req, res) => {
    const roomId = typeof req.query.roomId === 'string' ? req.query.roomId : undefined;
    const recordings = recordingStorageService.listRecordings({ roomId });
    res.json(recordings);
  });

  // Upload recording via JSON payload (with base64 WebM)
  router.post('/recordings', (req, res) => {
    const session = extractOptionalSession(req);
    const parsed = uploadRecordingJsonSchema.safeParse(req.body ?? {});
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid recording payload.' });
      return;
    }

    try {
      const cleanBase64 = parsed.data.videoBase64.replace(/^data:[^;]+;base64,/, '');
      const buffer = Buffer.from(cleanBase64, 'base64');
      if (buffer.length === 0) {
        res.status(400).json({ error: 'Video stream payload is empty.' });
        return;
      }

      const uploaderUserId = session?.userId || 'NX-USER-AUTO';
      const uploaderName = session?.displayName || 'NEXORA Participant';

      const metadata = recordingStorageService.saveRecording({
        buffer,
        title: parsed.data.title,
        roomId: parsed.data.roomId,
        durationSec: parsed.data.durationSec,
        mimeType: parsed.data.mimeType,
        uploaderUserId,
        uploaderName,
        transcriptEntries: parsed.data.transcriptEntries,
      });

      res.status(201).json(metadata);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to store recording.' });
    }
  });

  // Upload recording via raw binary stream
  router.post('/recordings/raw', (req, res) => {
    const session = extractOptionalSession(req);
    if (!Buffer.isBuffer(req.body) || req.body.length === 0) {
      res.status(400).json({ error: 'Expected binary WebM video payload in body.' });
      return;
    }

    try {
      const rawTitle =
        (req.headers['x-recording-title'] as string) ||
        (req.query.title as string) ||
        'Meeting Recording';
      let title = decodeURIComponent(rawTitle);
      const roomId =
        (req.headers['x-room-id'] as string) ||
        (req.query.roomId as string) ||
        'general';
      const durationSec = parseInt(
        (req.headers['x-duration-sec'] as string) ||
          (req.query.durationSec as string) ||
          '0',
        10
      );

      let transcriptEntries = [];
      const rawTranscript = req.headers['x-transcript'] as string;
      if (rawTranscript) {
        try {
          const parsedTranscript = JSON.parse(decodeURIComponent(rawTranscript));
          if (Array.isArray(parsedTranscript)) {
            transcriptEntries = parsedTranscript;
          }
        } catch {
          // Ignore transcript parse error
        }
      }

      const uploaderUserId = session?.userId || 'NX-USER-AUTO';
      const uploaderName = session?.displayName || 'NEXORA Participant';

      const metadata = recordingStorageService.saveRecording({
        buffer: req.body,
        title,
        roomId,
        durationSec: isNaN(durationSec) ? 0 : durationSec,
        mimeType: 'video/webm',
        uploaderUserId,
        uploaderName,
        transcriptEntries,
      });

      res.status(201).json(metadata);
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Failed to store raw recording.' });
    }
  });

  // Get recording metadata
  router.get('/recordings/:id', (req, res) => {
    const recording = recordingStorageService.getRecording(req.params.id);
    if (!recording) {
      res.status(404).json({ error: 'Cloud recording not found.' });
      return;
    }
    res.json(recording);
  });

  // Stream WebM inline for in-browser playback
  router.get('/recordings/:id/stream', (req, res) => {
    const recording = recordingStorageService.getRecording(req.params.id);
    if (!recording) {
      res.status(404).json({ error: 'Cloud recording not found.' });
      return;
    }

    const filePath = recordingStorageService.getRecordingFilePath(recording.id);
    res.setHeader('Content-Type', recording.mimeType || 'video/webm');
    res.setHeader('Content-Disposition', 'inline');

    if (filePath) {
      res.sendFile(filePath);
      return;
    }

    const buffer = recordingStorageService.getRecordingBuffer(recording.id);
    if (buffer) {
      res.setHeader('Content-Length', buffer.length);
      res.end(buffer);
      return;
    }

    res.status(404).json({ error: 'Video stream data unavailable.' });
  });

  // Download WebM video file
  router.get('/recordings/:id/download', (req, res) => {
    const recording = recordingStorageService.getRecording(req.params.id);
    if (!recording) {
      res.status(404).json({ error: 'Cloud recording not found.' });
      return;
    }

    const filePath = recordingStorageService.getRecordingFilePath(recording.id);
    res.setHeader('Content-Type', recording.mimeType || 'video/webm');
    res.setHeader('Content-Disposition', `attachment; filename="${recording.filename}"`);

    if (filePath) {
      res.download(filePath, recording.filename);
      return;
    }

    const buffer = recordingStorageService.getRecordingBuffer(recording.id);
    if (buffer) {
      res.setHeader('Content-Length', buffer.length);
      res.end(buffer);
      return;
    }

    res.status(404).json({ error: 'Video file data unavailable.' });
  });

  // Download automatic audio transcript attachment
  router.get('/recordings/:id/transcript', (req, res) => {
    const rawFormat = (req.query.format as string) || 'vtt';
    const format = ['vtt', 'srt', 'txt', 'json'].includes(rawFormat)
      ? (rawFormat as 'vtt' | 'srt' | 'txt' | 'json')
      : 'vtt';

    const attachment = recordingStorageService.getTranscriptAttachment(req.params.id, format);
    if (!attachment) {
      res.status(404).json({ error: 'Transcript attachment not found for this recording.' });
      return;
    }

    res.setHeader('Content-Type', attachment.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${attachment.filename}"`);
    res.send(attachment.content);
  });

  // Delete cloud recording
  router.delete('/recordings/:id', (req, res) => {
    const success = recordingStorageService.deleteRecording(req.params.id);
    if (!success) {
      res.status(404).json({ error: 'Cloud recording not found or already deleted.' });
      return;
    }
    res.json({ ok: true, id: req.params.id });
  });

  return router;
}
