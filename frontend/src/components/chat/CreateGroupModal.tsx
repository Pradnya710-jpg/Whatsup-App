import { useState } from 'react';
import { useQuery, useMutation } from '@tanstack/react-query';
import { X, ArrowLeft, Check, Loader2, Users } from 'lucide-react';
import { contactsApi } from '../../api/contacts';
import { chatApi } from '../../api/chat';
import { useChatStore } from '../../store/chatStore';
import type { Contact } from '../../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onGroupCreated: (chatId: string) => void;
}

type Step = 'select' | 'name';

export default function CreateGroupModal({ open, onClose, onGroupCreated }: Props) {
  const [step, setStep] = useState<Step>('select');
  const [selected, setSelected] = useState<Contact[]>([]);
  const [groupName, setGroupName] = useState('');
  const [groupDesc, setGroupDesc] = useState('');
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  const { data: contacts = [], isLoading } = useQuery({
    queryKey: ['contacts'],
    queryFn: async () => {
      const res = await contactsApi.getContacts();
      return res.data.data;
    },
    enabled: open,
  });

  const createMutation = useMutation({
    mutationFn: async () => {
      const res = await chatApi.createGroupChat(
        groupName.trim(),
        selected.map((c) => c.userId),
        groupDesc.trim() || undefined,
      );
      return res.data.data;
    },
    onSuccess: (chat) => {
      const { chats, setChats } = useChatStore.getState();
      if (!chats.some((c) => c.id === chat.id)) setChats([chat, ...chats]);
      handleClose();
      onGroupCreated(chat.id);
    },
    onError: (err: { response?: { data?: { error?: { message?: string } } } }) => {
      setError(err.response?.data?.error?.message ?? 'Could not create group.');
    },
  });

  const toggleContact = (contact: Contact) => {
    setSelected((prev) =>
      prev.some((c) => c.userId === contact.userId)
        ? prev.filter((c) => c.userId !== contact.userId)
        : [...prev, contact],
    );
  };

  const handleClose = () => {
    setStep('select');
    setSelected([]);
    setGroupName('');
    setGroupDesc('');
    setSearch('');
    setError('');
    onClose();
  };

  const filtered = contacts.filter((c) =>
    (c.displayName ?? c.phoneNumber).toLowerCase().includes(search.toLowerCase()),
  );

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex">
      <div className="absolute inset-0 bg-black/40" onClick={handleClose} />

      <div className="relative z-10 w-[380px] bg-white h-full flex flex-col shadow-xl">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-4 bg-[#008069] text-white">
          {step === 'name' ? (
            <button onClick={() => setStep('select')} className="p-1 rounded hover:bg-white/10">
              <ArrowLeft size={20} />
            </button>
          ) : (
            <button onClick={handleClose} className="p-1 rounded hover:bg-white/10">
              <X size={20} />
            </button>
          )}
          <div className="flex-1">
            <p className="text-base font-medium">
              {step === 'select' ? 'Add group members' : 'New group'}
            </p>
            {step === 'select' && (
              <p className="text-xs text-white/70">{selected.length} of {contacts.length} selected</p>
            )}
          </div>
        </div>

        {step === 'select' ? (
          <>
            {/* Selected chips */}
            {selected.length > 0 && (
              <div className="flex gap-2 flex-wrap px-3 py-2 border-b border-[#e9edef] bg-white">
                {selected.map((c) => (
                  <button
                    key={c.userId}
                    onClick={() => toggleContact(c)}
                    className="flex items-center gap-1 bg-[#e7f3ef] text-[#008069] text-xs rounded-full px-2 py-1"
                  >
                    {c.displayName ?? c.phoneNumber}
                    <X size={12} />
                  </button>
                ))}
              </div>
            )}

            {/* Search */}
            <div className="px-3 py-2 border-b border-[#e9edef]">
              <input
                type="text"
                placeholder="Search contacts"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-[#f0f2f5] rounded-full px-4 py-2 text-sm outline-none"
              />
            </div>

            {/* Contact list */}
            <div className="flex-1 overflow-y-auto">
              {isLoading ? (
                <div className="flex items-center justify-center h-32">
                  <Loader2 size={24} className="animate-spin text-[#667781]" />
                </div>
              ) : filtered.length === 0 ? (
                <p className="text-center text-sm text-[#667781] mt-10">No contacts</p>
              ) : (
                filtered.map((contact) => {
                  const isSelected = selected.some((c) => c.userId === contact.userId);
                  return (
                    <div
                      key={contact.userId}
                      onClick={() => toggleContact(contact)}
                      className="flex items-center gap-3 px-4 py-3 hover:bg-[#f5f6f6] cursor-pointer transition-colors"
                    >
                      <div className="w-10 h-10 rounded-full bg-[#dfe5e7] flex-shrink-0 overflow-hidden">
                        {contact.avatarUrl ? (
                          <img src={contact.avatarUrl} alt="" className="w-full h-full object-cover" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[#667781] font-medium">
                            {(contact.displayName ?? contact.phoneNumber)[0]?.toUpperCase()}
                          </div>
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-sm font-medium text-[#111b21] truncate">
                          {contact.displayName ?? contact.phoneNumber}
                        </p>
                        {contact.bio && (
                          <p className="text-xs text-[#667781] truncate">{contact.bio}</p>
                        )}
                      </div>
                      <div className={`w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center border-2 transition-colors ${
                        isSelected
                          ? 'bg-[#25d366] border-[#25d366]'
                          : 'border-[#dfe5e7]'
                      }`}>
                        {isSelected && <Check size={14} className="text-white" />}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            {/* Next button */}
            {selected.length > 0 && (
              <div className="p-4 border-t border-[#e9edef]">
                <button
                  onClick={() => setStep('name')}
                  className="w-full bg-[#25d366] text-white rounded-full py-3 text-sm font-medium flex items-center justify-center gap-2"
                >
                  <Users size={16} />
                  Next ({selected.length} member{selected.length > 1 ? 's' : ''})
                </button>
              </div>
            )}
          </>
        ) : (
          /* ── Step 2: Name the group ── */
          <div className="flex-1 flex flex-col p-4 gap-4">
            {/* Group avatar placeholder */}
            <div className="flex justify-center pt-4">
              <div className="w-20 h-20 rounded-full bg-[#dfe5e7] flex items-center justify-center">
                <Users size={36} className="text-[#667781]" />
              </div>
            </div>

            <input
              type="text"
              placeholder="Group name"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              maxLength={50}
              autoFocus
              className="border-0 border-b-2 border-[#e9edef] focus:border-[#008069] px-1 py-2 text-base outline-none text-[#111b21] placeholder:text-[#667781] transition-colors"
            />
            <p className="text-xs text-[#667781] text-right -mt-3">{groupName.length}/50</p>

            <input
              type="text"
              placeholder="Group description (optional)"
              value={groupDesc}
              onChange={(e) => setGroupDesc(e.target.value)}
              maxLength={200}
              className="border-0 border-b border-[#e9edef] focus:border-[#008069] px-1 py-2 text-sm outline-none text-[#111b21] placeholder:text-[#667781] transition-colors"
            />

            {/* Member preview */}
            <div>
              <p className="text-xs text-[#667781] mb-2">Members: {selected.length + 1}</p>
              <div className="flex flex-wrap gap-2">
                {selected.map((c) => (
                  <div
                    key={c.userId}
                    className="flex items-center gap-1 bg-[#f0f2f5] text-[#111b21] text-xs rounded-full px-2 py-1"
                  >
                    {c.displayName ?? c.phoneNumber}
                  </div>
                ))}
                <div className="flex items-center gap-1 bg-[#e7f3ef] text-[#008069] text-xs rounded-full px-2 py-1">
                  You (admin)
                </div>
              </div>
            </div>

            {error && <p className="text-xs text-red-500">{error}</p>}

            <button
              onClick={() => createMutation.mutate()}
              disabled={groupName.trim().length < 2 || createMutation.isPending}
              className="mt-auto bg-[#25d366] text-white rounded-full py-3 text-sm font-medium disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {createMutation.isPending ? <Loader2 size={16} className="animate-spin" /> : <Check size={16} />}
              Create group
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
