import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { ContactEntry, PresenceInfo, PresenceStatus } from '../types/nexora';
import { copyTextToClipboard, getInitials } from '../utils/formatters';

interface ContactsCardProps {
  contacts: ContactEntry[];
  presenceMap: Record<string, PresenceInfo>;
  ownUserId?: string;
  onCall: (userId: string) => void;
  onSaveContact: (input: { userId: string; name: string; note?: string }) => void;
  onRemoveContact: (userId: string) => void;
  onToggleFavorite: (userId: string) => void;
  compact?: boolean;
}

const NEXORA_ID_REGEX = /^NX-[A-Z0-9]{4}-[A-Z0-9]{4}$/;

const PRESENCE_META: Record<
  PresenceStatus,
  { label: string; dotClass: string; textClass: string }
> = {
  online: {
    label: 'Online',
    dotClass: 'bg-emerald-400',
    textClass: 'text-emerald-300',
  },
  in_call: {
    label: 'In Call',
    dotClass: 'bg-amber-400',
    textClass: 'text-amber-300',
  },
  offline: {
    label: 'Offline',
    dotClass: 'bg-slate-600',
    textClass: 'text-slate-400',
  },
};

export const ContactsCard: React.FC<ContactsCardProps> = ({
  contacts,
  presenceMap,
  ownUserId,
  onCall,
  onSaveContact,
  onRemoveContact,
  onToggleFavorite,
  compact = false,
}) => {
  const [formOpen, setFormOpen] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [idInput, setIdInput] = useState('');
  const [noteInput, setNoteInput] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const onlineCount = useMemo(
    () =>
      contacts.filter((c) => {
        const status = presenceMap[c.userId]?.status;
        return status === 'online' || status === 'in_call';
      }).length,
    [contacts, presenceMap]
  );

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.userId.toLowerCase().includes(q) ||
        (c.note && c.note.toLowerCase().includes(q))
    );
  }, [contacts, searchQuery]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const normalizedId = idInput.trim().toUpperCase();
    const trimmedName = nameInput.trim();

    if (!trimmedName) {
      setFormError('Enter a contact name.');
      return;
    }
    if (!NEXORA_ID_REGEX.test(normalizedId)) {
      setFormError('Enter a valid NEXORA ID (e.g. NX-ABCD-1234).');
      return;
    }
    if (ownUserId && normalizedId === ownUserId.trim().toUpperCase()) {
      setFormError('You cannot add your own NEXORA ID as a contact.');
      return;
    }

    onSaveContact({
      userId: normalizedId,
      name: trimmedName,
      note: noteInput.trim() || undefined,
    });
    setNameInput('');
    setIdInput('');
    setNoteInput('');
    setFormError(null);
    setFormOpen(false);
  };

  const handleCopy = async (userId: string) => {
    const ok = await copyTextToClipboard(userId);
    if (ok) {
      setCopiedId(userId);
      setTimeout(() => setCopiedId((prev) => (prev === userId ? null : prev)), 1800);
    }
  };

  return (
    <section className="rounded-2xl border border-white/10 bg-[#0D1221] p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <Users className="h-4 w-4 text-cyan-400" />
            <h2 className="font-display text-lg font-semibold text-slate-100">
              Contacts
            </h2>
            {contacts.length > 0 && (
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                ({contacts.length})
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {contacts.length === 0
              ? 'Save peers for live online status and one-click direct calling.'
              : `${onlineCount} online now · Stored locally in your browser`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormOpen((open) => !open);
            setFormError(null);
          }}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl border border-indigo-500/35 bg-indigo-500/15 px-3.5 py-1.5 text-xs font-medium text-indigo-200 hover:bg-indigo-500/25 transition-colors whitespace-nowrap shrink-0"
        >
          {formOpen ? (
            <>
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </>
          ) : (
            <>
              <UserPlus className="h-3.5 w-3.5" />
              <span>Add Contact</span>
            </>
          )}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="mt-4 space-y-3 rounded-xl border border-white/10 bg-[#12182B] p-4"
        >
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="contact-name-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                Name
              </label>
              <input
                id="contact-name-input"
                type="text"
                maxLength={48}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                placeholder="Jordan Taylor"
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="contact-id-input"
                className="mb-1 block text-xs font-medium text-slate-300"
              >
                NEXORA Call ID
              </label>
              <input
                id="contact-id-input"
                type="text"
                maxLength={16}
                value={idInput}
                onChange={(e) => setIdInput(e.target.value.toUpperCase())}
                placeholder="NX-ABCD-1234"
                className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 font-mono text-sm uppercase text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label
              htmlFor="contact-note-input"
              className="mb-1 block text-xs font-medium text-slate-300"
            >
              Role or Note (optional)
            </label>
            <input
              id="contact-note-input"
              type="text"
              maxLength={60}
              value={noteInput}
              onChange={(e) => setNoteInput(e.target.value)}
              placeholder="Design Lead · Product Sync"
              className="min-h-[40px] w-full rounded-xl border border-white/10 bg-[#0D1221] px-3 text-sm text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {formError && (
            <p role="alert" className="text-xs text-rose-300">
              {formError}
            </p>
          )}

          <div className="flex justify-end gap-2">
            <button
              type="submit"
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-1.5 text-xs font-medium text-white hover:bg-indigo-500 transition-colors whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Save Contact</span>
            </button>
          </div>
        </form>
      )}

      {contacts.length > 4 && (
        <div className="relative mt-4">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search contacts by name, ID, or note..."
            className="min-h-[38px] w-full rounded-xl border border-white/10 bg-[#12182B] pr-3 pl-9 text-xs text-slate-100 placeholder:text-slate-500 focus:border-indigo-500 focus:outline-none"
          />
        </div>
      )}

      {contacts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-10 text-center">
          <Users className="h-8 w-8 text-slate-600" />
          <p className="mt-3 text-sm font-medium text-slate-300">No saved contacts yet</p>
          <p className="mt-1 max-w-xs text-xs text-slate-500">
            Add teammates with their NEXORA Call ID to monitor live availability and dial in one click.
          </p>
          {!formOpen && (
            <button
              type="button"
              onClick={() => setFormOpen(true)}
              className="mt-4 inline-flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#12182B] px-3.5 py-2 text-xs font-medium text-slate-200 hover:bg-[#19213A] transition-colors"
            >
              <UserPlus className="h-3.5 w-3.5 text-cyan-400" />
              <span>Add First Contact</span>
            </button>
          )}
        </div>
      ) : filteredContacts.length === 0 ? (
        <div className="py-8 text-center text-xs text-slate-400">
          No contacts match &ldquo;{searchQuery.trim()}&rdquo;.
        </div>
      ) : (
        <div
          className={`mt-2 divide-y divide-white/[0.06] ${
            compact ? 'max-h-[340px] overflow-y-auto pr-1' : ''
          }`}
        >
          {filteredContacts.map((contact) => {
            const presence = presenceMap[contact.userId];
            const status: PresenceStatus = presence?.status || 'offline';
            const meta = PRESENCE_META[status];

            return (
              <div
                key={contact.userId}
                className="flex flex-col gap-3 py-3.5 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-white/10 bg-[#12182B] font-display text-xs font-semibold text-indigo-200">
                    <span>{getInitials(contact.name)}</span>
                    <span
                      aria-hidden="true"
                      className={`absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-[#0D1221] ${meta.dotClass}`}
                    />
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="truncate text-sm font-medium text-slate-100">
                        {contact.name}
                      </p>
                      <button
                        type="button"
                        onClick={() => onToggleFavorite(contact.userId)}
                        aria-label={
                          contact.favorite
                            ? `Remove ${contact.name} from favorites`
                            : `Favorite ${contact.name}`
                        }
                        className={`rounded p-0.5 transition-colors ${
                          contact.favorite
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-slate-600 hover:text-slate-400'
                        }`}
                      >
                        <Star
                          className="h-3.5 w-3.5"
                          fill={contact.favorite ? 'currentColor' : 'none'}
                        />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400">
                      <span className={`inline-flex items-center gap-1.5 font-medium ${meta.textClass}`}>
                        <span
                          aria-hidden="true"
                          className={`h-1.5 w-1.5 rounded-full ${meta.dotClass}`}
                        />
                        <span>{meta.label}</span>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-slate-400">{contact.userId}</span>
                      {contact.note && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate text-slate-400">{contact.note}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 self-start sm:self-center shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleCopy(contact.userId)}
                    aria-label={`Copy ${contact.name} Call ID`}
                    title="Copy NEXORA Call ID"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#12182B] text-slate-300 hover:bg-[#19213A] transition-colors"
                  >
                    {copiedId === contact.userId ? (
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onRemoveContact(contact.userId)}
                    aria-label={`Remove ${contact.name}`}
                    title="Remove contact"
                    className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-white/10 bg-[#12182B] text-slate-400 hover:border-rose-500/30 hover:bg-rose-500/15 hover:text-rose-300 transition-colors"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>

                  <button
                    type="button"
                    onClick={() => onCall(contact.userId)}
                    aria-label={`Call ${contact.name}`}
                    className={`inline-flex min-h-[34px] items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                      status === 'online'
                        ? 'bg-violet-600 text-white hover:bg-violet-500'
                        : 'border border-white/10 bg-[#12182B] text-slate-200 hover:bg-[#19213A]'
                    }`}
                  >
                    <Phone className="h-3.5 w-3.5" />
                    <span>Call</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
