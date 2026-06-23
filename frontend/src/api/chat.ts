import apiClient from './client';
import type { Chat, Message } from '../types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

interface MessagesResponse {
  messages: Message[];
  cursor: string | null;
  hasMore: boolean;
}

export const chatApi = {
  getChats: () =>
    apiClient.get<ApiResponse<Chat[]>>('/chats'),

  getChat: (chatId: string) =>
    apiClient.get<ApiResponse<Chat>>(`/chats/${chatId}`),

  getMessages: (chatId: string, cursor?: string, limit = 20) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (cursor) params.set('cursor', cursor);
    return apiClient.get<{ success: boolean; data: Message[]; meta: { cursor: string | null; hasMore: boolean } }>(
      `/chats/${chatId}/messages?${params}`
    );
  },

  sendMessage: (chatId: string, content: string, type = 'text', replyTo?: string, mediaUrl?: string) =>
    apiClient.post<ApiResponse<Message>>(`/chats/${chatId}/messages`, {
      content,
      type,
      ...(replyTo ? { replyTo } : {}),
      ...(mediaUrl ? { mediaUrl } : {}),
    }),

  createDirectChat: (userId: string) =>
    apiClient.post<ApiResponse<Chat>>('/chats/direct', { userId }),

  markAsRead: (chatId: string) =>
    apiClient.post<ApiResponse<{ readMessageIds: string[] }>>(`/chats/${chatId}/read`),

  // ── Group ──────────────────────────────────────────────────────────────────
  createGroupChat: (name: string, memberIds: string[], description?: string) =>
    apiClient.post<ApiResponse<Chat>>('/chats/group', { name, memberIds, description }),

  updateGroupChat: (chatId: string, data: { name?: string; description?: string }) =>
    apiClient.patch<ApiResponse<Chat>>(`/chats/${chatId}/group`, data),

  addMembers: (chatId: string, memberIds: string[]) =>
    apiClient.post<ApiResponse<Chat>>(`/chats/${chatId}/members`, { memberIds }),

  removeMember: (chatId: string, userId: string) =>
    apiClient.delete<ApiResponse<{ message: string }>>(`/chats/${chatId}/members/${userId}`),
};
