import apiClient from './client';

export interface UploadResult {
  url: string;
  key: string;
  mimeType: string;
  size: number;
}

export const mediaApi = {
  upload: (file: File) => {
    const form = new FormData();
    form.append('file', file);
    return apiClient.post<{ success: boolean; data: UploadResult }>('/media/upload', form, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};
