import { create } from 'zustand';
import type { Chat, Message, LastMessagePreview } from '../types';

interface ChatState {
  chats: Chat[];
  activeChatId: string | null;
  messages: Record<string, Message[]>;
  typingUsers: Record<string, string[]>;
  setChats: (chats: Chat[]) => void;
  setActiveChat: (chatId: string | null) => void;
  addMessage: (chatId: string, message: Message) => void;
  setMessages: (chatId: string, messages: Message[]) => void;
  updateChatLastMessage: (chatId: string, message: Message) => void;
  incrementUnread: (chatId: string) => void;
  resetUnread: (chatId: string) => void;
  updateMessageStatus: (chatId: string, messageId: string, status: Message['status']) => void;
  updateMessagesStatus: (chatId: string, messageIds: string[], status: Message['status']) => void;
  updateParticipantPresence: (userId: string, isOnline: boolean, lastSeen?: string) => void;
  setTyping: (chatId: string, userId: string, isTyping: boolean) => void;
}

function toPreview(msg: Message): LastMessagePreview {
  return {
    id: msg.id,
    content: msg.content,
    type: msg.type,
    senderId: msg.senderId,
    status: msg.status,
    createdAt: msg.createdAt,
  };
}

export const useChatStore = create<ChatState>((set) => ({
  chats: [],
  activeChatId: null,
  messages: {},
  typingUsers: {},

  setChats: (chats) => set({ chats }),

  setActiveChat: (chatId) => set({ activeChatId: chatId }),

  addMessage: (chatId, message) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: [...(s.messages[chatId] ?? []), message],
      },
    })),

  setMessages: (chatId, messages) =>
    set((s) => ({ messages: { ...s.messages, [chatId]: messages } })),

  updateChatLastMessage: (chatId, message) =>
    set((s) => ({
      chats: s.chats.map((c) =>
        c.id === chatId
          ? { ...c, lastMessage: toPreview(message), lastMessageAt: message.createdAt }
          : c
      ),
    })),

  incrementUnread: (chatId) =>
    set((s) => ({
      chats: s.chats.map((c) =>
        c.id === chatId ? { ...c, unreadCount: c.unreadCount + 1 } : c
      ),
    })),

  resetUnread: (chatId) =>
    set((s) => ({
      chats: s.chats.map((c) =>
        c.id === chatId ? { ...c, unreadCount: 0 } : c
      ),
    })),

  updateMessageStatus: (chatId, messageId, status) =>
    set((s) => ({
      messages: {
        ...s.messages,
        [chatId]: (s.messages[chatId] ?? []).map((m) =>
          m.id === messageId ? { ...m, status } : m
        ),
      },
    })),

  updateMessagesStatus: (chatId, messageIds, status) =>
    set((s) => {
      const ids = new Set(messageIds);
      return {
        messages: {
          ...s.messages,
          [chatId]: (s.messages[chatId] ?? []).map((m) =>
            ids.has(m.id) ? { ...m, status } : m
          ),
        },
      };
    }),

  updateParticipantPresence: (userId, isOnline, lastSeen) =>
    set((s) => ({
      chats: s.chats.map((c) => ({
        ...c,
        participants: c.participants.map((p) =>
          p.userId === userId
            ? { ...p, isOnline, ...(lastSeen !== undefined ? { lastSeen } : {}) }
            : p
        ),
      })),
    })),

  setTyping: (chatId, userId, isTyping) =>
    set((s) => {
      const current = s.typingUsers[chatId] ?? [];
      const updated = isTyping
        ? current.includes(userId) ? current : [...current, userId]
        : current.filter((id) => id !== userId);
      return { typingUsers: { ...s.typingUsers, [chatId]: updated } };
    }),
}));
