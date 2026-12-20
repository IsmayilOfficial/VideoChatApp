import React, { useEffect, useRef, useState } from 'react';
import { Download, FileText, MessageSquare, Paperclip, Send, X } from 'lucide-react';
import { ChatAttachment, ChatMessage } from '../types/nexora';
import { formatTimestamp } from '../utils/formatters';

const MAX_ATTACHMENT_BYTES = 512 * 1024;
const SAFE_ATTACHMENT_MIMES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'image/gif',
  'application/pdf',
  'text/plain',
  'text/markdown',
  'text/csv',
  'application/json',
]);
const SAFE_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

interface RoomChatPanelProps {
  messages: ChatMessage[];
  currentUserId: string;
  onSendMessage: (text: string, attachment?: Omit<ChatAttachment, 'id'>) => void;
  onClose?: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.round(bytes / 1024)} KB`;
}

function isSafeAttachment(att: ChatAttachment): boolean {
  return (
    SAFE_ATTACHMENT_MIMES.has(att.mimeType) &&
    /^[A-Za-z0-9+/=]+$/.test(att.dataBase64) &&
    att.size > 0 &&
    att.size <= MAX_ATTACHMENT_BYTES
  );
}

function downloadSafeAttachment(att: ChatAttachment): void {
  if (!isSafeAttachment(att)) return;
  const binary = atob(att.dataBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  const blob = new Blob([bytes], { type: att.mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = att.name;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}

export const RoomChatPanel: React.FC<RoomChatPanelProps> = ({
  messages,
  currentUserId,
  onSendMessage,
  onClose,
}) => {
  const [draft, setDraft] = useState('');
  const [pendingAttachment, setPendingAttachment] = useState<Omit<ChatAttachment, 'id'> | null>(
    null
  );
  const [fileError, setFileError] = useState<string | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const resolvedMime =
      file.type ||
      (file.name.endsWith('.md')
        ? 'text/markdown'
        : file.name.endsWith('.txt')
          ? 'text/plain'
          : file.name.endsWith('.csv')
            ? 'text/csv'
            : file.name.endsWith('.json')
              ? 'application/json'
              : '');

    if (!SAFE_ATTACHMENT_MIMES.has(resolvedMime)) {
      setFileError('Supported files: PNG, JPG, WebP, GIF, PDF, TXT, MD, CSV, or JSON.');
      return;
    }

    if (file.size <= 0 || file.size > MAX_ATTACHMENT_BYTES) {
      setFileError('File must be 512 KB or smaller.');
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : '';
      if (!base64 || !/^[A-Za-z0-9+/=]+$/.test(base64)) {
        setFileError('Unable to read file attachment.');
        return;
      }
      setFileError(null);
      setPendingAttachment({
        name: file.name.slice(0, 120),
        mimeType: resolvedMime,
        size: file.size,
        dataBase64: base64,
      });
    };
    reader.onerror = () => {
      setFileError('Failed to read selected file.');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draft.trim();
    if (!clean && !pendingAttachment) return;
    if (pendingAttachment) {
      onSendMessage(clean, pendingAttachment);
    } else {
      onSendMessage(clean);
    }
    setDraft('');
    setPendingAttachment(null);
    setFileError(null);
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">Session Chat</h3>
          <p className="text-[11px] text-slate-400">
            Messages &amp; files clear when the meeting ends
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chat panel"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 lg:hidden"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto p-4">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-10 text-center">
            <MessageSquare className="h-7 w-7 text-slate-600" />
            <p className="mt-2.5 text-xs font-medium text-slate-300">No messages yet</p>
            <p className="mt-1 max-w-[200px] text-[11px] text-slate-500">
              Share notes, links, images, or documents up to 512 KB.
            </p>
          </div>
        ) : (
          messages.map((msg) => {
            const isSelf = msg.senderId === currentUserId;
            const validAttachment = msg.attachment && isSafeAttachment(msg.attachment)
              ? msg.attachment
              : null;

            return (
              <div
                key={msg.id}
                className={`flex flex-col ${isSelf ? 'items-end' : 'items-start'}`}
              >
                <div className="mb-1 flex items-center gap-1.5 text-[11px] text-slate-400">
                  <span className="font-medium text-slate-300">
                    {isSelf ? 'You' : msg.senderName}
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">{formatTimestamp(msg.timestamp)}</span>
                </div>
                <div
                  className={`max-w-[85%] space-y-2 break-words rounded-2xl px-3.5 py-2 text-xs leading-relaxed ${
                    isSelf
                      ? 'bg-indigo-600 text-white'
                      : 'border border-white/10 bg-[#141A2E] text-slate-100'
                  }`}
                >
                  {validAttachment && SAFE_IMAGE_MIMES.has(validAttachment.mimeType) && (
                    <img
                      src={`data:${validAttachment.mimeType};base64,${validAttachment.dataBase64}`}
                      alt={validAttachment.name}
                      className="max-h-44 w-full rounded-xl object-cover"
                    />
                  )}
                  {msg.text && <p>{msg.text}</p>}
                  {validAttachment && (
                    <button
                      type="button"
                      onClick={() => downloadSafeAttachment(validAttachment)}
                      aria-label={`Download ${validAttachment.name}`}
                      className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-1.5 text-left text-[11px] transition-colors ${
                        isSelf
                          ? 'border-white/25 bg-black/20 text-white hover:bg-black/30'
                          : 'border-white/10 bg-[#0B0F1A] text-slate-200 hover:bg-[#19213A]'
                      }`}
                    >
                      <span className="flex min-w-0 items-center gap-1.5">
                        <FileText className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate font-medium">{validAttachment.name}</span>
                      </span>
                      <span className="flex shrink-0 items-center gap-1 font-mono text-[10px] opacity-85">
                        <span>{formatBytes(validAttachment.size)}</span>
                        <Download className="h-3 w-3" />
                      </span>
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
        <div ref={endRef} />
      </div>

      <div className="border-t border-white/10 p-3 space-y-2">
        {fileError && (
          <p role="alert" className="text-[11px] text-rose-300">
            {fileError}
          </p>
        )}

        {pendingAttachment && (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-indigo-500/35 bg-indigo-500/10 px-2.5 py-1.5 text-[11px] text-indigo-100">
            <span className="flex min-w-0 items-center gap-1.5">
              <FileText className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
              <span className="truncate font-medium">{pendingAttachment.name}</span>
              <span className="shrink-0 font-mono text-[10px] text-slate-300">
                ({formatBytes(pendingAttachment.size)})
              </span>
            </span>
            <button
              type="button"
              onClick={() => setPendingAttachment(null)}
              aria-label="Remove attachment"
              className="rounded p-0.5 text-slate-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept=".png,.jpg,.jpeg,.webp,.gif,.pdf,.txt,.md,.csv,.json"
            onChange={handleFileChange}
            className="hidden"
            aria-label="Choose file to share"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            aria-label="Attach file"
            title="Attach file or image (max 512 KB)"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A] transition-colors"
          >
            <Paperclip className="h-4 w-4" />
          </button>
          <input
            type="text"
            maxLength={1000}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Message everyone..."
            className="min-h-[40px] flex-1 rounded-xl border border-white/10 bg-[#12182B] px-3 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!draft.trim() && !pendingAttachment}
            aria-label="Send message"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-white hover:bg-indigo-500 disabled:opacity-40 transition-colors"
          >
            <Send className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );
};
