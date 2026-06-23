import { useState, useEffect, useRef } from 'react';
import { useQuery } from '@tanstack/react-query';
import { formatDistanceToNow } from 'date-fns';
import { Send, Smile, Paperclip, Mic, Phone, Video, MoreVertical, ArrowLeft, Users, X, ImageIcon } from 'lucide-react';
import { chatApi } from '../../api/chat';
import { mediaApi } from '../../api/media';
import { useChatStore } from '../../store/chatStore';
import { useAuthStore } from '../../store/authStore';
import { getSocket } from '../../socket/socket';
import type { Message } from '../../types';
import MessageBubble from './MessageBubble';
import GroupInfoDrawer from './GroupInfoDrawer';

interface Props {
  chatId: string;
}

function TypingDots() {
  return (
    <>
      <style>{`
        @keyframes typing-bounce {
          0%, 60%, 100% { transform: translateY(0); opacity: 0.5; }
          30% { transform: translateY(-4px); opacity: 1; }
        }
      `}</style>
      <span className="flex items-center gap-[3px] px-1">
        {[0, 1, 2].map((i) => (
          <span
            key={i}
            className="w-[7px] h-[7px] rounded-full bg-[#667781] inline-block"
            style={{ animation: 'typing-bounce 1.2s infinite', animationDelay: `${i * 0.2}s` }}
          />
        ))}
      </span>
    </>
  );
}

export default function ChatWindow({ chatId }: Props) {
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [replyingTo, setReplyingTo] = useState<Message | null>(null);
  // Preview of the selected image before upload completes
  const [mediaPreview, setMediaPreview] = useState<{ src: string; file: File } | null>(null);

  const messagesEndRef = useRef<HTMLDivElement>(null);
  const typingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isTypingRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const { messages, setMessages, addMessage, chats, setActiveChat, typingUsers } = useChatStore();
  const currentUser = useAuthStore((s) => s.user);

  const chat = chats.find((c) => c.id === chatId);
  const chatMessages = messages[chatId] ?? [];
  const isGroup = chat?.type === 'group';

  const otherParticipant = !isGroup
    ? chat?.participants.find((p) => p.userId !== currentUser?.id)
    : null;

  const chatName = isGroup ? (chat?.name ?? 'Group') : (otherParticipant?.name ?? 'Chat');
  const chatAvatar = isGroup ? chat?.avatarUrl : otherParticipant?.avatarUrl;

  // Typing indicator
  const typingUserIds = (typingUsers[chatId] ?? []).filter((uid) => uid !== currentUser?.id);
  const typingNames = typingUserIds
    .map((uid) => chat?.participants.find((p) => p.userId === uid)?.name ?? 'Someone');
  const typingText =
    typingNames.length === 0 ? null
    : typingNames.length === 1 ? `${typingNames[0]} is typing…`
    : typingNames.length === 2 ? `${typingNames[0]} and ${typingNames[1]} are typing…`
    : 'Several people are typing…';

  const subtitle = typingText
    ?? (isGroup
      ? `${chat?.participants.length ?? 0} members`
      : otherParticipant?.isOnline
        ? 'online'
        : otherParticipant?.lastSeen
          ? `last seen ${formatDistanceToNow(new Date(otherParticipant.lastSeen), { addSuffix: true })}`
          : '');

  useQuery({
    queryKey: ['messages', chatId],
    queryFn: async () => {
      const res = await chatApi.getMessages(chatId);
      const msgs = [...res.data.data].reverse();
      setMessages(chatId, msgs);
      chatApi.markAsRead(chatId).catch(() => null);
      return msgs;
    },
    enabled: !!chatId,
  });

  useEffect(() => {
    const socket = getSocket();
    socket.emit('chat:join', { chatId });
    return () => {
      socket.emit('chat:leave', { chatId });
      if (isTypingRef.current) {
        socket.emit('typing:stop', { chatId });
        isTypingRef.current = false;
      }
    };
  }, [chatId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, typingText]);

  useEffect(() => {
    setReplyingTo(null);
    setMediaPreview(null);
  }, [chatId]);

  // ── Typing helpers ───────────────────────────────────────────────────────────
  const handleTextChange = (value: string) => {
    setText(value);
    const socket = getSocket();
    if (!isTypingRef.current) {
      isTypingRef.current = true;
      socket.emit('typing:start', { chatId });
    }
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      isTypingRef.current = false;
      socket.emit('typing:stop', { chatId });
    }, 2000);
  };

  const stopTyping = () => {
    if (typingTimeoutRef.current) clearTimeout(typingTimeoutRef.current);
    if (isTypingRef.current) {
      isTypingRef.current = false;
      getSocket().emit('typing:stop', { chatId });
    }
  };

  // ── Send helpers ─────────────────────────────────────────────────────────────
  const relayMessage = (msg: Message) => {
    const recipientIds = chat?.participants
      .filter((p) => p.userId !== currentUser?.id)
      .map((p) => p.userId) ?? [];
    getSocket().emit('message:relay', { chatId, message: msg, recipientIds });
  };

  const handleSendText = async () => {
    const content = text.trim();
    if (!content || sending) return;
    setSending(true);
    setText('');
    stopTyping();
    const replyId = replyingTo?.id;
    setReplyingTo(null);
    try {
      const res = await chatApi.sendMessage(chatId, content, 'text', replyId);
      const msg = res.data.data;
      addMessage(chatId, msg);
      relayMessage(msg);
    } catch {
      setText(content);
    } finally {
      setSending(false);
    }
  };

  // ── File selection ───────────────────────────────────────────────────────────
  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = ''; // reset so same file can be re-selected

    if (file.type.startsWith('image/')) {
      const src = URL.createObjectURL(file);
      setMediaPreview({ src, file });
    } else {
      // Non-image (video) — upload immediately with no preview
      void handleMediaUploadAndSend(file);
    }
  };

  // ── Upload + send (called from preview confirm OR directly for video) ────────
  const handleMediaUploadAndSend = async (file: File, caption = '') => {
    setUploading(true);
    setMediaPreview(null);
    try {
      const uploadRes = await mediaApi.upload(file);
      const { url, mimeType } = uploadRes.data.data;
      const type = mimeType.startsWith('video/') ? 'video' : 'image';
      const replyId = replyingTo?.id;
      setReplyingTo(null);

      const res = await chatApi.sendMessage(chatId, caption, type, replyId, url);
      const msg = res.data.data;
      addMessage(chatId, msg);
      relayMessage(msg);
    } catch (err) {
      console.error('Media upload failed', err);
    } finally {
      setUploading(false);
    }
  };

  const getParticipantName = (senderId: string) => {
    if (senderId === currentUser?.id) return 'You';
    return chat?.participants.find((p) => p.userId === senderId)?.name ?? 'Unknown';
  };

  const isBusy = sending || uploading;

  return (
    <>
      {chat && isGroup && (
        <GroupInfoDrawer
          chat={chat}
          open={groupInfoOpen}
          onClose={() => setGroupInfoOpen(false)}
          onLeft={() => setActiveChat(null)}
        />
      )}

      {/* Hidden file input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,video/mp4,video/webm"
        className="hidden"
        onChange={handleFileSelect}
      />

      <div className="flex-1 flex flex-col h-full bg-[#efeae2]">
        {/* Header */}
        <div className="flex items-center gap-3 px-4 py-3 bg-[#f0f2f5] border-b border-[#e9edef]">
          <button onClick={() => setActiveChat(null)} className="md:hidden p-1 text-[#54656f]">
            <ArrowLeft size={20} />
          </button>

          <button
            onClick={() => isGroup && setGroupInfoOpen(true)}
            className={`w-10 h-10 rounded-full bg-[#dfe5e7] overflow-hidden flex-shrink-0 ${isGroup ? 'cursor-pointer hover:ring-2 hover:ring-[#25d366]' : 'cursor-default'}`}
          >
            {chatAvatar ? (
              <img src={chatAvatar} alt={chatName} className="w-full h-full object-cover" />
            ) : isGroup ? (
              <div className="w-full h-full flex items-center justify-center text-[#667781]"><Users size={20} /></div>
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#667781] font-medium">
                {chatName[0]?.toUpperCase()}
              </div>
            )}
          </button>

          <div
            className={`flex-1 ${isGroup ? 'cursor-pointer' : ''}`}
            onClick={() => isGroup && setGroupInfoOpen(true)}
          >
            <p className="text-sm font-medium text-[#111b21]">{chatName}</p>
            {subtitle && (
              <p className={`text-xs ${typingText ? 'text-[#25d366]' : 'text-[#667781]'}`}>
                {typingText ? (
                  <span className="flex items-center gap-1"><TypingDots />{subtitle}</span>
                ) : subtitle}
              </p>
            )}
          </div>

          <div className="flex items-center gap-1">
            {!isGroup && (
              <>
                <button className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f]"><Video size={20} /></button>
                <button className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f]"><Phone size={20} /></button>
              </>
            )}
            <button
              onClick={() => isGroup && setGroupInfoOpen(true)}
              className="p-2 rounded-full hover:bg-[#e9edef] text-[#54656f]"
            >
              <MoreVertical size={20} />
            </button>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto px-4 py-4 flex flex-col gap-1">
          {chatMessages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              showSenderName={isGroup}
              senderName={chat?.participants.find((p) => p.userId === msg.senderId)?.name ?? null}
              replyToSenderName={msg.replyTo ? getParticipantName(msg.replyTo.senderId) : undefined}
              onReply={() => setReplyingTo(msg)}
            />
          ))}

          {/* Typing bubble */}
          {typingText && (
            <div className="flex justify-start mb-1">
              <div className="bg-white rounded-lg rounded-tl-none shadow-sm px-3 py-2 flex items-center">
                <TypingDots />
              </div>
            </div>
          )}

          {/* Upload progress placeholder */}
          {uploading && (
            <div className="flex justify-end mb-1">
              <div className="bg-[#d9fdd3] rounded-lg rounded-tr-none shadow-sm px-3 py-2 flex items-center gap-2 max-w-[65%]">
                <ImageIcon size={18} className="text-[#667781] animate-pulse" />
                <span className="text-xs text-[#667781]">Uploading…</span>
              </div>
            </div>
          )}

          <div ref={messagesEndRef} />
        </div>

        {/* Image preview strip (before send) */}
        {mediaPreview && (
          <div className="bg-white border-t border-[#e9edef] px-4 py-3 flex items-end gap-3">
            <div className="relative flex-shrink-0">
              <img
                src={mediaPreview.src}
                alt="preview"
                className="w-20 h-20 object-cover rounded-lg"
              />
              <button
                onClick={() => setMediaPreview(null)}
                className="absolute -top-2 -right-2 w-5 h-5 bg-[#54656f] text-white rounded-full flex items-center justify-center"
              >
                <X size={11} />
              </button>
            </div>
            <div className="flex-1 flex items-center gap-2">
              <input
                type="text"
                placeholder="Add a caption…"
                value={text}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && void handleMediaUploadAndSend(mediaPreview.file, text.trim())}
                className="flex-1 bg-[#f0f2f5] rounded-full px-4 py-2 text-sm text-[#111b21] outline-none placeholder:text-[#667781]"
                autoFocus
              />
              <button
                onClick={() => void handleMediaUploadAndSend(mediaPreview.file, text.trim())}
                className="p-2.5 rounded-full bg-[#25d366] text-white hover:bg-[#20bc5a] transition-colors"
              >
                <Send size={20} />
              </button>
            </div>
          </div>
        )}

        {/* Reply preview bar */}
        {replyingTo && !mediaPreview && (
          <div className="flex items-center gap-3 px-4 py-2 bg-white border-t border-[#e9edef]">
            <div className="flex-1 border-l-4 border-[#25d366] pl-3 min-w-0">
              <p className="text-xs font-semibold text-[#25d366] truncate">
                {getParticipantName(replyingTo.senderId)}
              </p>
              <p className="text-xs text-[#667781] truncate">
                {replyingTo.type === 'image' ? '📷 Photo' : replyingTo.content}
              </p>
            </div>
            <button onClick={() => setReplyingTo(null)} className="flex-shrink-0 p-1 text-[#54656f] hover:text-[#111b21]">
              <X size={18} />
            </button>
          </div>
        )}

        {/* Text input (hidden when showing image preview) */}
        {!mediaPreview && (
          <div className="flex items-center gap-2 px-3 py-3 bg-[#f0f2f5]">
            <button className="p-2 rounded-full text-[#54656f] hover:bg-[#e9edef]"><Smile size={22} /></button>
            <button
              onClick={() => fileInputRef.current?.click()}
              disabled={isBusy}
              className="p-2 rounded-full text-[#54656f] hover:bg-[#e9edef] disabled:opacity-50"
            >
              <Paperclip size={22} />
            </button>
            <input
              type="text"
              placeholder="Type a message"
              value={text}
              onChange={(e) => handleTextChange(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !e.shiftKey && void handleSendText()}
              onBlur={stopTyping}
              className="flex-1 bg-white rounded-full px-4 py-2.5 text-sm text-[#111b21] outline-none placeholder:text-[#667781]"
            />
            {text.trim() ? (
              <button
                onClick={() => void handleSendText()}
                disabled={isBusy}
                className="p-2.5 rounded-full bg-[#25d366] text-white hover:bg-[#20bc5a] transition-colors disabled:opacity-60"
              >
                <Send size={20} />
              </button>
            ) : (
              <button
                disabled={isBusy}
                className="p-2.5 rounded-full bg-[#25d366] text-white hover:bg-[#20bc5a] transition-colors disabled:opacity-60"
              >
                <Mic size={20} />
              </button>
            )}
          </div>
        )}
      </div>
    </>
  );
}
