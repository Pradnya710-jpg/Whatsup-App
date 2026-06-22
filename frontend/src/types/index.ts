export interface PrivacySettings {
  lastSeen: 'everyone' | 'contacts' | 'nobody';
  profilePhoto: 'everyone' | 'contacts' | 'nobody';
  about: 'everyone' | 'contacts' | 'nobody';
  readReceipts: boolean;
  groupAddPermission: 'everyone' | 'contacts';
}

export interface User {
  id: string;
  phoneNumber: string;
  countryCode: string;
  name: string | null;
  bio: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  lastSeen: string | null;
  isProfileComplete: boolean;
  accountStatus: string;
  privacySettings: PrivacySettings;
  createdAt: string;
}

export interface ChatParticipant {
  userId: string;
  role: string;
  name: string | null;
  avatarUrl: string | null;
  isOnline: boolean;
  lastSeen?: string | null;
}

export interface LastMessagePreview {
  id: string;
  content: string;
  type: string;
  senderId: string;
  status: string;
  createdAt: string;
}

export interface ReplyPreview {
  id: string;
  content: string;
  senderId: string;
}

export interface Message {
  id: string;
  chatId: string;
  senderId: string;
  content: string;
  type: 'text' | 'image' | 'video' | 'audio' | 'document';
  mediaUrl?: string | null;
  status: 'sent' | 'delivered' | 'read';
  isEdited: boolean;
  editedAt?: string | null;
  replyTo?: ReplyPreview | null;
  createdAt: string;
}

export interface Chat {
  id: string;
  type: 'direct' | 'group';
  name?: string | null;
  avatarUrl?: string | null;
  participants: ChatParticipant[];
  lastMessage?: LastMessagePreview | null;
  unreadCount: number;
  lastMessageAt?: string | null;
  createdAt: string;
}

export interface Contact {
  id: string;
  userId: string;
  phoneNumber: string;
  nickname: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  bio: string | null;
  isOnline: boolean;
  lastSeen: string | null;
  isProfileComplete: boolean;
  savedAt: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}
