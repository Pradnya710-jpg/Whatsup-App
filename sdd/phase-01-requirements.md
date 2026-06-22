# Phase 01 — Requirements Gathering

---

## Functional Requirements

### Authentication & Identity

| ID | Feature | Description |
|----|---------|-------------|
| FR-01 | Phone Registration | Register with phone number; receive OTP via SMS |
| FR-02 | OTP Verification | Verify OTP within 5-minute window, max 3 attempts |
| FR-03 | JWT Login | Issue access token (15min) + refresh token (30 days) |
| FR-04 | Token Refresh | Silent rotation; old refresh token invalidated |
| FR-05 | Logout | Revoke current session token |
| FR-06 | Logout All Devices | Revoke all refresh tokens for the user |
| FR-07 | Multi-device Support | Up to 4 linked devices per account |
| FR-08 | Session Management | View and revoke individual device sessions |

### Messaging

| ID | Feature | Description |
|----|---------|-------------|
| FR-09 | One-to-One Chat | Real-time private messaging between two users |
| FR-10 | Group Chat | Chat rooms with up to 1024 members |
| FR-11 | Message Types | Text, image, video, audio, document, location, sticker |
| FR-12 | Message Status | Sent (✓) → Delivered (✓✓) → Seen (✓✓ blue) |
| FR-13 | Typing Indicator | Show "typing..." when other party is composing |
| FR-14 | Reply / Quote | Quote any previous message in thread |
| FR-15 | Forward Message | Forward to multiple conversations at once |
| FR-16 | Delete for Me | Remove message from own view only |
| FR-17 | Delete for Everyone | Remove within 60-minute window |
| FR-18 | Star Messages | Bookmark important messages |
| FR-19 | Message Search | Full-text search across conversations |
| FR-20 | Copy / Share | Copy text or share media externally |

### Presence & Availability

| ID | Feature | Description |
|----|---------|-------------|
| FR-21 | Online/Offline Status | Real-time presence broadcast to contacts |
| FR-22 | Last Seen | Timestamp shown when user is offline |
| FR-23 | Typing Indicator | Per-conversation, per-user typing events |
| FR-24 | Presence Privacy | Control who can see online status and last seen |

### Groups

| ID | Feature | Description |
|----|---------|-------------|
| FR-25 | Create Group | Name, icon, description, initial members |
| FR-26 | Add/Remove Members | Admin-controlled member management |
| FR-27 | Admin Roles | Member / Admin / Super Admin hierarchy |
| FR-28 | Group Settings | Who can send messages, edit info, add members |
| FR-29 | Leave Group | User can leave; ownership transferred if creator leaves |
| FR-30 | Group Invite Link | Shareable join link with expiry |

### Status / Stories

| ID | Feature | Description |
|----|---------|-------------|
| FR-31 | Create Status | Text with background, image, or video |
| FR-32 | 24-Hour Expiry | Auto-delete after 24 hours |
| FR-33 | View Status Feed | See statuses from contacts |
| FR-34 | View Count | Total count of viewers |
| FR-35 | Viewer List | See exactly who viewed each status |
| FR-36 | Status Privacy | Everyone / Contacts / Selected contacts / Exclude contacts |
| FR-37 | Delete Status | Manual delete before expiry |

### Media

| ID | Feature | Description |
|----|---------|-------------|
| FR-38 | Image Upload | JPEG/PNG/WEBP, max 16MB |
| FR-39 | Video Upload | MP4/MOV, max 64MB |
| FR-40 | Document Upload | PDF/DOCX/XLSX, max 100MB |
| FR-41 | Audio Message | Voice note recording and playback |
| FR-42 | Thumbnail Generation | Auto-generate preview thumbnails |
| FR-43 | CDN Delivery | Serve via CloudFront for fast global access |

### Social

| ID | Feature | Description |
|----|---------|-------------|
| FR-44 | Emoji Reactions | React to any message with emoji |
| FR-45 | Block User | Prevent contact from messaging or seeing presence |
| FR-46 | Unblock User | Restore communication |
| FR-47 | Report User | Flag for inappropriate behavior |
| FR-48 | Contact Management | Add, name, remove contacts |
| FR-49 | Profile Privacy | Control who sees profile photo, bio, status |

### Notifications

| ID | Feature | Description |
|----|---------|-------------|
| FR-50 | Push Notifications | FCM (Android/Web) + APNs (iOS) |
| FR-51 | Notification Preferences | Mute per conversation, per group, globally |
| FR-52 | Badge Count | Unread message count on app icon |
| FR-53 | In-app Notifications | Banner notifications within app |

---

## Non-Functional Requirements

| ID | Category | Requirement | Target |
|----|----------|-------------|--------|
| NFR-01 | **Scalability** | Horizontal scale per service independently | 100M users, 50M DAU |
| NFR-02 | **Latency** | Message delivery P50 / P99 | <50ms / <100ms (same region) |
| NFR-03 | **Availability** | System uptime SLA | 99.99% (52 min/year downtime) |
| NFR-04 | **Throughput** | Peak message processing | 1M messages/second |
| NFR-05 | **Durability** | No message loss on service crash | WAL + Kafka replication |
| NFR-06 | **Consistency** | Message ordering per conversation | Strong (per partition) |
| NFR-07 | **Presence Consistency** | Online/offline state accuracy | Eventual (< 5s lag acceptable) |
| NFR-08 | **Security** | Data in transit + at rest | TLS 1.3, AES-256 |
| NFR-09 | **E2E Encryption** | Message privacy | Signal Protocol concept |
| NFR-10 | **Rate Limiting** | Anti-spam, DDoS protection | 100 req/min per user |
| NFR-11 | **Storage** | Tiered media storage | Hot (Redis) → Warm (Mongo) → Cold (S3 Glacier) |
| NFR-12 | **Fault Tolerance** | Service failure isolation | Circuit breakers, DLQ |
| NFR-13 | **Observability** | Distributed tracing + metrics | Jaeger + Prometheus + ELK |
| NFR-14 | **Compliance** | GDPR, right-to-delete, data retention | Configurable per region |
| NFR-15 | **Multi-region** | Geo-distributed deployment | Active-active regions |
| NFR-16 | **CDN** | Media delivery latency | <50ms globally via CloudFront |

---

## Constraints & Assumptions

- Phone number is the primary identity (no email-based registration)
- Users must verify phone number before accessing any feature
- Messages are end-to-end encrypted between clients (key management simplified for v1)
- Group maximum size: 1024 members
- Status videos max duration: 30 seconds
- Delete-for-everyone window: 60 minutes from send time
- OTP validity: 5 minutes, max 3 attempts, then 15-minute cooldown
- Refresh token rotation: new token issued on every refresh request
- Media files are stored in S3; only metadata in MongoDB
