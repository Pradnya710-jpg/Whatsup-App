# Phase 05 — API Design

> **Convention:** All responses wrap in `{ success, data, error?, meta? }`.
> All endpoints require `Authorization: Bearer <accessToken>` unless marked public.
> Validation errors return HTTP 422 with field-level messages.

---

## Global Response Envelope

```json
// Success
{
  "success": true,
  "data": { ... },
  "meta": { "page": 1, "limit": 20, "total": 150, "cursor": "..." }
}

// Error
{
  "success": false,
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "Validation failed",
    "details": [{ "field": "phoneNumber", "message": "Invalid E.164 format" }]
  }
}
```

---

## Error Codes

| HTTP | Code | Meaning |
|------|------|---------|
| 400 | BAD_REQUEST | Malformed request |
| 401 | UNAUTHORIZED | Missing or invalid token |
| 403 | FORBIDDEN | Authenticated but not allowed |
| 404 | NOT_FOUND | Resource not found |
| 409 | CONFLICT | Duplicate resource |
| 422 | VALIDATION_ERROR | Validation failed |
| 429 | RATE_LIMIT_EXCEEDED | Too many requests |
| 500 | INTERNAL_ERROR | Server error |

---

## Auth APIs

### POST /auth/request-otp
**Public** · Send OTP to phone number.

**Request:**
```json
{
  "phoneNumber": "+919876543210",
  "countryCode": "+91"
}
```

**Validation:**
- `phoneNumber` required, E.164 format (`+` + 7–15 digits)
- `countryCode` required, valid country dial code
- Rate limit: 1 OTP per phone per 60 seconds; 5 per hour

**Response 200:**
```json
{
  "success": true,
  "data": {
    "message": "OTP sent successfully",
    "expiresIn": 300,
    "retryAfter": 60
  }
}
```

---

### POST /auth/verify-otp
**Public** · Verify OTP and issue token pair.

**Request:**
```json
{
  "phoneNumber": "+919876543210",
  "countryCode": "+91",
  "code": "123456",
  "deviceId": "uuid-v4",
  "deviceName": "iPhone 14 Pro",
  "deviceType": "ios"
}
```

**Validation:**
- `code` required, 6-digit numeric string
- `deviceId` required, UUID v4 format
- `deviceType` enum: `ios | android | web | desktop`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJ...",
    "refreshToken": "eyJ...",
    "expiresIn": 900,
    "isNewUser": true,
    "user": {
      "id": "64abc...",
      "phoneNumber": "+919876543210",
      "name": null,
      "isProfileComplete": false
    }
  }
}
```

**Response 401 (invalid/expired OTP):**
```json
{
  "success": false,
  "error": { "code": "OTP_INVALID", "message": "Invalid or expired OTP", "attemptsRemaining": 2 }
}
```

---

### POST /auth/refresh
**Public (uses refreshToken)** · Rotate refresh token.

**Request:**
```json
{ "refreshToken": "eyJ..." }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "accessToken": "eyJ...",
    "refreshToken": "eyJ...",
    "expiresIn": 900
  }
}
```

---

### POST /auth/logout
Revoke current session.

**Response 200:**
```json
{ "success": true, "data": { "message": "Logged out successfully" } }
```

---

### POST /auth/logout-all
Revoke all sessions across all devices.

**Response 200:**
```json
{ "success": true, "data": { "message": "All sessions revoked", "sessionsRevoked": 3 } }
```

---

### GET /auth/sessions
List all active sessions.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "sessionId": "64abc...",
      "deviceName": "iPhone 14 Pro",
      "deviceType": "ios",
      "ipAddress": "192.168.1.1",
      "lastUsedAt": "2024-01-15T10:30:00Z",
      "isCurrent": true
    }
  ]
}
```

---

### DELETE /auth/sessions/:sessionId
Revoke a specific session.

**Response 200:**
```json
{ "success": true, "data": { "message": "Session revoked" } }
```

---

## User APIs

### GET /users/me
Get own profile.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "phoneNumber": "+919876543210",
    "name": "John Doe",
    "bio": "Hey there!",
    "avatarUrl": "https://cdn.example.com/avatars/abc.jpg",
    "isOnline": true,
    "lastSeen": "2024-01-15T10:30:00Z",
    "isVerified": true,
    "createdAt": "2024-01-01T00:00:00Z"
  }
}
```

---

### PATCH /users/me
Update profile.

**Request:**
```json
{
  "name": "John Doe",
  "bio": "Hey there! I am using WhatsApp."
}
```

**Validation:**
- `name` optional, 1–25 characters, no special chars
- `bio` optional, max 139 characters

**Response 200:** Updated user object.

---

### PATCH /users/me/avatar
Update avatar.

**Request:**
```json
{ "mediaId": "64abc..." }
```

**Validation:**
- `mediaId` must reference an uploaded `avatar` purpose media owned by the user

---

### GET /users/:id
Get another user's profile (privacy enforced).

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "name": "Jane Doe",
    "bio": "Available",
    "avatarUrl": "https://cdn.example.com/...",
    "isOnline": null,         // null if privacy hides it
    "lastSeen": null,
    "isContact": true,
    "isBlocked": false
  }
}
```

---

### GET /users/search
Search users by name or phone.

**Query:** `?q=john&limit=20`

**Validation:**
- `q` required, min 2 chars
- `limit` max 50, default 20

**Response 200:**
```json
{
  "success": true,
  "data": [
    { "id": "...", "name": "John", "avatarUrl": "...", "phoneNumber": "+91..." }
  ]
}
```

---

### GET /users/contacts
Get contact list.

**Query:** `?page=1&limit=50`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "contactId": "64abc...",
      "displayName": "Mom",
      "name": "Mary Doe",
      "avatarUrl": "...",
      "isOnline": true,
      "phoneNumber": "+91..."
    }
  ],
  "meta": { "total": 120, "page": 1, "limit": 50 }
}
```

---

### POST /users/contacts
Add a contact.

**Request:**
```json
{
  "phoneNumber": "+919876543210",
  "countryCode": "+91",
  "displayName": "Mom"
}
```

**Validation:**
- `phoneNumber` required, E.164
- `displayName` optional, max 25 chars
- Cannot add yourself
- Cannot add already-existing contact (409)

---

### DELETE /users/contacts/:id
Remove contact.

**Response 200:**
```json
{ "success": true, "data": { "message": "Contact removed" } }
```

---

### GET /users/settings/privacy
Get privacy settings.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "lastSeen": "contacts",
    "profilePhoto": "everyone",
    "about": "everyone",
    "status": "contacts",
    "readReceipts": true,
    "groupAddPermission": "everyone"
  }
}
```

---

### PATCH /users/settings/privacy
Update privacy settings.

**Request:**
```json
{
  "lastSeen": "nobody",
  "readReceipts": false
}
```

**Validation:**
- `lastSeen` enum: `everyone | contacts | nobody`
- `profilePhoto` enum: `everyone | contacts | nobody`
- `status` enum: `everyone | contacts | selected | excluded`
- `readReceipts` boolean
- `groupAddPermission` enum: `everyone | contacts`

---

## Chat APIs

### GET /conversations
List conversations (sorted by last activity).

**Query:** `?cursor=<lastActivityAt>&limit=20`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "64abc...",
      "type": "direct",
      "participant": {
        "id": "...", "name": "Jane", "avatarUrl": "...", "isOnline": true
      },
      "lastMessage": {
        "id": "...", "type": "text", "content": "Hey!", "senderId": "...",
        "createdAt": "2024-01-15T10:30:00Z", "status": "seen"
      },
      "unreadCount": 3,
      "lastActivityAt": "2024-01-15T10:30:00Z"
    }
  ],
  "meta": { "cursor": "2024-01-15T10:30:00Z", "hasMore": true }
}
```

---

### POST /conversations/direct
Start or retrieve a direct conversation.

**Request:**
```json
{ "userId": "64abc..." }
```

**Response 200:** Full conversation object. Creates one if it doesn't exist.

---

### GET /conversations/:id/messages
Get paginated message history.

**Query:** `?cursor=<messageId>&direction=before&limit=30`

**Validation:**
- User must be a participant
- `limit` max 100, default 30
- `direction` enum: `before | after`, default `before`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "64abc...",
      "conversationId": "...",
      "senderId": "...",
      "senderName": "Jane",
      "senderAvatarUrl": "...",
      "type": "text",
      "content": "Hello!",
      "mediaUrl": null,
      "replyTo": null,
      "reactions": [{ "emoji": "❤️", "count": 2, "userReacted": false }],
      "status": "seen",
      "isDeleted": false,
      "createdAt": "2024-01-15T10:30:00Z"
    }
  ],
  "meta": { "cursor": "64abc...", "hasMore": true }
}
```

---

### POST /messages
Send a message.

**Request:**
```json
{
  "conversationId": "64abc...",
  "type": "text",
  "content": "Hello!",
  "mediaId": null,
  "replyToId": null
}
```

**Validation:**
- `conversationId` required, user must be participant
- `type` enum: `text | image | video | audio | document | location | sticker`
- `content` required for `text` type, max 4096 chars
- `mediaId` required for `image | video | audio | document`
- Cannot send to blocked user
- Rate limit: 100 messages/minute

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "conversationId": "...",
    "senderId": "...",
    "type": "text",
    "content": "Hello!",
    "status": "sent",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

---

### PATCH /messages/:id/seen
Mark a message (and all before it) as seen.

**Request:**
```json
{ "conversationId": "64abc..." }
```

**Response 200:**
```json
{ "success": true, "data": { "markedCount": 5 } }
```

---

### DELETE /messages/:id
Delete a message.

**Request:**
```json
{ "deleteFor": "me" }
```

**Validation:**
- `deleteFor` enum: `me | everyone`
- `everyone` only allowed within 60 minutes of send time
- `everyone` only allowed by original sender

**Response 200:**
```json
{ "success": true, "data": { "message": "Message deleted" } }
```

---

### POST /messages/:id/forward
Forward a message to multiple conversations.

**Request:**
```json
{ "conversationIds": ["64abc...", "64def..."] }
```

**Validation:**
- `conversationIds` min 1, max 5 conversations at once
- User must be participant in all target conversations

---

### GET /messages/starred
Get starred messages.

**Query:** `?conversationId=<optional>&cursor=&limit=20`

**Response 200:** Array of message objects with `isStarred: true`.

---

## Group APIs

### POST /groups
Create a group.

**Request:**
```json
{
  "name": "Team Alpha",
  "memberIds": ["64abc...", "64def..."],
  "description": "Our project team",
  "iconMediaId": null
}
```

**Validation:**
- `name` required, 1–100 chars
- `memberIds` min 1, max 1023 (creator + 1023 = 1024 total)
- `description` optional, max 500 chars
- `iconMediaId` optional, must be own uploaded media

**Response 201:** Full group object.

---

### GET /groups/:id
Get group info.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "name": "Team Alpha",
    "description": "Our project team",
    "iconUrl": "...",
    "memberCount": 15,
    "myRole": "admin",
    "conversationId": "64abc...",
    "settings": {
      "whoCanSendMessages": "everyone",
      "whoCanAddMembers": "admins",
      "whoCanEditInfo": "admins"
    },
    "createdBy": { "id": "...", "name": "John" },
    "createdAt": "2024-01-01T00:00:00Z"
  }
}
```

---

### PATCH /groups/:id
Update group info (admin only).

**Request:**
```json
{
  "name": "Team Alpha v2",
  "description": "Updated description",
  "iconMediaId": "64abc..."
}
```

---

### GET /groups/:id/members
List group members.

**Query:** `?page=1&limit=50&role=admin`

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "userId": "64abc...", "name": "Jane",
      "avatarUrl": "...", "role": "admin",
      "addedBy": { "id": "...", "name": "John" },
      "joinedAt": "2024-01-01T00:00:00Z"
    }
  ]
}
```

---

### POST /groups/:id/members
Add members (admin only).

**Request:**
```json
{ "userIds": ["64abc...", "64def..."] }
```

**Validation:**
- Caller must be admin
- Cannot exceed 1024 members
- Cannot add blocked users

---

### DELETE /groups/:id/members/:userId
Remove a member.

**Validation:**
- Caller must be admin or superadmin
- Cannot remove the superadmin
- Can remove self (treated as leave)

---

### PATCH /groups/:id/members/:userId/role
Change member role.

**Request:**
```json
{ "role": "admin" }
```

**Validation:**
- Caller must be superadmin to promote to admin
- `role` enum: `member | admin`

---

### POST /groups/:id/leave
Leave a group.

**Response 200:**
```json
{ "success": true, "data": { "message": "Left group successfully" } }
```

**Note:** If the superadmin leaves, ownership is transferred to the oldest admin; if no admins, to the oldest member.

---

### GET /groups/:id/invite-link
Get invite link.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "inviteCode": "abc123xyz",
    "inviteUrl": "https://app.example.com/join/abc123xyz",
    "expiresAt": null
  }
}
```

---

### POST /groups/:id/invite-link/reset
Reset invite link (admin only).

---

### POST /groups/join/:inviteCode
Join via invite link.

**Response 200:** Group object with joined member info.

---

### PATCH /groups/:id/settings
Update group settings (admin only).

**Request:**
```json
{
  "whoCanSendMessages": "admins",
  "whoCanAddMembers": "admins",
  "whoCanEditInfo": "admins"
}
```

---

## Status APIs

### POST /status
Create a status.

**Request:**
```json
{
  "type": "text",
  "content": "Good morning! ☀️",
  "backgroundColor": "#128C7E",
  "fontStyle": "bold",
  "privacy": "contacts",
  "excludedContacts": ["64abc..."]
}
```

**Validation:**
- `type` enum: `text | image | video`
- `content` required for `text`, max 700 chars
- `mediaId` required for `image | video`
- `privacy` enum: `everyone | contacts | selected | excluded`
- `selectedContacts` required if `privacy = selected`
- `excludedContacts` required if `privacy = excluded`

**Response 201:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "type": "text",
    "content": "Good morning! ☀️",
    "backgroundColor": "#128C7E",
    "viewCount": 0,
    "expiresAt": "2024-01-16T10:30:00Z",
    "createdAt": "2024-01-15T10:30:00Z"
  }
}
```

---

### GET /status/feed
Get status feed from contacts.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "userId": "64abc...",
      "userName": "Jane",
      "avatarUrl": "...",
      "statuses": [
        {
          "id": "...", "type": "image", "mediaUrl": "...",
          "viewedByMe": false, "expiresAt": "2024-01-16T10:30:00Z"
        }
      ],
      "hasUnviewed": true
    }
  ]
}
```

---

### GET /status/mine
Get own statuses with viewer counts.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "id": "...", "type": "text", "content": "...",
      "viewCount": 12, "expiresAt": "..."
    }
  ]
}
```

---

### GET /status/:id/viewers
Get viewer list for a status.

**Query:** `?cursor=&limit=30`

**Response 200:**
```json
{
  "success": true,
  "data": [
    { "userId": "...", "name": "Bob", "avatarUrl": "...", "viewedAt": "..." }
  ]
}
```

---

### DELETE /status/:id
Delete status.

**Response 200:**
```json
{ "success": true, "data": { "message": "Status deleted" } }
```

---

## Media APIs

### POST /media/presign
Request a presigned upload URL.

**Request:**
```json
{
  "mimeType": "image/jpeg",
  "sizeBytes": 2048576,
  "purpose": "message"
}
```

**Validation:**
- `mimeType` allowlist: see Media Module size table
- `sizeBytes` must not exceed limit for the purpose
- `purpose` enum: `avatar | message | status`

**Response 200:**
```json
{
  "success": true,
  "data": {
    "uploadUrl": "https://s3.amazonaws.com/bucket/key?X-Amz-...",
    "s3Key": "uploads/user-id/uuid.jpg",
    "mediaId": "64abc...",
    "expiresIn": 900
  }
}
```

---

### POST /media/confirm
Confirm upload is complete.

**Request:**
```json
{ "mediaId": "64abc..." }
```

**Response 200:**
```json
{
  "success": true,
  "data": {
    "id": "64abc...",
    "cdnUrl": "https://cdn.example.com/uploads/user-id/uuid.jpg",
    "thumbnailUrl": "https://cdn.example.com/thumbs/uuid_thumb.jpg",
    "mimeType": "image/jpeg",
    "sizeBytes": 2048576,
    "width": 1920,
    "height": 1080
  }
}
```

---

### GET /media/:id
Get media metadata.

**Response 200:** Media object with CDN URLs.

---

## Reaction APIs

### POST /messages/:id/reactions
Add or update a reaction.

**Request:**
```json
{ "emoji": "❤️" }
```

**Validation:**
- `emoji` must be a valid unicode emoji, max 2 chars
- Only one reaction per user per message (updates if exists)

**Response 201:**
```json
{
  "success": true,
  "data": { "messageId": "...", "emoji": "❤️", "createdAt": "..." }
}
```

---

### DELETE /messages/:id/reactions
Remove own reaction.

**Response 200:**
```json
{ "success": true, "data": { "message": "Reaction removed" } }
```

---

### GET /messages/:id/reactions
Get all reactions with user info.

**Response 200:**
```json
{
  "success": true,
  "data": [
    {
      "emoji": "❤️",
      "count": 5,
      "userReacted": true,
      "users": [
        { "userId": "...", "name": "Jane", "avatarUrl": "..." }
      ]
    }
  ]
}
```

---

## Block User APIs

### POST /block/:userId
Block a user.

**Response 201:**
```json
{ "success": true, "data": { "message": "User blocked" } }
```

---

### DELETE /block/:userId
Unblock a user.

**Response 200:**
```json
{ "success": true, "data": { "message": "User unblocked" } }
```

---

### GET /block
List blocked users.

**Response 200:**
```json
{
  "success": true,
  "data": [
    { "userId": "...", "name": "...", "avatarUrl": "...", "blockedAt": "..." }
  ]
}
```

---

## Notification APIs

### POST /notifications/device-token
Register device token.

**Request:**
```json
{
  "token": "fcm-or-apns-token",
  "platform": "android",
  "deviceId": "uuid-v4"
}
```

---

### DELETE /notifications/device-token/:id
Remove device token.

---

### PATCH /notifications/mute/:conversationId
Mute a conversation.

**Request:**
```json
{ "until": "2024-01-16T10:30:00Z" }
```

**Validation:**
- `until` optional; if null, muted indefinitely

---

## Presence APIs (REST complement)

### GET /presence/:userId
Get presence info for one user.

**Response 200:**
```json
{
  "success": true,
  "data": {
    "userId": "...",
    "isOnline": true,
    "lastSeen": null
  }
}
```

---

### POST /presence/bulk
Bulk presence query.

**Request:**
```json
{ "userIds": ["64abc...", "64def..."] }
```

**Validation:**
- `userIds` max 100 ids per request

**Response 200:**
```json
{
  "success": true,
  "data": [
    { "userId": "...", "isOnline": false, "lastSeen": "2024-01-15T10:00:00Z" }
  ]
}
```

---

## Search APIs

### GET /search/messages
Search messages within a conversation.

**Query:** `?q=hello&conversationId=64abc...&limit=20`

**Validation:**
- `q` required, min 2 chars
- `conversationId` optional (search all if omitted)

---

### GET /search/users
Search users.

**Query:** `?q=john&limit=20`

---

### GET /search/groups
Search groups.

**Query:** `?q=team&limit=20`
