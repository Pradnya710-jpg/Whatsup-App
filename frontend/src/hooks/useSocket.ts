import { useEffect } from 'react';
import { connectSocket, disconnectSocket } from '../socket/socket';
import { useChatStore } from '../store/chatStore';
import { chatApi } from '../api/chat';
import type { Message } from '../types';

export const useSocket = (authenticated: boolean, userId?: string | null) => {
  useEffect(() => {
    if (!authenticated) return;

    // Always create a fresh socket with the current token
    const socket = connectSocket();

    // ── Incoming message ────────────────────────────────────────────────────
    const onMessageNew = ({ message }: { message: Message }) => {
      const state = useChatStore.getState();

      // Deduplicate (sender already added via REST response)
      const existing = state.messages[message.chatId] ?? [];
      if (existing.some((m) => m.id === message.id)) return;

      // If chat isn't in the store yet (new conversation), fetch and add it
      if (!state.chats.some((c) => c.id === message.chatId)) {
        chatApi.getChat(message.chatId)
          .then((res) => {
            const { chats, setChats } = useChatStore.getState();
            if (!chats.some((c) => c.id === res.data.data.id)) {
              setChats([res.data.data, ...chats]);
            }
          })
          .catch(() => null);
      }

      state.addMessage(message.chatId, message);
      state.updateChatLastMessage(message.chatId, message);

      const { activeChatId } = useChatStore.getState();
      if (message.chatId !== activeChatId) {
        state.incrementUnread(message.chatId);
      }

      // Send delivery receipt
      if (message.senderId !== userId) {
        socket.emit('message:delivered', {
          messageId: message.id,
          chatId: message.chatId,
          senderId: message.senderId,
        });
      }
    };

    // ── Status updates ──────────────────────────────────────────────────────
    const onMessageStatus = ({
      messageId,
      chatId,
      status,
    }: { messageId: string; chatId: string; status: Message['status'] }) => {
      useChatStore.getState().updateMessageStatus(chatId, messageId, status);
    };

    const onMessageRead = ({
      chatId,
      messageIds,
    }: { chatId: string; readBy: string; readAt: string; messageIds: string[] }) => {
      if (messageIds?.length) {
        useChatStore.getState().updateMessagesStatus(chatId, messageIds, 'read');
      }
    };

    // ── Typing ──────────────────────────────────────────────────────────────
    const onTypingStart = ({ chatId, userId: uid }: { chatId: string; userId: string }) => {
      useChatStore.getState().setTyping(chatId, uid, true);
    };

    const onTypingStop = ({ chatId, userId: uid }: { chatId: string; userId: string }) => {
      useChatStore.getState().setTyping(chatId, uid, false);
    };

    // ── Presence ────────────────────────────────────────────────────────────
    const onUserOnline = ({ userId: uid }: { userId: string }) => {
      useChatStore.getState().updateParticipantPresence(uid, true);
    };

    const onUserOffline = ({ userId: uid, lastSeen }: { userId: string; lastSeen?: string }) => {
      useChatStore.getState().updateParticipantPresence(uid, false, lastSeen);
    };

    socket.on('message:new',    onMessageNew);
    socket.on('message:status', onMessageStatus);
    socket.on('message:read',   onMessageRead);
    socket.on('typing:start',   onTypingStart);
    socket.on('typing:stop',    onTypingStop);
    socket.on('user:online',    onUserOnline);
    socket.on('user:offline',   onUserOffline);

    return () => {
      // Remove only the handlers we added (not all handlers for the event)
      socket.off('message:new',    onMessageNew);
      socket.off('message:status', onMessageStatus);
      socket.off('message:read',   onMessageRead);
      socket.off('typing:start',   onTypingStart);
      socket.off('typing:stop',    onTypingStop);
      socket.off('user:online',    onUserOnline);
      socket.off('user:offline',   onUserOffline);
      disconnectSocket();
    };
  }, [authenticated, userId]); // eslint-disable-line react-hooks/exhaustive-deps
};
