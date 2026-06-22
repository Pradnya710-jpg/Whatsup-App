# Phase 03 — Module Breakdown

---

## Module Overview

```mermaid
graph TB
    AUTH[Auth Module]
    USER[User Module]
    CHAT[Chat Module]
    GROUP[Group Module]
    STATUS[Status Module]
    MEDIA[Media Module]
    NOTIF[Notification Module]
    PRES[Presence Module]
    REACT[Reaction Module]
    BLOCK[Block User Module]
    SEARCH[Search Module]
    ANALYTICS[Analytics Module]

    AUTH --> USER
    USER --> CHAT & GROUP & STATUS & BLOCK & SEARCH
    CHAT --> REACT & PRES & NOTIF & MEDIA
    GROUP --> CHAT & NOTIF
    STATUS --> MEDIA & NOTIF
    PRES --> NOTIF
    CHAT & GROUP & STATUS & PRES --> ANALYTICS
```

---

## Module 1: Auth Module

### Responsibilities
- Phone number + OTP registration flow
- JWT access token issuance (15-min expiry)
- Refresh token management (30-day expiry, rotation on use)
- Session revocation (single device / all devices)
- Multi-device session tracking
- OTP rate limiting and cooldown

### APIs
```
POST /auth/request-otp          Request OTP for phone
POST /auth/verify-otp           Verify OTP → issue token pair
POST /auth/refresh               Rotate refresh token
POST /auth/logout                Revoke current session
POST /auth/logout-all            Revoke all sessions
GET  /auth/sessions              List active sessions
DELETE /auth/sessions/:sessionId Revoke specific session
```

### Collections
- `users` (auth-related fields only at first)
- `refresh_tokens`
- `otp_codes`

### DTOs
- `RequestOtpDto` { phoneNumber, countryCode }
- `VerifyOtpDto` { phoneNumber, countryCode, code }
- `RefreshTokenDto` { refreshToken }
- `TokenPairResponseDto` { accessToken, refreshToken, expiresIn }
- `SessionResponseDto` { sessionId, deviceName, deviceType, ipAddress, lastUsedAt }

---

## Module 2: User Module

### Responsibilities
- User profile CRUD
- Avatar upload (delegates to Media Module)
- Contact list management
- Privacy settings (lastSeen, profilePhoto, about, readReceipts)
- User search by phone number or name
- Profile view (with privacy enforcement)

### APIs
```
GET    /users/me                  Own profile
PATCH  /users/me                  Update name, bio
PATCH  /users/me/avatar           Update avatar (mediaId)
GET    /users/:id                 Get user profile (privacy enforced)
GET    /users/search?q=           Search users by phone/name
GET    /users/contacts            Contact list
POST   /users/contacts            Add contact { phoneNumber, displayName }
PATCH  /users/contacts/:id        Update display name
DELETE /users/contacts/:id        Remove contact
PATCH  /users/settings/privacy    Update privacy settings
GET    /users/settings/privacy    Get privacy settings
```

### Collections
- `users`
- `contacts`

### DTOs
- `UpdateProfileDto` { name?, bio? }
- `UpdateAvatarDto` { mediaId }
- `AddContactDto` { phoneNumber, countryCode, displayName }
- `PrivacySettingsDto` { lastSeen, profilePhoto, about, readReceipts, groupAddPermission }
- `UserProfileResponseDto` { id, name, bio, avatarUrl, isOnline, lastSeen }

---

## Module 3: Chat Module

### Responsibilities
- Create conversations (direct only; group conversations created by Group Module)
- Send messages (all types)
- Paginated message history
- Message delivery tracking
- Seen receipt tracking
- Delete for me / delete for everyone
- Reply and forward messages

### APIs
```
GET    /conversations                       List all conversations (paginated)
GET    /conversations/:id                   Get single conversation
POST   /conversations/direct               Start/get direct conversation { userId }
GET    /conversations/:id/messages         Message history (cursor-based pagination)
POST   /messages                           Send message
PATCH  /messages/:id/seen                  Mark as seen
DELETE /messages/:id                       Delete message { deleteFor: 'me'|'everyone' }
POST   /messages/:id/forward               Forward { conversationIds: [] }
GET    /messages/starred                   Get starred messages
PATCH  /messages/:id/star                  Star/unstar message
```

### Collections
- `conversations`
- `messages`

### DTOs
- `SendMessageDto` { conversationId, type, content?, mediaId?, replyToId? }
- `MessageResponseDto` { id, senderId, type, content, mediaUrl, replyTo, status, createdAt }
- `ConversationResponseDto` { id, type, participant/group, lastMessage, unreadCount }
- `ForwardMessageDto` { conversationIds: string[] }
- `PaginationDto` { cursor?, limit }

---

## Module 4: Group Module

### Responsibilities
- Group CRUD
- Member management (add, remove, leave)
- Admin promotion/demotion
- Group settings (who can message, add members, edit info)
- Group invite links
- Group conversation creation (triggers Chat Module)

### APIs
```
POST   /groups                              Create group { name, memberIds[], description? }
GET    /groups/:id                          Get group info
PATCH  /groups/:id                          Update name, description, icon
DELETE /groups/:id                          Delete group (super admin only)
GET    /groups/:id/members                  List members
POST   /groups/:id/members                  Add members { userIds[] }
DELETE /groups/:id/members/:userId          Remove member
PATCH  /groups/:id/members/:userId/role     Change role { role: 'admin'|'member' }
POST   /groups/:id/leave                    Leave group
GET    /groups/:id/invite-link             Get invite link
POST   /groups/:id/invite-link/reset       Reset invite link
POST   /groups/join/:inviteCode             Join via invite link
PATCH  /groups/:id/settings                Update group settings
```

### Collections
- `groups`
- `group_members`

### DTOs
- `CreateGroupDto` { name, memberIds, description?, iconMediaId? }
- `UpdateGroupDto` { name?, description?, iconMediaId? }
- `GroupSettingsDto` { whoCanSendMessages, whoCanAddMembers, whoCanEditInfo }
- `GroupResponseDto` { id, name, description, iconUrl, memberCount, role, createdAt }
- `GroupMemberDto` { userId, name, avatarUrl, role, joinedAt }

---

## Module 5: Presence Module

### Responsibilities
- Track and broadcast online/offline status
- Maintain typing indicators per conversation
- Store last seen timestamp
- Respect privacy settings before broadcasting
- Handle multi-device presence (online if ANY device connected)

### WebSocket Events
```
CLIENT → SERVER
  presence:subscribe    { userIds[] }       Subscribe to presence updates
  presence:unsubscribe  { userIds[] }
  typing:start          { conversationId }
  typing:stop           { conversationId }

SERVER → CLIENT
  presence:update       { userId, isOnline, lastSeen }
  typing:update         { conversationId, userId, isTyping }
```

### REST APIs
```
GET /presence/:userId        Get current presence { isOnline, lastSeen }
GET /presence/bulk           Bulk presence { userIds[] }
```

### Redis Keys
```
online:{userId}              → "1"                TTL: 30s (heartbeat renews)
lastSeen:{userId}            → ISO timestamp       Persistent
typing:{conversationId}:{userId} → "1"           TTL: 5s (auto-clear)
presence:contacts:{userId}   → Set of contactIds  TTL: 5min
```

---

## Module 6: Status Module

### Responsibilities
- Create status (text/image/video)
- Serve status feed respecting privacy settings and block lists
- Record and return viewer list
- Auto-expire after 24 hours (MongoDB TTL index)
- Manual delete

### APIs
```
POST   /status                   Create status
GET    /status/feed              Get viewable statuses from contacts
GET    /status/mine              Own statuses (with viewer counts)
GET    /status/:id               Single status
DELETE /status/:id               Delete status
GET    /status/:id/viewers       Viewer list (paginated)
```

### Collections
- `statuses`
- `status_views`

### DTOs
- `CreateStatusDto` { type, content?, mediaId?, backgroundColor?, fontStyle?, privacy, selectedContacts?, excludedContacts? }
- `StatusResponseDto` { id, userId, type, content, mediaUrl, viewCount, expiresAt, createdAt }
- `StatusViewerDto` { userId, name, avatarUrl, viewedAt }

---

## Module 7: Media Module

### Responsibilities
- Generate presigned S3 upload URLs
- Validate file type and size limits
- Confirm upload and store metadata
- Generate thumbnail URLs for images/videos
- Serve CDN URLs for media access
- Clean up orphaned media (not referenced after 24hrs)

### APIs
```
POST   /media/presign            Get presigned upload URL { mimeType, size, purpose }
POST   /media/confirm            Confirm upload complete { s3Key }
GET    /media/:id                Get media metadata + CDN URL
DELETE /media/:id                Delete media (own only)
```

### Collections
- `media_files`

### DTOs
- `PresignRequestDto` { mimeType, sizeBytes, purpose: 'avatar'|'message'|'status' }
- `PresignResponseDto` { uploadUrl, s3Key, expiresIn }
- `ConfirmUploadDto` { s3Key }
- `MediaResponseDto` { id, cdnUrl, thumbnailUrl, mimeType, sizeBytes, width?, height?, duration? }

### File Size Limits
| Type | Limit |
|------|-------|
| Avatar | 5 MB |
| Image (message) | 16 MB |
| Video (message) | 64 MB |
| Audio (voice note) | 16 MB |
| Document | 100 MB |
| Status image | 16 MB |
| Status video | 32 MB |

---

## Module 8: Notification Module

### Responsibilities
- Consume Kafka `notifications` topic
- Send FCM (Android/Web) and APNs (iOS) push notifications
- Manage device tokens (register, deactivate stale)
- Respect per-conversation mute settings
- Retry failed notifications with exponential backoff
- Log notification delivery

### APIs
```
POST   /notifications/device-token       Register device token { token, platform, deviceId }
DELETE /notifications/device-token/:id   Remove device token
GET    /notifications/preferences        Get notification preferences
PATCH  /notifications/preferences        Update preferences
PATCH  /notifications/mute/:conversationId   Mute conversation { until? }
```

### Collections
- `device_tokens`
- `notification_logs`
- `notification_preferences`

### Kafka Consumer
- Topic: `notifications`
- Consumer Group: `notification-service`
- Events: `message.received`, `group.message.received`, `status.posted`, `reaction.added`

---

## Module 9: Reaction Module

### Responsibilities
- Add emoji reaction to a message
- Remove own reaction
- Aggregate reaction counts per emoji
- Broadcast reaction changes via WebSocket
- One reaction per user per message (update if already reacted)

### APIs
```
POST   /messages/:id/reactions           Add/update reaction { emoji }
DELETE /messages/:id/reactions           Remove own reaction
GET    /messages/:id/reactions           Get reactions with user details
GET    /messages/:id/reactions/:emoji    Get users who reacted with specific emoji
```

### Collections
- `reactions`

### DTOs
- `AddReactionDto` { emoji }
- `ReactionSummaryDto` { emoji, count, users: [], userReacted: boolean }

---

## Module 10: Block User Module

### Responsibilities
- Block a user (prevent messages, hide presence, hide status)
- Unblock a user
- List blocked users
- Enforce block across Chat, Presence, Status modules

### APIs
```
POST   /block/:userId            Block user
DELETE /block/:userId            Unblock user
GET    /block                    List blocked users
GET    /block/:userId            Check if user is blocked
```

### Collections
- `blocked_users`

### DTOs
- `BlockedUserResponseDto` { userId, name, avatarUrl, blockedAt }

### Cross-Module Enforcement
- **Chat**: Block check before message delivery
- **Presence**: Blocked user's presence not shared
- **Status**: Blocked user cannot see your statuses (acts like "exclude")
- **Search**: Blocked users hidden from search results

---

## Module 11: Search Module

### Responsibilities
- Search messages within a conversation (full-text)
- Search users by name or phone number
- Search groups by name
- Results ranked by relevance and recency

### APIs
```
GET /search/messages?q=&conversationId=   Search messages
GET /search/users?q=                      Search users
GET /search/groups?q=                     Search groups
```

### Strategy
- MongoDB text indexes on `messages.content`, `users.name`, `groups.name`
- Future: Elasticsearch for advanced full-text search

---

## Module 12: Analytics Module

### Responsibilities
- Consume events from Kafka `analytics-events` topic
- Aggregate DAU, MAU, message volume, media upload stats
- Store aggregates in MongoDB time-series collections
- Expose internal dashboard APIs

### APIs (Internal / Admin only)
```
GET /analytics/dau?date=         Daily active users
GET /analytics/messages?from=&to= Message volume
GET /analytics/media             Media upload stats
```

### Kafka Consumer
- Topic: `analytics-events`
- Events: `user.active`, `message.sent`, `media.uploaded`, `status.created`, `group.created`
