import { formatDistanceToNow } from 'date-fns';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import type { Chat } from '../../types';

interface Props {
  chats: Chat[];
  onSelect: (chatId: string) => void;
}

export default function ChatList({ chats, onSelect }: Props) {
  const activeChatId = useChatStore((s) => s.activeChatId);
  const currentUser = useAuthStore((s) => s.user);

  const getChatName = (chat: Chat) => {
    if (chat.type === 'group') return chat.name ?? 'Group';
    const other = chat.participants.find((p) => p.userId !== currentUser?.id);
    return other?.name ?? 'Unknown';
  };

  const getChatAvatar = (chat: Chat) => {
    if (chat.type === 'group') return chat.avatarUrl;
    const other = chat.participants.find((p) => p.userId !== currentUser?.id);
    return other?.avatarUrl;
  };

  const getTimeLabel = (chat: Chat) => {
    const ts = chat.lastMessageAt ?? chat.createdAt;
    if (!ts) return '';
    try {
      return formatDistanceToNow(new Date(ts), { addSuffix: false });
    } catch {
      return '';
    }
  };

  return (
    <div className="overflow-y-auto flex-1">
      {chats.map((chat) => {
        const name = getChatName(chat);
        const avatar = getChatAvatar(chat);
        const isActive = chat.id === activeChatId;
        const otherParticipant = chat.type === 'direct'
          ? chat.participants.find((p) => p.userId !== currentUser?.id)
          : null;
        const isOnline = otherParticipant?.isOnline ?? false;

        return (
          <div
            key={chat.id}
            onClick={() => onSelect(chat.id)}
            className={`flex items-center gap-3 px-4 py-3 cursor-pointer hover:bg-[#f5f6f6] transition-colors ${
              isActive ? 'bg-[#f0f2f5]' : ''
            }`}
          >
            {/* Avatar with optional online dot */}
            <div className="relative flex-shrink-0">
              <div className="w-12 h-12 rounded-full bg-[#dfe5e7] overflow-hidden">
                {avatar ? (
                  <img src={avatar} alt={name} className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full flex items-center justify-center text-[#667781] text-lg font-medium">
                    {name[0]?.toUpperCase()}
                  </div>
                )}
              </div>
              {isOnline && (
                <span className="absolute bottom-0 right-0 w-3.5 h-3.5 bg-[#25d366] border-2 border-white rounded-full" />
              )}
            </div>

            {/* Content */}
            <div className="flex-1 min-w-0">
              <div className="flex justify-between items-baseline">
                <span className="text-sm font-medium text-[#111b21] truncate">{name}</span>
                <span className="text-xs text-[#667781] flex-shrink-0 ml-2">
                  {getTimeLabel(chat)}
                </span>
              </div>
              <div className="flex justify-between items-center mt-0.5">
                <p className="text-xs text-[#667781] truncate">
                  {chat.lastMessage
                    ? chat.lastMessage.type === 'image' ? '📷 Photo'
                    : chat.lastMessage.type === 'video' ? '🎥 Video'
                    : chat.lastMessage.content || 'No messages yet'
                    : 'No messages yet'}
                </p>
                {chat.unreadCount > 0 && (
                  <span className="ml-2 flex-shrink-0 bg-[#25d366] text-white text-xs rounded-full w-5 h-5 flex items-center justify-center font-medium">
                    {chat.unreadCount > 99 ? '99+' : chat.unreadCount}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {chats.length === 0 && (
        <div className="flex flex-col items-center justify-center h-40 text-[#667781] text-sm">
          No chats yet
        </div>
      )}
    </div>
  );
}
