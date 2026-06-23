import { useState } from 'react';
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
  const [imgLoaded, setImgLoaded] = useState(false);
  const [lightbox, setLightbox] = useState(false);

  const StatusIcon = () => {
    if (!isMine) return null;
    if (message.status === 'read') return <CheckCheck size={14} className="text-[#53bdeb]" />;
    if (message.status === 'delivered') return <CheckCheck size={14} className="text-[#667781]" />;
    return <Check size={14} className="text-[#667781]" />;
  };

  const isImageMsg = message.type === 'image' && message.mediaUrl;
  const hasCaption = Boolean(message.content);

  return (
    <>
      {/* Lightbox overlay */}
      {lightbox && isImageMsg && (
        <div
          className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center"
          onClick={() => setLightbox(false)}
        >
          <img
            src={message.mediaUrl!}
            alt="Full size"
            className="max-w-full max-h-full object-contain rounded"
          />
        </div>
      )}

      <div className={`flex ${isMine ? 'justify-end' : 'justify-start'} mb-1 group`}>
        <div className="flex items-end gap-1 max-w-[65%]">
          {/* Reply button (left side for received messages) */}
          {!isMine && (
            <button
              onClick={onReply}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[#667781] hover:text-[#111b21] flex-shrink-0 mb-1"
            >
              <Reply size={16} />
            </button>
          )}

          <div
            className={`rounded-lg shadow-sm overflow-hidden ${
              isMine ? 'bg-[#d9fdd3] rounded-tr-none' : 'bg-white rounded-tl-none'
            } ${isImageMsg ? 'p-0' : 'px-3 py-2'}`}
          >
            {/* Quoted reply preview */}
            {message.replyTo && (
              <div
                className={`mx-2 mt-2 mb-1 px-2 py-1.5 rounded-md border-l-4 border-[#25d366] ${
                  isMine ? 'bg-[#c8f0c0]' : 'bg-[#f0f2f5]'
                }`}
              >
                <p className="text-[11px] font-semibold text-[#25d366] truncate">
                  {replyToSenderName ?? 'Unknown'}
                </p>
                <p className="text-xs text-[#667781] truncate">{message.replyTo.content || '📷 Photo'}</p>
              </div>
            )}

            {/* Sender name in groups */}
            {showSenderName && !isMine && senderName && (
              <p
                className="text-xs font-semibold mb-1 px-3 pt-2"
                style={{ color: senderColor(message.senderId) }}
              >
                {senderName}
              </p>
            )}

            {/* Image */}
            {isImageMsg && (
              <div
                className="relative cursor-pointer"
                onClick={() => setLightbox(true)}
              >
                {/* Gray placeholder while loading */}
                {!imgLoaded && (
                  <div className="w-[240px] h-[180px] bg-[#dfe5e7] animate-pulse rounded" />
                )}
                <img
                  src={message.mediaUrl!}
                  alt="Photo"
                  className={`max-w-[240px] max-h-[320px] w-full object-cover block transition-opacity duration-200 ${imgLoaded ? 'opacity-100' : 'opacity-0 absolute inset-0'}`}
                  onLoad={() => setImgLoaded(true)}
                />
                {/* Timestamp overlay on image (when no caption) */}
                {!hasCaption && (
                  <div className="absolute bottom-1 right-2 flex items-center gap-1 bg-black/40 rounded px-1">
                    <span className="text-[10px] text-white">
                      {format(new Date(message.createdAt), 'HH:mm')}
                    </span>
                    <StatusIcon />
                  </div>
                )}
              </div>
            )}

            {/* Text content */}
            {(message.type === 'text' || hasCaption) && (
              <div className={isImageMsg ? 'px-3 pb-2 pt-1' : ''}>
                <p className="text-sm text-[#111b21] break-words leading-relaxed">{message.content}</p>
                <div className="flex items-center gap-1 mt-1 justify-end">
                  <span className="text-[10px] text-[#667781]">{format(new Date(message.createdAt), 'HH:mm')}</span>
                  <StatusIcon />
                </div>
              </div>
            )}

            {/* Timestamp for text-only messages (already inside above block) */}
            {message.type === 'text' && !hasCaption && message.content === '' && (
              <div className="flex items-center gap-1 mt-1 justify-end">
                <span className="text-[10px] text-[#667781]">{format(new Date(message.createdAt), 'HH:mm')}</span>
                <StatusIcon />
              </div>
            )}
          </div>

          {/* Reply button (right side for own messages) */}
          {isMine && (
            <button
              onClick={onReply}
              className="opacity-0 group-hover:opacity-100 transition-opacity p-1 text-[#667781] hover:text-[#111b21] flex-shrink-0 mb-1"
            >
              <Reply size={16} />
            </button>
          )}
        </div>
      </div>
    </>
  );
}
