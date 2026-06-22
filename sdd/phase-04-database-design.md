# Phase 04 — Database Design

---

## Collections Overview

| Collection | Primary Key | Approx Size | Hot / Cold |
|------------|-------------|-------------|------------|
| users | _id | 1 doc/user | Warm |
| refresh_tokens | _id | N per user | Hot |
| otp_codes | _id | TTL (5 min) | Hot |
| contacts | _id | N per user | Warm |
| blocked_users | _id | Sparse | Warm |
| conversations | _id | 1 per pair / group | Hot |
| messages | _id | ~50/day/user | Hot |
| reactions | _id | Sparse | Warm |
| groups | _id | 1 per group | Warm |
| group_members | _id | N per group | Warm |
| statuses | _id | TTL (24 hr) | Hot |
| status_views | _id | N per status | Hot |
| media_files | _id | 1 per upload | Warm |
| device_tokens | _id | Up to 4/user | Hot |
| notification_logs | _id | High volume | Cold |

---

## Schema Definitions

### users

```json
{
  "_id": "ObjectId",
  "phoneNumber": "string",         // E.164 format +1234567890
  "countryCode": "string",         // +1, +91 etc
  "name": "string",
  "bio": "string",                 // max 139 chars
  "avatarUrl": "string",           // CDN URL
  "avatarKey": "string",           // S3 key
  "isVerified": "boolean",
  "accountStatus": "active | suspended | deleted",
  "privacySettings": {
    "lastSeen": "everyone | contacts | nobody",
    "profilePhoto": "everyone | contacts | nobody",
    "about": "everyone | contacts | nobody",
    "status": "everyone | contacts | selected | excluded",
    "readReceipts": "boolean",
    "groupAddPermission": "everyone | contacts"
  },
  "lastSeen": "Date",
  "isOnline": "boolean",
  "createdAt": "Date",
  "updatedAt": "Date",
  "deletedAt": "Date | null"        // soft delete for GDPR
}
```

**Indexes:**
```js
{ phoneNumber: 1 }                           // UNIQUE
{ isOnline: 1, lastSeen: -1 }               // Presence queries
{ name: "text" }                             // Text search
{ accountStatus: 1 }
{ deletedAt: 1 }                             // Soft delete filter
```

---

### refresh_tokens

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "token": "string",               // SHA-256 hash of actual token
  "deviceId": "string",            // UUID per device
  "deviceName": "string",          // "iPhone 14", "Chrome on Windows"
  "deviceType": "ios | android | web | desktop",
  "ipAddress": "string",
  "userAgent": "string",
  "isRevoked": "boolean",
  "expiresAt": "Date",
  "createdAt": "Date",
  "lastUsedAt": "Date"
}
```

**Indexes:**
```js
{ token: 1 }                                 // UNIQUE
{ userId: 1, isRevoked: 1 }                 // Get active sessions
{ expiresAt: 1 }                             // TTL index (auto-delete expired)
```

---

### otp_codes

```json
{
  "_id": "ObjectId",
  "phoneNumber": "string",
  "code": "string",                // bcrypt hashed
  "attempts": "number",
  "isUsed": "boolean",
  "expiresAt": "Date",
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ phoneNumber: 1, isUsed: 1 }
{ expiresAt: 1 }                             // TTL index — auto-delete after 5min
```

---

### contacts

```json
{
  "_id": "ObjectId",
  "ownerId": "ObjectId",           // user who saved the contact
  "contactId": "ObjectId",         // referenced user
  "displayName": "string",         // custom name given by owner
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ ownerId: 1, contactId: 1 }                // UNIQUE — no duplicate contacts
{ ownerId: 1 }                              // List all contacts
{ contactId: 1 }                            // Reverse lookup
```

---

### blocked_users

```json
{
  "_id": "ObjectId",
  "blockerId": "ObjectId",
  "blockedId": "ObjectId",
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ blockerId: 1, blockedId: 1 }              // UNIQUE
{ blockerId: 1 }                            // List blocked users
{ blockedId: 1 }                            // Check if you're blocked by someone
```

---

### conversations

```json
{
  "_id": "ObjectId",
  "type": "direct | group",
  "groupId": "ObjectId | null",    // for group conversations
  "participants": ["ObjectId"],    // for direct: [userId1, userId2]
  "lastMessageId": "ObjectId | null",
  "lastActivityAt": "Date",
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ participants: 1 }                          // Find conversations for a user
{ type: 1, groupId: 1 }                     // Group conversation lookup; UNIQUE for group
{ lastActivityAt: -1 }                       // Sort by recent activity
{ "participants": 1, type: 1 }              // Compound for direct conversation lookup
```

---

### messages

```json
{
  "_id": "ObjectId",
  "conversationId": "ObjectId",
  "senderId": "ObjectId",
  "type": "text | image | video | audio | document | location | sticker | system",
  "content": "string | null",
  "mediaId": "ObjectId | null",
  "location": {
    "latitude": "number",
    "longitude": "number",
    "address": "string"
  },
  "replyToId": "ObjectId | null",
  "forwardedFrom": {
    "messageId": "ObjectId",
    "conversationId": "ObjectId"
  },
  "deliveryStatus": {
    "{userId}": {
      "status": "sent | delivered | seen",
      "at": "Date"
    }
  },
  "seenBy": [
    { "userId": "ObjectId", "seenAt": "Date" }
  ],
  "isDeleted": "boolean",
  "isDeletedForEveryone": "boolean",
  "isStarred": "boolean",
  "deletedAt": "Date | null",
  "editedAt": "Date | null",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

**Indexes:**
```js
{ conversationId: 1, createdAt: -1 }        // PRIMARY query — paginated history
{ senderId: 1 }
{ conversationId: 1, "seenBy.userId": 1 }   // Seen tracking
{ content: "text" }                          // Full-text search
{ replyToId: 1 }                             // Find replies
{ createdAt: 1 }                             // Optional TTL for ephemeral
```

---

### reactions

```json
{
  "_id": "ObjectId",
  "messageId": "ObjectId",
  "userId": "ObjectId",
  "conversationId": "ObjectId",    // denormalized for quick conv-level queries
  "emoji": "string",               // unicode emoji
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

**Indexes:**
```js
{ messageId: 1, userId: 1 }                 // UNIQUE — one reaction per user per message
{ messageId: 1 }                            // All reactions on a message
{ messageId: 1, emoji: 1 }                 // Reactions by emoji type
```

---

### groups

```json
{
  "_id": "ObjectId",
  "name": "string",
  "description": "string",
  "iconUrl": "string | null",
  "iconKey": "string | null",
  "createdBy": "ObjectId",
  "conversationId": "ObjectId",    // linked conversation
  "settings": {
    "whoCanSendMessages": "everyone | admins",
    "whoCanAddMembers": "everyone | admins",
    "whoCanEditInfo": "everyone | admins"
  },
  "inviteCode": "string",          // random slug
  "inviteCodeExpiresAt": "Date | null",
  "memberCount": "number",         // denormalized counter
  "maxMembers": 1024,
  "isDeleted": "boolean",
  "createdAt": "Date",
  "updatedAt": "Date"
}
```

**Indexes:**
```js
{ createdBy: 1 }
{ inviteCode: 1 }                           // UNIQUE — invite link lookup
{ name: "text" }                            // Text search
{ isDeleted: 1 }
```

---

### group_members

```json
{
  "_id": "ObjectId",
  "groupId": "ObjectId",
  "userId": "ObjectId",
  "role": "member | admin | superadmin",
  "addedBy": "ObjectId",
  "isMuted": "boolean",
  "mutedUntil": "Date | null",
  "joinedAt": "Date",
  "leftAt": "Date | null",         // null = still member
  "isActive": "boolean"
}
```

**Indexes:**
```js
{ groupId: 1, userId: 1 }                  // UNIQUE active member
{ userId: 1, isActive: 1 }                 // All groups for a user
{ groupId: 1, role: 1 }                    // Admins of a group
{ groupId: 1, isActive: 1 }               // Active member count
```

---

### statuses

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "type": "text | image | video",
  "content": "string | null",
  "mediaId": "ObjectId | null",
  "backgroundColor": "string | null",
  "fontStyle": "string | null",
  "privacy": "everyone | contacts | selected | excluded",
  "selectedContacts": ["ObjectId"],
  "excludedContacts": ["ObjectId"],
  "viewCount": "number",
  "expiresAt": "Date",             // createdAt + 24h
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ userId: 1, createdAt: -1 }               // Own statuses
{ expiresAt: 1 }                            // TTL index — auto-delete at 24h
{ userId: 1, expiresAt: 1 }               // Feed query: active statuses from contacts
```

---

### status_views

```json
{
  "_id": "ObjectId",
  "statusId": "ObjectId",
  "viewerId": "ObjectId",
  "viewedAt": "Date"
}
```

**Indexes:**
```js
{ statusId: 1, viewerId: 1 }              // UNIQUE — one view per viewer per status
{ statusId: 1, viewedAt: -1 }            // Ordered viewer list
{ viewedAt: 1 }                            // TTL cleanup with statuses
```

---

### media_files

```json
{
  "_id": "ObjectId",
  "uploadedBy": "ObjectId",
  "s3Key": "string",               // UNIQUE — path in S3 bucket
  "s3Bucket": "string",
  "cdnUrl": "string",
  "mimeType": "string",
  "extension": "string",
  "sizeBytes": "number",
  "width": "number | null",        // images/videos
  "height": "number | null",
  "durationSeconds": "number | null",  // audio/video
  "thumbnailKey": "string | null",
  "thumbnailUrl": "string | null",
  "purpose": "avatar | message | status",
  "status": "pending | uploaded | failed",
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ s3Key: 1 }                               // UNIQUE
{ uploadedBy: 1, createdAt: -1 }          // User's media history
{ status: 1, createdAt: 1 }              // Cleanup orphaned pending
```

---

### device_tokens

```json
{
  "_id": "ObjectId",
  "userId": "ObjectId",
  "token": "string",
  "platform": "ios | android | web",
  "deviceId": "string",
  "isActive": "boolean",
  "lastUsedAt": "Date",
  "createdAt": "Date"
}
```

**Indexes:**
```js
{ token: 1 }                               // UNIQUE
{ userId: 1, isActive: 1 }               // Get user's active tokens
{ lastUsedAt: 1 }                          // Cleanup stale tokens
```

---

## Full ER Diagram

```mermaid
erDiagram
    USERS {
        ObjectId _id PK
        string phoneNumber UK
        string name
        string avatarUrl
        object privacySettings
        datetime lastSeen
        boolean isOnline
    }

    REFRESH_TOKENS {
        ObjectId _id PK
        ObjectId userId FK
        string token UK
        string deviceType
        boolean isRevoked
        datetime expiresAt
    }

    CONTACTS {
        ObjectId _id PK
        ObjectId ownerId FK
        ObjectId contactId FK
        string displayName
    }

    BLOCKED_USERS {
        ObjectId _id PK
        ObjectId blockerId FK
        ObjectId blockedId FK
    }

    CONVERSATIONS {
        ObjectId _id PK
        string type
        ObjectId groupId FK
        array participants
        ObjectId lastMessageId FK
        datetime lastActivityAt
    }

    MESSAGES {
        ObjectId _id PK
        ObjectId conversationId FK
        ObjectId senderId FK
        string type
        string content
        ObjectId mediaId FK
        ObjectId replyToId FK
        object deliveryStatus
        array seenBy
        boolean isDeleted
    }

    REACTIONS {
        ObjectId _id PK
        ObjectId messageId FK
        ObjectId userId FK
        string emoji
    }

    GROUPS {
        ObjectId _id PK
        string name
        ObjectId createdBy FK
        ObjectId conversationId FK
        object settings
        string inviteCode UK
        int memberCount
    }

    GROUP_MEMBERS {
        ObjectId _id PK
        ObjectId groupId FK
        ObjectId userId FK
        string role
        boolean isActive
    }

    STATUSES {
        ObjectId _id PK
        ObjectId userId FK
        string type
        string privacy
        int viewCount
        datetime expiresAt
    }

    STATUS_VIEWS {
        ObjectId _id PK
        ObjectId statusId FK
        ObjectId viewerId FK
        datetime viewedAt
    }

    MEDIA_FILES {
        ObjectId _id PK
        ObjectId uploadedBy FK
        string s3Key UK
        string cdnUrl
        string mimeType
        string status
    }

    DEVICE_TOKENS {
        ObjectId _id PK
        ObjectId userId FK
        string token UK
        string platform
        boolean isActive
    }

    USERS ||--o{ REFRESH_TOKENS : "has sessions"
    USERS ||--o{ CONTACTS : "has contacts"
    USERS ||--o{ BLOCKED_USERS : "blocks"
    USERS ||--o{ MESSAGES : "sends"
    USERS ||--o{ STATUSES : "creates"
    USERS ||--o{ DEVICE_TOKENS : "registers"
    USERS ||--o{ REACTIONS : "reacts"
    USERS ||--o{ GROUP_MEMBERS : "joins"

    CONVERSATIONS ||--o{ MESSAGES : "contains"
    MESSAGES ||--o{ REACTIONS : "receives"
    MESSAGES ||--o| MESSAGES : "replies to"
    MESSAGES ||--o| MEDIA_FILES : "attaches"

    GROUPS ||--o{ GROUP_MEMBERS : "has members"
    GROUPS ||--|| CONVERSATIONS : "linked to"

    STATUSES ||--o{ STATUS_VIEWS : "viewed by"
    STATUSES ||--o| MEDIA_FILES : "uses"

    GROUP_MEMBERS }o--|| USERS : "is user"
    GROUP_MEMBERS }o--|| GROUPS : "in group"
    STATUS_VIEWS }o--|| USERS : "viewer"
```

---

## Sharding Strategy (Production)

| Collection | Shard Key | Reason |
|------------|-----------|--------|
| messages | { conversationId: 1, createdAt: 1 } | Keeps conversation data co-located |
| conversations | { participants: 1 } | User's conversations on same shard |
| users | { _id: 1 } | Even distribution |
| statuses | { userId: 1 } | User's statuses co-located |
| status_views | { statusId: 1 } | Views co-located with status |

---

## Data Retention Policies

| Collection | Retention | Strategy |
|------------|-----------|----------|
| otp_codes | 5 minutes | TTL index on expiresAt |
| refresh_tokens | 30 days | TTL index on expiresAt |
| statuses | 24 hours | TTL index on expiresAt |
| status_views | 24 hours | Deleted with parent status |
| messages | Indefinite (configurable) | Soft delete, archival job |
| notification_logs | 90 days | Cron-based cleanup |
| media_files (orphaned) | 24 hours | Cron checks pending files |
