import apiClient from './client';
import type { Contact } from '../types';

interface ApiResponse<T> {
  success: boolean;
  data: T;
}

export const contactsApi = {
  getContacts: () =>
    apiClient.get<ApiResponse<Contact[]>>('/contacts'),

  addContact: (phoneNumber: string, nickname?: string) =>
    apiClient.post<ApiResponse<Contact>>('/contacts', { phoneNumber, nickname }),

  updateNickname: (userId: string, nickname: string | null) =>
    apiClient.patch<ApiResponse<Contact>>(`/contacts/${userId}`, { nickname }),

  removeContact: (userId: string) =>
    apiClient.delete(`/contacts/${userId}`),
};
