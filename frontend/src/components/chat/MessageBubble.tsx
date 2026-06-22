import { format } from 'date-fns';
import { Check, CheckCheck, Reply } from 'lucide-react';
import type { Message } from '../../types';
import { useAuthStore } from '../../store/authStore';

const SENDER_COLORS = [
  '#e84393', '#d97706', '#059669', '#7c3aed', '#db2777',
  '#0891b2', '#65a30d', '#dc2626', '#9333ea', '#0284c7',
];
function senderColor(userId: string): string {
  let hash = 0;
  for (const c of userId) hash = ((hash << 5) - hash + c.charCodeAt(0)) | 0;
  return SENDER_COLORS[Math.abs(hash) % SENDER_COLORS.length];
}

interface Props {
  message: Message;
  showSenderName?: boolean;
  senderName?: string | null;
  replyToSenderName?: string | null;
  onReply?: () => void;
}

export default function MessageBubble({
  message,
  showSenderName = false,
  senderName,
  replyToSenderName,
  onReply,
}: Props) {
  const currentUser = useAuthStore((s) => s.user);
  const isMine = message.senderId === currentUser?.id;

  const StatusIcon = () => {
    if (!isMine) return null;
    if (message.status === 'read') return <CheckCheck size={14} className="text-[#53bdeb]" />;
    if (message.status === 'delivered') return <CheckCheck size={14} className="text-[#667781]" />;
    return <Check size={14} className="text-[#667781]" />;
  };

  return (
    <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-1 group`}>
      <div className="flex items-end gap-1 max-w-[65%]">
        {/* Reply button — appears on hover, on left for mine, right for theirs */}
        {!isMine && (
          <button
            onClick={onReply}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[#667781] hover:text-[#111b21] flex-shrink-0 mb-1"
            title="Reply"
          >
            <Reply size={16} />
          </button>
        )}

        <div
          className={`px-3 py-2 rounded-lg shadow-sm ${
            isMine ? 'bg-[#d9fdd3] rounded-tr-none' : 'bg-white rounded-tl-none'
          }`}
        >
          {/* Quoted reply preview */}
          {message.replyTo && (
            <div
              className={`mb-2 px-2 py-1.5 rounded-md border-l-4 border-[#25d366] ${
                isMine ? 'bg-[#c8f0c0]' : 'bg-[#f0f2f5]'
              }`}
            >
              <p className="text-[11px] font-semibold text-[#25d366] truncate">
                {replyToSenderName ?? 'Unknown'}
              </p>
              <p className="text-xs text-[#667781] truncate">{message.replyTo.content}</p>
            </div>
          )}

          {/* Sender name in group chats */}
          {showSenderName && !isMine && senderName && (
            <p
              className="text-xs font-semibold mb-1"
              style={{ color: senderColor(message.senderId) }}
            >
              {senderName}
            </p>
          )}

          {message.type === 'image' && message.mediaUrl && (
            <img src={message.mediaUrl} alt="media" className="rounded-md max-w-full mb-1" />
          )}

          <p className="text-sm text-[#111b21] break-words leading-relaxed">{message.content}</p>

          <div className="flex items-center gap-1 mt-1 justify-end">
            <span className="text-[10px] text-[#667781]">
              {format(new Date(message.createdAt), 'HH:mm')}
            </span>
            <StatusIcon />
          </div>
        </div>

        {isMine && (
          <button
            onClick={onReply}
            className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[#667781] hover:text-[#111b21] flex-shrink-0 mb-1"
            title="Reply"
          >
            <Reply size={16} />
          </button>
        )}
      </div>
    </div>
  );
}
