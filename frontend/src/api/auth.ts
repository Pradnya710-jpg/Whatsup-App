import apiClient from './client';

export interface SendOtpPayload {
  phoneNumber: string;
  countryCode: string;
}

export interface VerifyOtpPayload {
  phoneNumber: string;
  countryCode: string;
  code: string;
  deviceId: string;
  deviceName: string;
  deviceType: 'web';
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  isNewUser: boolean;
  user: {
    id: string;
    phoneNumber: string;
    name: string | null;
    isProfileComplete: boolean;
  };
}

export const authApi = {
  sendOtp: (data: SendOtpPayload) =>
    apiClient.post<{ success: boolean; data: { message: string } }>('/auth/request-otp', data),

  verifyOtp: (data: VerifyOtpPayload) =>
    apiClient.post<{ success: boolean; data: AuthTokens }>('/auth/verify-otp', data),

  refreshToken: (refreshToken: string) =>
    apiClient.post('/auth/refresh', { refreshToken }),

  logout: () =>
    apiClient.post('/auth/logout'),
};
