import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Search, UserPlus, MessageSquare, Loader2 } from 'lucide-react';
import { contactsApi } from '../../api/contacts';
import { chatApi } from '../../api/chat';
import { useChatStore } from '../../store/chatStore';
import type { Contact } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onChatOpen: (chatId: string) => void;
}

type View = 'list' | 'add';

export default function ContactsModal({ open, onClose, onChatOpen }: Props) {
  const [view, setView] = useState<View>('list');
  const [search, setSearch] = useState('');
  const [phoneInput, setPhoneInput] = useState('');
  const [nicknameInput, setNicknameInput] = useState('');
  const [addError, setAddError] = useState('');
  const qc = useQueryClient();

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts'],
    queryFn: async () => {
      const res = await contactsApi.getContacts();
      return res.data.data;
    },
    enabled: open,
  });

  const addMutation = useMutation({
    mutationFn: async () => {
      const res = await contactsApi.addContact(phoneInput.trim(), nicknameInput.trim() || undefined);
      return res.data.data;
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['contacts'] });
      setPhoneInput('');
      setNicknameInput('');
      setAddError('');
      setView('list');
    },
    onError: (err: { response?: { data?: { error?: { message?: string } } } }) => {
      setAddError(
        err.response?.data?.error?.message ?? 'Could not add contact. Check the number and try again.'
      );
    },
  });

  const startChatMutation = useMutation({
    mutationFn: async (contact: Contact) => {
      const res = await chatApi.createDirectChat(contact.userId);
      return res.data.data;
    },
    onSuccess: (chat) => {
      // Use getState() so we always read the latest chats, not a stale closure
      const { chats: latest, setChats } = useChatStore.getState();
      const exists = latest.some((c) => c.id === chat.id);
      if (!exists) setChats([chat, ...latest]);
      onChatOpen(chat.id);
    },
  });

  const filtered = contacts.filter((c) => {
    const q = search.toLowerCase();
    return (
      c.displayName?.toLowerCase().includes(q) ||
      c.phoneNumber.includes(q)
    );
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40" onClick={onClose} />

      {/* Panel */}
      <div className="relative z-10 w-[380px] bg-white h-full flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-4 bg-[#008069] text-white">
          {view === 'add' ? (
            <>
              <button onClick={() => { setView('list'); setAddError(''); }} className="p-1 rounded hover:bg-white/10">
                <X size={20} />
              </button>
              <span className="text-base font-medium">Add contact</span>
            </>
          ) : (
            <>
              <button onClick={onClose} className="p-1 rounded hover:bg-white/10">
                <X size={20} />
              </button>
              <span className="text-base font-medium flex-1">Contacts</span>
              <button
                onClick={() => setView('add')}
                className="p-1 rounded hover:bg-white/10"
                title="Add new contact"
              >
                <UserPlus size={20} />
              </button>
            </>
          )}
        </div>

        {view === 'add' ? (
          /* ── Add Contact Form ── */
          <div className="flex-1 p-4 flex flex-col gap-4">
            <p className="text-sm text-[#667781]">
              Enter the phone number (with country code, e.g. +919876543210)
            </p>
            <input
              type="tel"
              placeholder="+91 98765 43210"
              value={phoneInput}
              onChange={(e) => setPhoneInput(e.target.value)}
              className="border border-[#e9edef] rounded-lg px-3 py-2.5 text-sm outline-none focus:border-[#008069]"
              autoFocus
            />
            <input
              type="text"
              placeholder="Nickname (optional)"
              value={nicknameInput}
              onChange={(e) => setNicknameInput(e.target.value)}
              className="border border-[#e9edef] rounded-lg px-3 py-2.5 text-sm outline-none focus:border-[#008069]"
            />
            {addError && (
              <p className="text-xs text-red-500">{addError}</p>
            )}
            <button
              onClick={() => addMutation.mutate()}
              disabled={!phoneInput.trim() || addMutation.isPending}
              className="mt-auto bg-[#008069] text-white rounded-full py-3 text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {addMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : null}
              Add contact
            </button>
          </div>
        ) : (
          /* ── Contact List ── */
          <>
            {/* Search */}
            <div className="px-3 py-2 border-b border-[#e9edef]">
              <div className="flex items-center gap-2 bg-[#f0f2f5] rounded-full px-4 py-2">
                <Search size={16} className="text-[#54656f]" />
                <input
                  type="text"
                  placeholder="Search contacts"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="flex-1 bg-transparent text-sm text-[#111b21] outline-none placeholder:text-[#667781]"
                />
              </div>
            </div>

            {/* List */}
            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center h-32 text-[#667781]">
                  <Loader2 size={24} className="animate-spin" />
                </div>
              ) : filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center h-32 text-[#667781] text-sm gap-2">
                  <p>{contacts.length === 0 ? 'No contacts yet' : 'No results'}</p>
                  {contacts.length === 0 && (
                    <button
                      onClick={() => setView('add')}
                      className="text-[#008069] text-xs underline"
                    >
                      Add your first contact
                    </button>
                  )}
                </div>
              ) : (
                filtered.map((contact) => (
                  <ContactRow
                    key={contact.id}
                    contact={contact}
                    onChat={() => startChatMutation.mutate(contact)}
                    chatPending={startChatMutation.isPending}
                  />
                ))
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ContactRow({
  contact,
  onChat,
  chatPending,
}: {
  contact: Contact;
  onChat: () => void;
  chatPending: boolean;
}) {
  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-[#f5f6f6] transition-colors">
      {/* Avatar */}
      <div className="w-12 h-12 rounded-full bg-[#dfe5e7] flex-shrink-0 overflow-hidden">
        {contact.avatarUrl ? (
          <img src={contact.avatarUrl} alt={contact.displayName ?? ''} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#667781] text-lg font-medium">
            {(contact.displayName ?? contact.phoneNumber)[0]?.toUpperCase()}
          </div>
        )}
      </div>

      {/* Info */}
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[#111b21] truncate">
          {contact.displayName ?? contact.phoneNumber}
        </p>
        {contact.bio && (
          <p className="text-xs text-[#667781] truncate">{contact.bio}</p>
        )}
        {!contact.bio && contact.nickname && (
          <p className="text-xs text-[#667781] truncate">{contact.phoneNumber}</p>
        )}
      </div>

      {/* Online dot */}
      {contact.isOnline && (
        <span className="w-2.5 h-2.5 rounded-full bg-[#25d366] flex-shrink-0" />
      )}

      {/* Chat button */}
      <button
        onClick={onChat}
        disabled={chatPending}
        className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f] transition-colors"
        title="Send message"
      >
        <MessageSquare size={18} />
      </button>
    </div>
  );
}
