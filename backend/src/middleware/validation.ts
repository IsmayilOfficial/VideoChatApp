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

export const AVATAR_STYLES = ['initials', 'badge-icon', 'custom'] as const;
export const AVATAR_GRADIENTS = [
  'indigo-violet',
  'cyan-ocean',
  'emerald-mint',
  'amber-solar',
  'rose-crimson',
  'slate-obsidian',
  'aurora-prism',
] as const;
export const AVATAR_ICONS = [
  'sparkles',
  'headphones',
  'code',
  'compass',
  'palette',
  'shield',
  'zap',
  'flame',
] as const;
export const AVATAR_FRAME_RINGS = ['none', 'aurora', 'pulse', 'prism'] as const;
export const PARTICIPANT_STATUS_BADGES = [
  'active',
  'focus',
  'listening',
  'brb',
  'presenting',
] as const;

export const userAvatarSchema = z.object({
  style: z.enum(AVATAR_STYLES),
  gradientId: z.enum(AVATAR_GRADIENTS),
  iconId: z.enum(AVATAR_ICONS),
  frameRing: z.enum(AVATAR_FRAME_RINGS),
  customImageUrl: z
    .string()
    .max(220_000)
    .regex(/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/, 'Invalid avatar image format')
    .nullable()
    .optional(),
});

export const participantStatusBadgeSchema = z.enum(PARTICIPANT_STATUS_BADGES);

export const callInitiateSchema = z.object({
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/, 'Invalid NEXORA ID format'),
  avatar: userAvatarSchema.optional(),
  statusBadge: participantStatusBadgeSchema.optional(),
});

export const callIdSchema = z.object({
  callId: z.string().uuid('Invalid call ID'),
  avatar: userAvatarSchema.optional(),
  statusBadge: participantStatusBadgeSchema.optional(),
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
  avatar: userAvatarSchema.optional(),
  statusBadge: participantStatusBadgeSchema.optional(),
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

export const roomProfileUpdateSchema = z
  .object({
    roomId: roomIdParamSchema,
    avatar: userAvatarSchema.optional(),
    statusBadge: participantStatusBadgeSchema.optional(),
  })
  .refine((data) => data.avatar !== undefined || data.statusBadge !== undefined, {
    message: 'Provide an avatar or statusBadge update.',
  });

export const MAX_CHAT_ATTACHMENT_BYTES = 512 * 1024;

export const ALLOWED_CHAT_ATTACHMENT_MIMES = [
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
] as const;

export const chatAttachmentSchema = z.object({
  name: z.string().trim().min(1).max(120),
  mimeType: z.enum(ALLOWED_CHAT_ATTACHMENT_MIMES),
  size: z.number().int().positive().max(MAX_CHAT_ATTACHMENT_BYTES),
  dataBase64: z
    .string()
    .min(1)
    .max(720_000)
    .regex(/^[A-Za-z0-9+/=]+$/, 'Invalid base64 attachment payload'),
});

export const chatSendSchema = z
  .object({
    roomId: roomIdParamSchema,
    text: z.string().trim().max(1000).optional().default(''),
    attachment: chatAttachmentSchema.optional(),
  })
  .refine((data) => data.text.trim().length > 0 || Boolean(data.attachment), {
    message: 'Message text or file attachment is required.',
  });

export const roomPollCreateSchema = z.object({
  roomId: roomIdParamSchema,
  question: z.string().trim().min(1).max(200),
  options: z.array(z.string().trim().min(1).max(80)).min(2).max(6),
  allowMultiple: z.boolean().optional().default(false),
});

export const roomPollVoteSchema = z.object({
  roomId: roomIdParamSchema,
  pollId: z.string().uuid(),
  optionId: z.string().trim().min(1).max(32),
});

export const roomPollCloseSchema = z.object({
  roomId: roomIdParamSchema,
  pollId: z.string().uuid(),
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

const whiteboardIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(64)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid whiteboard element identifier');

const whiteboardColorSchema = z
  .string()
  .regex(/^#[0-9a-fA-F]{6}$/, 'Color must be a 6-digit hex code');

const whiteboardCoordXSchema = z.number().finite().min(-200).max(1400);
const whiteboardCoordYSchema = z.number().finite().min(-200).max(920);
const whiteboardDimSchema = z.number().finite().min(-1400).max(1400);

export const whiteboardPointSchema = z.object({
  x: whiteboardCoordXSchema,
  y: whiteboardCoordYSchema,
});

export const whiteboardElementInputSchema = z.discriminatedUnion('kind', [
  z.object({
    id: whiteboardIdSchema,
    kind: z.literal('pen'),
    points: z.array(whiteboardPointSchema).min(1).max(600),
    color: whiteboardColorSchema,
    strokeWidth: z.number().finite().min(1).max(16),
  }),
  z.object({
    id: whiteboardIdSchema,
    kind: z.enum(['rect', 'ellipse', 'line']),
    x: whiteboardCoordXSchema,
    y: whiteboardCoordYSchema,
    width: whiteboardDimSchema,
    height: whiteboardDimSchema,
    color: whiteboardColorSchema,
    strokeWidth: z.number().finite().min(1).max(16),
  }),
  z.object({
    id: whiteboardIdSchema,
    kind: z.literal('sticky'),
    x: whiteboardCoordXSchema,
    y: whiteboardCoordYSchema,
    width: z.number().finite().min(80).max(600),
    height: z.number().finite().min(60).max(500),
    text: z.string().max(280),
    color: whiteboardColorSchema,
  }),
]);

export const roomWhiteboardAddSchema = z.object({
  roomId: roomIdParamSchema,
  element: whiteboardElementInputSchema,
});

export const roomWhiteboardUpdateSchema = z.object({
  roomId: roomIdParamSchema,
  elementId: whiteboardIdSchema,
  patch: z
    .object({
      x: whiteboardCoordXSchema.optional(),
      y: whiteboardCoordYSchema.optional(),
      width: whiteboardDimSchema.optional(),
      height: whiteboardDimSchema.optional(),
      text: z.string().max(280).optional(),
      color: whiteboardColorSchema.optional(),
    })
    .refine(
      (patch) =>
        patch.x !== undefined ||
        patch.y !== undefined ||
        patch.width !== undefined ||
        patch.height !== undefined ||
        patch.text !== undefined ||
        patch.color !== undefined,
      { message: 'At least one field must be updated.' }
    ),
});

export const roomWhiteboardDeleteSchema = z.object({
  roomId: roomIdParamSchema,
  elementId: whiteboardIdSchema,
});

export const roomWhiteboardClearSchema = z.object({
  roomId: roomIdParamSchema,
});

const breakoutRoomIdSchema = z
  .string()
  .trim()
  .min(1)
  .max(32)
  .regex(/^[a-zA-Z0-9_-]+$/, 'Invalid breakout room identifier');

export const roomBreakoutConfigureSchema = z.object({
  roomId: roomIdParamSchema,
  rooms: z
    .array(
      z.object({
        id: breakoutRoomIdSchema.optional(),
        name: z.string().trim().min(1).max(40),
        assignedUserIds: z
          .array(z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/))
          .max(50)
          .optional()
          .default([]),
      })
    )
    .min(1)
    .max(6),
  autoAssign: z.boolean().optional().default(false),
});

export const roomBreakoutToggleSchema = z.object({
  roomId: roomIdParamSchema,
  open: z.boolean(),
});

export const roomBreakoutMoveSchema = z.object({
  roomId: roomIdParamSchema,
  targetUserId: z.string().regex(/^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/),
  breakoutRoomId: breakoutRoomIdSchema.nullable(),
});

export const roomBreakoutBroadcastSchema = z.object({
  roomId: roomIdParamSchema,
  message: z.string().trim().min(1).max(300),
});

export const recordingTranscriptEntrySchema = z.object({
  id: z.string().max(80),
  senderId: z.string().max(80),
  senderName: z.string().trim().max(80),
  text: z.string().trim().max(2000),
  timestamp: z.number().int().positive(),
  language: z.string().max(16).optional().nullable(),
});

export const uploadRecordingJsonSchema = z.object({
  title: z.string().trim().min(1, 'Title is required').max(120),
  roomId: roomIdParamSchema.optional().default('general'),
  durationSec: z.number().int().nonnegative().max(86400).optional().default(0),
  mimeType: z.string().max(80).optional().default('video/webm'),
  videoBase64: z.string().min(1, 'Video data is required'),
  transcriptEntries: z.array(recordingTranscriptEntrySchema).optional().default([]),
});

export const translateCaptionSchema = z.object({
  text: z.string().trim().min(1, 'Caption text is required').max(1000),
  targetLanguage: z
    .string()
    .trim()
    .min(2)
    .max(16)
    .regex(/^[a-zA-Z-]+$/, 'Invalid target language code'),
  sourceLanguage: z.string().trim().max(16).optional(),
});


