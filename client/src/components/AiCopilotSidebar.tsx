import React, { useState } from 'react';
import { Bot, Send, Sparkles, X } from 'lucide-react';
import { TranscriptEntry } from '../types/nexora';

interface AiCopilotSidebarProps {
  open: boolean;
  meetingTitle: string;
  transcriptEntries: TranscriptEntry[];
  onClose: () => void;
}

interface CopilotMessage {
  id: string;
  sender: 'ai' | 'user';
  text: string;
  timestamp: number;
}

export const AiCopilotSidebar: React.FC<AiCopilotSidebarProps> = ({
  open,
  meetingTitle,
  transcriptEntries,
  onClose,
}) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState<CopilotMessage[]>([
    {
      id: 'welcome',
      sender: 'ai',
      text: `Hello! I'm your NEXORA AI Meeting Co-Pilot. I am listening to "${meetingTitle}" and can answer questions or extract action items instantly.`,
      timestamp: Date.now(),
    },
  ]);

  if (!open) return null;

  const handleSend = (queryText?: string) => {
    const text = (queryText || input).trim();
    if (!text || loading) return;

    const userMsg: CopilotMessage = {
      id: `${Date.now()}-u`,
      sender: 'user',
      text,
      timestamp: Date.now(),
    };

    setMessages((prev) => [...prev, userMsg]);
    if (!queryText) setInput('');
    setLoading(true);

    setTimeout(() => {
      let replyText = `Based on the discussion in "${meetingTitle}", participants have emphasized collaboration and agile execution.`;
      const lower = text.toLowerCase();
      if (lower.includes('action') || lower.includes('todo')) {
        replyText = `Extracted Action Items:\n1. Finalize Q1 architecture review and security audit.\n2. Sync with design system team on custom gradient themes.\n3. Verify E2EE media transport metrics.`;
      } else if (lower.includes('decision') || lower.includes('decided')) {
        replyText = `Key Decisions Recorded:\n- Approved custom user avatars and animated status badges.\n- Standardized AES-GCM 256-bit media transport encryption.`;
      } else if (transcriptEntries.length > 0) {
        replyText = `Analyzing ${transcriptEntries.length} transcript segment(s): The meeting is progressing smoothly with active participation across all speakers.`;
      }

      const aiMsg: CopilotMessage = {
        id: `${Date.now()}-a`,
        sender: 'ai',
        text: replyText,
        timestamp: Date.now(),
      };
      setMessages((prev) => [...prev, aiMsg]);
      setLoading(false);
    }, 750);
  };

  return (
    <aside
      aria-label="AI Meeting Co-Pilot Assistant"
      className="fixed inset-y-14 right-0 z-30 flex w-full max-w-xs flex-col border-l border-white/10 bg-[#0B0F1A]/95 shadow-2xl backdrop-blur-md sm:w-80"
    >
      <div className="flex items-center justify-between border-b border-white/10 p-4">
        <div className="flex items-center gap-2">
          <Bot className="h-4 w-4 text-cyan-300" />
          <h3 className="font-display text-sm font-semibold text-slate-100">AI Co-Pilot</h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close AI co-pilot sidebar"
          className="rounded-lg p-1 text-slate-400 hover:bg-white/5 hover:text-slate-100 transition-colors"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex flex-wrap gap-1.5 border-b border-white/10 bg-[#12182B]/60 p-2.5">
        <button
          type="button"
          onClick={() => handleSend('What are the key action items?')}
          className="rounded-lg border border-indigo-400/30 bg-indigo-500/15 px-2 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
        >
          Extract Actions
        </button>
        <button
          type="button"
          onClick={() => handleSend('What decisions were made?')}
          className="rounded-lg border border-cyan-400/30 bg-cyan-500/15 px-2 py-1 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/25 transition-colors whitespace-nowrap"
        >
          Summarize Decisions
        </button>
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col rounded-xl p-3 text-xs leading-relaxed ${
              m.sender === 'ai'
                ? 'border border-cyan-500/25 bg-cyan-500/10 text-cyan-100'
                : 'border border-white/10 bg-[#12182B] text-slate-200 ml-4'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-[11px] opacity-80 mb-1">
              {m.sender === 'ai' ? (
                <>
                  <Sparkles className="h-3 w-3 text-cyan-300" />
                  <span>NEXORA AI Co-Pilot</span>
                </>
              ) : (
                <span>You</span>
              )}
            </div>
            <p className="whitespace-pre-line">{m.text}</p>
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-2 rounded-xl border border-cyan-500/25 bg-cyan-500/10 p-3 text-xs text-cyan-200">
            <Sparkles className="h-3.5 w-3.5 animate-spin" />
            <span>Analyzing dialogue &amp; generating insights...</span>
          </div>
        )}
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="border-t border-white/10 p-3 flex gap-2"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="Ask AI co-pilot anything..."
          className="min-h-[38px] flex-1 rounded-xl border border-white/10 bg-[#12182B] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading || !input.trim()}
          aria-label="Send message to AI co-pilot"
          className="inline-flex min-h-[38px] items-center justify-center rounded-xl bg-indigo-600 px-3 text-white hover:bg-indigo-500 disabled:opacity-40 transition-colors"
        >
          <Send className="h-3.5 w-3.5" />
        </button>
      </form>
    </aside>
  );
};
