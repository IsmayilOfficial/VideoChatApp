import { z } from 'zod';

export const createSessionSchema = z.object({
  displayName: z.string().trim().min(1, 'Display name is required').max(48),
  userId: z
    .string()
    .regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/)
    .optional(),
});

export const roomIdParamSchema = z
  .string()
  .trim()
  .toLowerCase()
  .regex(/^[a-z0-9-]{4,32}$/, 'Invalid room identifier format');

export const createRoomSchema = z.object({
  title: z.string().trim().max(80).optional(),
  waitingRoomEnabled: z.boolean().optional().default(false),
  passcode: z.string().trim().max(32).optional(),
  customRoomId: roomIdParamSchema.optional(),
});

export const verifyRoomSchema = z.object({
  passcode: z.string().trim().max(32).optional(),
});

export const callInitiateSchema = z.object({
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/, 'Invalid NEXORA ID format'),
});

export const callIdSchema = z.object({
  callId: z.string().uuid('Invalid call ID'),
});

export const mediaStateSchema = z.object({
  audioEnabled: z.boolean(),
  videoEnabled: z.boolean(),
  screenSharing: z.boolean(),
});

export const roomJoinSchema = z.object({
  roomId: roomIdParamSchema,
  passcode: z.string().trim().max(32).optional(),
  mediaState: mediaStateSchema.optional(),
});

export const roomHostActionSchema = z.object({
  roomId: roomIdParamSchema,
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
});

export const roomLockSchema = z.object({
  roomId: roomIdParamSchema,
  locked: z.boolean(),
});

export const roomMediaUpdateSchema = z.object({
  roomId: roomIdParamSchema,
  mediaState: mediaStateSchema,
});

export const chatSendSchema = z.object({
  roomId: roomIdParamSchema,
  text: z.string().trim().min(1).max(1000),
});

export const ALLOWED_REACTION_EMOJIS = ['👍', '👏', '❤️', '😂', '🎉', '🤔'] as const;

export const roomHandSchema = z.object({
  roomId: roomIdParamSchema,
  raised: z.boolean(),
});

export const roomModerationSchema = z.object({
  roomId: roomIdParamSchema,
});

export const presenceSubscribeSchema = z.object({
  userIds: z.array(z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/)).max(100),
});

export const roomReactionSchema = z.object({
  roomId: roomIdParamSchema,
  emoji: z.enum(ALLOWED_REACTION_EMOJIS),
});

export const roomTranscriptSchema = z.object({
  roomId: roomIdParamSchema,
  text: z.string().trim().min(1).max(1000),
  isFinal: z.boolean(),
  language: z.string().trim().max(16).optional(),
});

export const callTranscriptSchema = z.object({
  callId: z.string().uuid('Invalid call ID'),
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  text: z.string().trim().min(1).max(1000),
  isFinal: z.boolean(),
  language: z.string().trim().max(16).optional(),
});

export const webrtcSdpSchema = z.object({
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  callId: z.string().uuid().optional(),
  roomId: roomIdParamSchema.optional(),
  sdp: z.object({
    type: z.enum(['offer', 'answer', 'pranswer', 'rollback']),
    sdp: z.string().max(65536).optional(),
  }),
});

export const webrtcIceSchema = z.object({
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  callId: z.string().uuid().optional(),
  roomId: roomIdParamSchema.optional(),
  candidate: z.object({
    candidate: z.string().max(4096).optional(),
    sdpMid: z.string().max(128).nullable().optional(),
    sdpMLineIndex: z.number().int().min(0).max(64).nullable().optional(),
    usernameFragment: z.string().max(256).nullable().optional(),
  }),
});

export const generateMeetingNotesSchema = z
  .object({
    sessionTitle: z.string().trim().min(1).max(120),
    sessionType: z.enum(['room', 'direct']),
    participants: z.array(z.string().trim().min(1).max(60)).max(50).optional().default([]),
    durationSec: z.number().int().min(0).max(86400).optional(),
    transcriptEntries: z
      .array(
        z.object({
          senderName: z.string().trim().min(1).max(60),
          text: z.string().trim().min(1).max(1200),
          timestamp: z.number().int().nonnegative(),
        })
      )
      .max(500)
      .optional()
      .default([]),
    chatMessages: z
      .array(
        z.object({
          senderName: z.string().trim().min(1).max(60),
          text: z.string().trim().min(1).max(1200),
          timestamp: z.number().int().nonnegative(),
        })
      )
      .max(200)
      .optional()
      .default([]),
  })
  .refine(
    (data) => data.transcriptEntries.length > 0 || data.chatMessages.length > 0,
    { message: 'Provide at least one transcript entry or chat message to generate notes.' }
  );

