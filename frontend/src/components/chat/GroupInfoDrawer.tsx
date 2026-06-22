import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Shield, User, UserMinus, Pencil, Check, Users } from 'lucide-react';
import { chatApi } from '../../api/chat';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import type { Chat, ChatParticipant } from '../../types';

interface Props {
  chat: Chat;
  open: boolean;
  onClose: () => void;
  onLeft: () => void;
}

export default function GroupInfoDrawer({ chat, open, onClose, onLeft }: Props) {
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(chat.name ?? '');
  const currentUser = useAuthStore((s) => s.user);
  const { setChats, chats, setActiveChat } = useChatStore();
  const qc = useQueryClient();

  const currentParticipant = chat.participants.find((p) => p.userId === currentUser?.id);
  const isAdmin = currentParticipant?.role === 'admin';

  const updateMutation = useMutation({
    mutationFn: async () => {
      const res = await chatApi.updateGroupChat(chat.id, { name: nameInput.trim() });
      return res.data.data;
    },
    onSuccess: (updated) => {
      setChats(chats.map((c) => (c.id === chat.id ? updated : c)));
      qc.invalidateQueries({ queryKey: ['chats'] });
      setEditingName(false);
    },
  });

  const removeMutation = useMutation({
    mutationFn: async (userId: string) => {
      await chatApi.removeMember(chat.id, userId);
      return userId;
    },
    onSuccess: (removedId) => {
      // Update participants in store
      const updated = {
        ...chat,
        participants: chat.participants.filter((p) => p.userId !== removedId),
      };
      setChats(chats.map((c) => (c.id === chat.id ? updated : c)));
      qc.invalidateQueries({ queryKey: ['chats'] });
    },
  });

  const leaveMutation = useMutation({
    mutationFn: async () => {
      await chatApi.removeMember(chat.id, currentUser!.id);
    },
    onSuccess: () => {
      setChats(chats.filter((c) => c.id !== chat.id));
      setActiveChat(null);
      onLeft();
      onClose();
    },
  });

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />

      <div className="relative z-10 w-[380px] bg-white h-full flex flex-col shadow-xl overflow-y-auto">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-4 bg-[#008069] text-white flex-shrink-0">
          <button onClick={onClose} className="p-1 rounded hover:bg-white/10">
            <X size={20} />
          </button>
          <span className="text-base font-medium flex-1">Group info</span>
        </div>

        {/* Group avatar + name */}
        <div className="flex flex-col items-center py-6 border-b border-[#e9edef]">
          <div className="w-20 h-20 rounded-full bg-[#dfe5e7] flex items-center justify-center overflow-hidden mb-3">
            {chat.avatarUrl ? (
              <img src={chat.avatarUrl} alt={chat.name ?? ''} className="w-full h-full object-cover" />
            ) : (
              <Users size={36} className="text-[#667781]" />
            )}
          </div>

          {editingName ? (
            <div className="flex items-center gap-2 px-4 w-full max-w-xs">
              <input
                type="text"
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                maxLength={50}
                autoFocus
                className="flex-1 border-b-2 border-[#008069] text-base text-center outline-none py-1"
              />
              <button
                onClick={() => updateMutation.mutate()}
                disabled={nameInput.trim().length < 2 || updateMutation.isPending}
                className="p-1 text-[#008069]"
              >
                <Check size={20} />
              </button>
              <button onClick={() => { setEditingName(false); setNameInput(chat.name ?? ''); }} className="p-1 text-[#667781]">
                <X size={18} />
              </button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <span className="text-lg font-semibold text-[#111b21]">{chat.name}</span>
              {isAdmin && (
                <button onClick={() => setEditingName(true)} className="p-1 text-[#667781] hover:text-[#111b21]">
                  <Pencil size={16} />
                </button>
              )}
            </div>
          )}

          <p className="text-sm text-[#667781] mt-1">Group · {chat.participants.length} members</p>
        </div>

        {/* Members */}
        <div className="flex-1">
          <p className="px-4 pt-4 pb-2 text-xs font-medium text-[#667781] uppercase tracking-wide">
            {chat.participants.length} members
          </p>

          {chat.participants.map((p) => (
            <MemberRow
              key={p.userId}
              participant={p}
              isSelf={p.userId === currentUser?.id}
              isAdmin={isAdmin}
              onRemove={() => removeMutation.mutate(p.userId)}
              removing={removeMutation.isPending}
            />
          ))}
        </div>

        {/* Leave group */}
        <div className="border-t border-[#e9edef] p-4 flex-shrink-0">
          <button
            onClick={() => leaveMutation.mutate()}
            disabled={leaveMutation.isPending}
            className="w-full py-3 text-sm font-medium text-red-500 border border-red-200 rounded-lg hover:bg-red-50 transition-colors disabled:opacity-50"
          >
            {leaveMutation.isPending ? 'Leaving…' : 'Leave group'}
          </button>
        </div>
      </div>
    </div>
  );
}

function MemberRow({
  participant,
  isSelf,
  isAdmin,
  onRemove,
  removing,
}: {
  participant: ChatParticipant;
  isSelf: boolean;
  isAdmin: boolean;
  onRemove: () => void;
  removing: boolean;
}) {
  const displayName = participant.name ?? 'Unknown';

  return (
    <div className="flex items-center gap-3 px-4 py-3 hover:bg-[#f5f6f6]">
      <div className="w-10 h-10 rounded-full bg-[#dfe5e7] flex-shrink-0 overflow-hidden">
        {participant.avatarUrl ? (
          <img src={participant.avatarUrl} alt={displayName} className="w-full h-full object-cover" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-[#667781] font-medium">
            {displayName[0]?.toUpperCase()}
          </div>
        )}
      </div>

      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-[#111b21] truncate">
          {isSelf ? 'You' : displayName}
        </p>
        <p className="text-xs text-[#667781]">{participant.role}</p>
      </div>

      {participant.role === 'admin' ? (
        <Shield size={14} className="text-[#008069] flex-shrink-0" title="Admin" />
      ) : (
        <User size={14} className="text-[#667781] flex-shrink-0" />
      )}

      {isAdmin && !isSelf && (
        <button
          onClick={onRemove}
          disabled={removing}
          className="p-1.5 rounded-full hover:bg-[#fee2e2] text-red-400 transition-colors ml-1"
          title="Remove from group"
        >
          <UserMinus size={16} />
        </button>
      )}
    </div>
  );
}
