import { GeneratedMeetingNotes, NotesExportFormat } from '../types/nexora';
import { downloadTranscriptFile } from './transcriptExport';

function sanitizeSlug(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return slug || 'nexora-meeting';
}

export function buildMeetingNotesExport(
  format: NotesExportFormat,
  notes: GeneratedMeetingNotes,
  sessionTitle: string,
  options?: { participants?: string[]; generatedAt?: number }
): { content: string; filename: string; mimeType: string } {
  const stamp = new Date(options?.generatedAt || notes.generatedAt).toISOString().slice(0, 10);
  const baseName = `${sanitizeSlug(sessionTitle)}-notes-${stamp}`;

  if (format === 'json') {
    const content = JSON.stringify(
      {
        sessionTitle,
        participants: options?.participants || [],
        ...notes,
      },
      null,
      2
    );
    return {
      content,
      filename: `${baseName}.json`,
      mimeType: 'application/json;charset=utf-8',
    };
  }

  if (format === 'txt') {
    const lines: string[] = [
      `${sessionTitle} — AI Meeting Notes`,
      `Generated: ${new Date(notes.generatedAt).toLocaleString()}`,
    ];
    if (options?.participants && options.participants.length > 0) {
      lines.push(`Participants: ${options.participants.join(', ')}`);
    }
    lines.push('', 'SUMMARY', notes.overview);

    if (notes.topics.length > 0) {
      lines.push('', `TOPICS: ${notes.topics.join(' · ')}`);
    }

    if (notes.keyDecisions.length > 0) {
      lines.push('', 'KEY DECISIONS');
      notes.keyDecisions.forEach((item, index) => {
        lines.push(`${index + 1}. ${item.decision}${item.context ? ` (${item.context})` : ''}`);
      });
    }

    if (notes.actionItems.length > 0) {
      lines.push('', 'ACTION ITEMS');
      notes.actionItems.forEach((item) => {
        const meta = [
          item.owner ? `Owner: ${item.owner}` : null,
          `Priority: ${item.priority}`,
          item.dueHint ? `Due: ${item.dueHint}` : null,
        ]
          .filter(Boolean)
          .join(' | ');
        lines.push(`[${item.completed ? 'x' : ' '}] ${item.task}${meta ? ` (${meta})` : ''}`);
      });
    }

    if (notes.followUpQuestions.length > 0) {
      lines.push('', 'OPEN QUESTIONS');
      notes.followUpQuestions.forEach((q) => {
        lines.push(`- ${q}`);
      });
    }

    return {
      content: lines.join('\n'),
      filename: `${baseName}.txt`,
      mimeType: 'text/plain;charset=utf-8',
    };
  }

  // Markdown
  const md: string[] = [
    `# ${sessionTitle} — AI Meeting Notes`,
    '',
    `Generated: ${new Date(notes.generatedAt).toLocaleString()}`,
  ];
  if (options?.participants && options.participants.length > 0) {
    md.push(`Participants: ${options.participants.join(', ')}`);
  }
  md.push('', '## Summary', '', notes.overview);

  if (notes.topics.length > 0) {
    md.push('', `**Topics:** ${notes.topics.join(' · ')}`);
  }

  if (notes.keyDecisions.length > 0) {
    md.push('', '## Key Decisions', '');
    notes.keyDecisions.forEach((item, index) => {
      md.push(`${index + 1}. **${item.decision}**${item.context ? ` — ${item.context}` : ''}`);
    });
  }

  if (notes.actionItems.length > 0) {
    md.push('', '## Action Items', '');
    notes.actionItems.forEach((item) => {
      const meta = [
        item.owner ? `Owner: ${item.owner}` : null,
        `Priority: ${item.priority}`,
        item.dueHint ? `Due: ${item.dueHint}` : null,
      ]
        .filter(Boolean)
        .join(' · ');
      md.push(`- [${item.completed ? 'x' : ' '}] ${item.task}${meta ? ` _(${meta})_` : ''}`);
    });
  }

  if (notes.followUpQuestions.length > 0) {
    md.push('', '## Open Questions', '');
    notes.followUpQuestions.forEach((q) => {
      md.push(`- ${q}`);
    });
  }

  return {
    content: md.join('\n'),
    filename: `${baseName}.md`,
    mimeType: 'text/markdown;charset=utf-8',
  };
}

export function downloadMeetingNotesFile(
  format: NotesExportFormat,
  notes: GeneratedMeetingNotes,
  sessionTitle: string,
  options?: { participants?: string[]; generatedAt?: number }
): void {
  const { content, filename, mimeType } = buildMeetingNotesExport(
    format,
    notes,
    sessionTitle,
    options
  );
  downloadTranscriptFile(content, filename, mimeType);
}
