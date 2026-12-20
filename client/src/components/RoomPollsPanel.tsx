import React, { useState } from 'react';
import { BarChart3, Check, Lock, Plus, Trash2, X } from 'lucide-react';
import { RoomPoll } from '../types/nexora';

interface RoomPollsPanelProps {
  polls: RoomPoll[];
  currentUserId: string;
  isHost: boolean;
  onCreatePoll: (input: {
    question: string;
    options: string[];
    allowMultiple: boolean;
  }) => void;
  onVote: (pollId: string, optionId: string) => void;
  onClosePoll: (pollId: string) => void;
  onClose?: () => void;
}

export const RoomPollsPanel: React.FC<RoomPollsPanelProps> = ({
  polls,
  currentUserId,
  isHost,
  onCreatePoll,
  onVote,
  onClosePoll,
  onClose,
}) => {
  const [composerOpen, setComposerOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState<string[]>(['', '']);
  const [allowMultiple, setAllowMultiple] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const openCount = polls.filter((p) => !p.closed).length;

  const handleAddOption = () => {
    if (options.length >= 6) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleOptionChange = (idx: number, value: string) => {
    setOptions((prev) => prev.map((item, i) => (i === idx ? value : item)));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanQuestion = question.trim();
    const cleanOptions = options.map((o) => o.trim()).filter(Boolean);

    if (!cleanQuestion) {
      setFormError('Enter a poll question.');
      return;
    }
    if (cleanOptions.length < 2) {
      setFormError('Provide at least two answer choices.');
      return;
    }

    onCreatePoll({
      question: cleanQuestion,
      options: cleanOptions,
      allowMultiple,
    });

    setQuestion('');
    setOptions(['', '']);
    setAllowMultiple(false);
    setFormError(null);
    setComposerOpen(false);
  };

  const orderedPolls = [...polls].sort((a, b) => {
    if (a.closed !== b.closed) return a.closed ? 1 : -1;
    return b.createdAt - a.createdAt;
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
        <div>
          <h3 className="font-display text-sm font-semibold text-slate-100">Live Polls</h3>
          <p className="text-[11px] text-slate-400 tabular-nums">
            {polls.length === 0
              ? 'Instant voting synced across the room'
              : `${openCount} active · ${polls.length} total`}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setComposerOpen((open) => !open);
              setFormError(null);
            }}
            className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-indigo-500/40 bg-indigo-500/15 px-2.5 py-1 text-[11px] font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap"
          >
            {composerOpen ? (
              <>
                <X className="h-3 w-3" />
                <span>Cancel</span>
              </>
            ) : (
              <>
                <Plus className="h-3 w-3" />
                <span>New Poll</span>
              </>
            )}
          </button>
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close polls panel"
              className="rounded-lg p-1.5 text-slate-400 hover:bg-white/5 hover:text-slate-100 lg:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4">
        {composerOpen && (
          <form
            onSubmit={handleSubmit}
            className="space-y-3 rounded-xl border border-white/10 bg-[#12182B] p-3.5"
          >
            <div>
              <label
                htmlFor="poll-question-input"
                className="mb-1 block text-[11px] font-medium text-slate-300"
              >
                Question
              </label>
              <input
                id="poll-question-input"
                type="text"
                maxLength={200}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Which launch window works best?"
                className="min-h-[36px] w-full rounded-lg border border-white/10 bg-[#0B0F1A] px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-medium text-slate-300">Choices</span>
                {options.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddOption}
                    className="text-[11px] font-medium text-indigo-300 hover:text-indigo-200"
                  >
                    + Add choice
                  </button>
                )}
              </div>

              {options.map((opt, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    maxLength={80}
                    value={opt}
                    onChange={(e) => handleOptionChange(idx, e.target.value)}
                    placeholder={`Option ${idx + 1}`}
                    aria-label={`Option ${idx + 1}`}
                    className="min-h-[34px] flex-1 rounded-lg border border-white/10 bg-[#0B0F1A] px-2.5 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
                  />
                  {options.length > 2 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveOption(idx)}
                      aria-label={`Remove option ${idx + 1}`}
                      className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-500/15 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              ))}
            </div>

            <label className="flex cursor-pointer items-center gap-2 text-[11px] text-slate-300">
              <input
                type="checkbox"
                checked={allowMultiple}
                onChange={(e) => setAllowMultiple(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-slate-800 text-indigo-600"
              />
              <span>Allow multiple selections</span>
            </label>

            {formError && (
              <p role="alert" className="text-[11px] text-rose-300">
                {formError}
              </p>
            )}

            <button
              type="submit"
              className="flex min-h-[36px] w-full items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors"
            >
              Launch Poll
            </button>
          </form>
        )}

        {orderedPolls.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-10 text-center">
            <BarChart3 className="h-7 w-7 text-slate-600" />
            <p className="mt-2.5 text-xs font-medium text-slate-300">No polls yet</p>
            <p className="mt-1 max-w-[210px] text-[11px] text-slate-500">
              Create a quick poll to gather live votes from everyone in the meeting.
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {orderedPolls.map((poll) => {
              const uniqueVoters = new Set<string>();
              let totalSelections = 0;
              for (const opt of poll.options) {
                totalSelections += opt.voterIds.length;
                for (const vid of opt.voterIds) uniqueVoters.add(vid);
              }
              const denominator = poll.allowMultiple ? totalSelections : uniqueVoters.size;
              const canClose = !poll.closed && (isHost || poll.createdBy === currentUserId);

              return (
                <div
                  key={poll.id}
                  className="space-y-2.5 rounded-xl border border-white/10 bg-[#12182B] p-3.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold leading-snug text-slate-100">
                        {poll.question}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-400">
                        <span>By {poll.createdBy === currentUserId ? 'You' : poll.createdByName}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {uniqueVoters.size} {uniqueVoters.size === 1 ? 'vote' : 'votes'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className={poll.closed ? 'text-slate-400' : 'text-emerald-300'}>
                          {poll.closed ? 'Closed' : 'Open'}
                        </span>
                      </div>
                    </div>

                    {canClose && (
                      <button
                        type="button"
                        onClick={() => onClosePoll(poll.id)}
                        title="End poll"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/10 bg-[#0B0F1A] px-2 py-1 text-[10px] font-medium text-slate-300 hover:bg-[#19213A] transition-colors whitespace-nowrap"
                      >
                        <Lock className="h-3 w-3 text-amber-400" />
                        <span>End Poll</span>
                      </button>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    {poll.options.map((opt) => {
                      const voted = opt.voterIds.includes(currentUserId);
                      const pct =
                        denominator > 0 ? Math.round((opt.voterIds.length / denominator) * 100) : 0;

                      return (
                        <button
                          key={opt.id}
                          type="button"
                          disabled={poll.closed}
                          onClick={() => onVote(poll.id, opt.id)}
                          aria-pressed={voted}
                          className={`relative flex w-full items-center justify-between gap-2 overflow-hidden rounded-lg border px-2.5 py-2 text-left text-xs transition-colors ${
                            voted
                              ? 'border-indigo-400/60 bg-indigo-500/10 text-slate-100'
                              : 'border-white/10 bg-[#0B0F1A]/70 text-slate-200 hover:bg-[#17203A]'
                          } disabled:cursor-default disabled:hover:bg-[#0B0F1A]/70`}
                        >
                          <span
                            aria-hidden="true"
                            className={`absolute inset-y-0 left-0 transition-all duration-200 ${
                              voted ? 'bg-indigo-500/25' : 'bg-white/[0.06]'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                          <span className="relative flex min-w-0 items-center gap-1.5">
                            {voted && <Check className="h-3.5 w-3.5 shrink-0 text-cyan-300" />}
                            <span className="truncate font-medium">{opt.text}</span>
                          </span>
                          <span className="relative shrink-0 font-mono text-[11px] text-slate-300 tabular-nums">
                            {opt.voterIds.length} ({pct}%)
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
