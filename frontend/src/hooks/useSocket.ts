import { useEffect } from 'react';
import { getSocket, connectSocket, disconnectSocket } from '../socket/socket';
import { useChatStore } from '../store/chatStore';
import type { Message } from '../types';

export const useSocket = (authenticated: boolean, userId?: string | null) => {
  const {
    addMessage,
    updateChatLastMessage,
    incrementUnread,
    updateMessageStatus,
    updateMessagesStatus,
  } = useChatStore();

  useEffect(() => {
    if (!authenticated) return;

    connectSocket();
    const socket = getSocket();

    // ── Incoming message from another user ──────────────────────────────────
    socket.on('message:new', ({ message }: { message: Message }) => {
      // Deduplicate: if already in store (e.g. sent by self via REST), skip
      const existing = useChatStore.getState().messages[message.chatId] ?? [];
      if (existing.some((m) => m.id === message.id)) return;

      addMessage(message.chatId, message);
      updateChatLastMessage(message.chatId, message);

      const { activeChatId } = useChatStore.getState();
      if (message.chatId !== activeChatId) {
        incrementUnread(message.chatId);
      }

      // Send delivery receipt back to the sender
      if (message.senderId !== userId) {
        socket.emit('message:delivered', {
          messageId: message.id,
          chatId: message.chatId,
          senderId: message.senderId,
        });
      }
    });

    // ── Delivery / read status update for own sent messages ─────────────────
    socket.on(
      'message:status',
      ({ messageId, chatId, status }: { messageId: string; chatId: string; status: Message['status'] }) => {
        updateMessageStatus(chatId, messageId, status);
      },
    );

    // ── Bulk read — recipient opened the chat ────────────────────────────────
    socket.on(
      'message:read',
      ({
        chatId,
        messageIds,
      }: {
        chatId: string;
        readBy: string;
        readAt: string;
        messageIds: string[];
      }) => {
        if (messageIds?.length) {
          updateMessagesStatus(chatId, messageIds, 'read');
        }
      },
    );

    socket.on('typing:start', ({ chatId, userId: uid }: { chatId: string; userId: string }) => {
      useChatStore.getState().setTyping(chatId, uid, true);
    });

    socket.on('typing:stop', ({ chatId, userId: uid }: { chatId: string; userId: string }) => {
      useChatStore.getState().setTyping(chatId, uid, false);
    });

    // ── Presence ────────────────────────────────────────────────────────────
    socket.on('user:online', ({ userId: uid }: { userId: string }) => {
      useChatStore.getState().updateParticipantPresence(uid, true);
    });

    socket.on('user:offline', ({ userId: uid, lastSeen }: { userId: string; lastSeen?: string }) => {
      useChatStore.getState().updateParticipantPresence(uid, false, lastSeen);
    });

    return () => {
      socket.off('message:new');
      socket.off('message:status');
      socket.off('message:read');
      socket.off('typing:start');
      socket.off('typing:stop');
      socket.off('user:online');
      socket.off('user:offline');
      disconnectSocket();
    };
  }, [authenticated, userId]); // eslint-disable-line react-hooks/exhaustive-deps
};
