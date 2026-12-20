import { GoogleGenAI } from '@google/genai';

export interface MeetingNotesInput {
  sessionTitle: string;
  sessionType: 'room' | 'direct';
  participants: string[];
  durationSec?: number;
  transcriptEntries: Array<{
    senderName: string;
    text: string;
    timestamp: number;
  }>;
  chatMessages: Array<{
    senderName: string;
    text: string;
    timestamp: number;
  }>;
}

export interface MeetingDecisionItem {
  decision: string;
  context?: string;
}

export interface MeetingActionItem {
  task: string;
  owner?: string;
  priority: 'high' | 'medium' | 'low';
  dueHint?: string;
}

export interface GeneratedMeetingNotes {
  overview: string;
  keyDecisions: MeetingDecisionItem[];
  actionItems: MeetingActionItem[];
  topics: string[];
  followUpQuestions: string[];
  generatedAt: number;
  model: string;
}

export class MeetingNotesError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 500) {
    super(message);
    this.name = 'MeetingNotesError';
    this.statusCode = statusCode;
  }
}

const MEETING_NOTES_MODEL = 'gemini-helium';

function formatClockTime(timestampMs: number): string {
  const date = new Date(timestampMs);
  if (Number.isNaN(date.getTime())) return '00:00';
  return date.toISOString().slice(11, 19);
}

function buildConversationPrompt(input: MeetingNotesInput): string {
  const lines: string[] = [
    `Session Title: ${input.sessionTitle}`,
    `Session Type: ${input.sessionType === 'room' ? 'Group Meeting Room' : 'Direct 1:1 Call'}`,
  ];

  if (input.participants.length > 0) {
    lines.push(`Participants: ${input.participants.join(', ')}`);
  }
  if (typeof input.durationSec === 'number' && input.durationSec > 0) {
    const mins = Math.floor(input.durationSec / 60);
    const secs = input.durationSec % 60;
    lines.push(`Elapsed Duration: ${mins}m ${secs}s`);
  }

  if (input.transcriptEntries.length > 0) {
    lines.push('', '--- SPOKEN TRANSCRIPT ---');
    for (const entry of input.transcriptEntries) {
      lines.push(`[${formatClockTime(entry.timestamp)}] ${entry.senderName}: ${entry.text}`);
    }
  }

  if (input.chatMessages.length > 0) {
    lines.push('', '--- SESSION CHAT ---');
    for (const msg of input.chatMessages) {
      lines.push(`[${formatClockTime(msg.timestamp)}] ${msg.senderName}: ${msg.text}`);
    }
  }

  return lines.join('\n');
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  const status = (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;
  if (status === 429 || status === 500 || status === 502 || status === 503 || status === 504) {
    return true;
  }
  return /429|RESOURCE_EXHAUSTED|UNAVAILABLE|503|ETIMEDOUT|ECONNRESET|fetch failed/i.test(message);
}

function mapGeminiError(err: unknown): MeetingNotesError {
  if (err instanceof MeetingNotesError) return err;
  const rawMessage = err instanceof Error ? err.message : 'Unable to generate meeting notes.';
  const status = (err as { status?: number; statusCode?: number })?.status ??
    (err as { status?: number; statusCode?: number })?.statusCode;

  if (status === 403 || /PERMISSION_DENIED|API_KEY_INVALID/i.test(rawMessage)) {
    return new MeetingNotesError(
      'Gemini API credentials were rejected. Check GEMINI_API_KEY in Settings > Secrets.',
      403
    );
  }
  if (status === 429 || /RESOURCE_EXHAUSTED/i.test(rawMessage)) {
    return new MeetingNotesError(
      'AI summarization quota is temporarily busy. Please try again in a few moments.',
      429
    );
  }
  return new MeetingNotesError(rawMessage, status && status >= 400 && status < 600 ? status : 502);
}

function normalizeNotesPayload(raw: unknown): Omit<GeneratedMeetingNotes, 'generatedAt' | 'model'> {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;

  const overview =
    typeof obj.overview === 'string' && obj.overview.trim()
      ? obj.overview.trim()
      : 'No summary could be extracted from the provided dialogue.';

  const keyDecisions: MeetingDecisionItem[] = Array.isArray(obj.keyDecisions)
    ? obj.keyDecisions
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => ({
          decision: typeof item.decision === 'string' ? item.decision.trim() : '',
          context:
            typeof item.context === 'string' && item.context.trim()
              ? item.context.trim()
              : undefined,
        }))
        .filter((item) => item.decision.length > 0)
        .slice(0, 12)
    : [];

  const actionItems: MeetingActionItem[] = Array.isArray(obj.actionItems)
    ? obj.actionItems
        .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
        .map((item) => {
          const priorityRaw = typeof item.priority === 'string' ? item.priority.toLowerCase() : '';
          const priority: 'high' | 'medium' | 'low' =
            priorityRaw === 'high' || priorityRaw === 'low' ? priorityRaw : 'medium';
          return {
            task: typeof item.task === 'string' ? item.task.trim() : '',
            owner:
              typeof item.owner === 'string' && item.owner.trim() ? item.owner.trim() : undefined,
            priority,
            dueHint:
              typeof item.dueHint === 'string' && item.dueHint.trim()
                ? item.dueHint.trim()
                : undefined,
          };
        })
        .filter((item) => item.task.length > 0)
        .slice(0, 20)
    : [];

  const topics: string[] = Array.isArray(obj.topics)
    ? obj.topics
        .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
        .map((t) => t.trim())
        .slice(0, 8)
    : [];

  const followUpQuestions: string[] = Array.isArray(obj.followUpQuestions)
    ? obj.followUpQuestions
        .filter((q): q is string => typeof q === 'string' && q.trim().length > 0)
        .map((q) => q.trim())
        .slice(0, 8)
    : [];

  return {
    overview,
    keyDecisions,
    actionItems,
    topics,
    followUpQuestions,
  };
}

let cachedAi: GoogleGenAI | null = null;
let cachedKey = '';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new MeetingNotesError(
      'AI meeting notes are unavailable because GEMINI_API_KEY is not configured in the server environment.',
      503
    );
  }
  if (!cachedAi || cachedKey !== apiKey) {
    cachedAi = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });
    cachedKey = apiKey;
  }
  return cachedAi;
}

export async function generateMeetingNotes(
  input: MeetingNotesInput
): Promise<GeneratedMeetingNotes> {
  const ai = getGeminiClient();
  const prompt = buildConversationPrompt(input);

  let lastErr: unknown;
  const maxAttempts = 3;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const interaction = await ai.interactions.create({
        model: MEETING_NOTES_MODEL,
        input: prompt,
        system_instruction:
          'You are an executive meeting analyst for NEXORA video calls. Summarize only what is grounded in the provided transcript and chat log without inventing facts or owners. Write a concise 2-4 sentence overview, extract concrete key decisions, extract specific action items with owner/priority/dueHint when mentioned, list 2-6 short discussion topics, and note any unresolved follow-up questions. Keep entries concise and scannable.',
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overview: {
                type: 'string',
                description: 'Concise 2-4 sentence executive summary of what was discussed.',
              },
              keyDecisions: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    decision: { type: 'string' },
                    context: { type: 'string' },
                  },
                  required: ['decision'],
                },
              },
              actionItems: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    task: { type: 'string' },
                    owner: { type: 'string' },
                    priority: { type: 'string', enum: ['high', 'medium', 'low'] },
                    dueHint: { type: 'string' },
                  },
                  required: ['task', 'priority'],
                },
              },
              topics: {
                type: 'array',
                items: { type: 'string' },
              },
              followUpQuestions: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['overview', 'keyDecisions', 'actionItems', 'topics', 'followUpQuestions'],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        throw new MeetingNotesError('AI returned an empty meeting notes response.', 502);
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(rawText);
      } catch {
        throw new MeetingNotesError('AI returned malformed JSON for meeting notes.', 502);
      }

      const normalized = normalizeNotesPayload(parsed);
      return {
        ...normalized,
        generatedAt: Date.now(),
        model: MEETING_NOTES_MODEL,
      };
    } catch (err) {
      lastErr = err;
      if (attempt < maxAttempts && isRetryableError(err)) {
        await sleep(350 * Math.pow(2, attempt - 1));
        continue;
      }
      throw mapGeminiError(err);
    }
  }

  throw mapGeminiError(lastErr);
}
