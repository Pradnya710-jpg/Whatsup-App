import apiClient from './client';
import type { User } from '../types';

interface ApiWrap<T> { success: boolean; data: T }

export const userApi = {
  getMe: () =>
    apiClient.get<ApiWrap<User>>('/users/me'),

  updateProfile: (data: { name?: string; bio?: string }) =>
    apiClient.patch<ApiWrap<User>>('/users/me', data),

  uploadAvatar: (file: File) => {
    const form = new FormData();
    form.append('avatar', file);
    return apiClient.post<ApiWrap<{ avatarUrl: string }>>('/users/me/avatar', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  deleteAvatar: () =>
    apiClient.delete('/users/me/avatar'),

  updatePrivacy: (data: {
    lastSeen?: 'everyone' | 'contacts' | 'nobody';
    profilePhoto?: 'everyone' | 'contacts' | 'nobody';
    about?: 'everyone' | 'contacts' | 'nobody';
    readReceipts?: boolean;
    groupAddPermission?: 'everyone' | 'contacts';
  }) =>
    apiClient.patch<ApiWrap<User>>('/users/me/privacy', data),

  getUserById: (id: string) =>
    apiClient.get(`/users/${id}`),
};
