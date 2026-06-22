# Phase 06 — Real-Time Architecture (Socket.io)

---

## Overview

The WebSocket Gateway runs as a dedicated NestJS application (port 3010) using Socket.io with Redis Adapter for multi-node pub/sub. This allows any WebSocket node to communicate with clients connected to any other node.

```mermaid
graph LR
    subgraph Clients
        C1[Client A\nNode 1]
        C2[Client B\nNode 2]
        C3[Client C\nNode 1]
    end

    subgraph WS_Cluster["WebSocket Gateway Cluster"]
        N1[WS Node 1]
        N2[WS Node 2]
    end

    RD[(Redis\nPub/Sub Adapter)]

    C1 & C3 --> N1
    C2 --> N2
    N1 <--> RD
    N2 <--> RD
```

**Key principle:** When Client A (on Node 1) sends a message to Client B (on Node 2), Node 1 publishes to Redis. Node 2 receives via subscription and delivers to Client B's socket. All nodes handle all users.

---

## Connection Flow

```mermaid
sequenceDiagram
    participant C as Client
    participant LB as Load Balancer (sticky)
    participant WS as WebSocket Gateway
    participant RD as Redis
    participant DB as MongoDB

    C->>LB: WS Upgrade Request\nGET /socket.io/?token=<JWT>
    LB->>WS: Sticky session route (by cookie/IP)
    WS->>WS: Verify JWT (auth middleware)
    WS->>WS: Extract userId from token
    WS->>RD: SET online:{userId} {socketId} EX 30
    WS->>RD: SADD userSockets:{userId} {socketId}
    WS->>DB: UPDATE users SET isOnline=true, lastSeen=now
    WS->>WS: Join personal room: room_{userId}
    WS->>WS: Join conversation rooms for user
    WS->>RD: PUBLISH presence:{contactIds[]} ONLINE event
    WS-->>C: Connection Acknowledged\nemit('connected', { userId, rooms[] })

    Note over C,DB: Heartbeat every 25s
    C->>WS: emit('heartbeat')
    WS->>RD: EXPIRE online:{userId} 30

    Note over C,DB: Disconnect
    C->>WS: [TCP disconnect]
    WS->>RD: DEL online:{userId}
    WS->>RD: SREM userSockets:{userId} {socketId}
    WS->>DB: UPDATE users SET isOnline=false, lastSeen=now
    WS->>RD: PUBLISH presence:{contactIds[]} OFFLINE event
```

---

## Room Strategy

| Room Name | Members | Purpose |
|-----------|---------|---------|
| `room_{userId}` | Single user (all devices) | Personal events (notifications, presence updates) |
| `conv_{conversationId}` | All conversation participants | Message delivery, typing, seen receipts |
| `group_{groupId}` | All group members | Group-level events |
| `admin_{userId}` | Admin only | System messages |

```mermaid
graph TD
    subgraph Rooms
        R1[room_user123]
        R2[conv_abc456]
        R3[group_xyz789]
    end

    D1[Device 1\nUser 123] --> R1
    D2[Device 2\nUser 123] --> R1
    D3[User 456] --> R2
    D1 --> R2
    D1 --> R3
    D3 --> R3
    D4[User 789] --> R3
```

---

## Event Catalog

### Client → Server (Emit)

| Event | Payload | Description |
|-------|---------|-------------|
| `message:send` | `{ conversationId, type, content, mediaId?, replyToId? }` | Send a message |
| `typing:start` | `{ conversationId }` | Start typing indicator |
| `typing:stop` | `{ conversationId }` | Stop typing indicator |
| `message:seen` | `{ conversationId, messageId }` | Mark messages as seen |
| `presence:subscribe` | `{ userIds[] }` | Subscribe to users' presence |
| `presence:unsubscribe` | `{ userIds[] }` | Unsubscribe |
| `heartbeat` | `{}` | Keep-alive ping |
| `conversation:join` | `{ conversationId }` | Explicitly join conv room |
| `conversation:leave` | `{ conversationId }` | Leave conv room |

### Server → Client (On)

| Event | Payload | Description |
|-------|---------|-------------|
| `message:receive` | Full message object | New message received |
| `message:status` | `{ messageId, userId, status, at }` | Delivery/seen update |
| `message:deleted` | `{ messageId, conversationId, deletedFor }` | Message deleted |
| `message:reaction` | `{ messageId, emoji, userId, action }` | Reaction added/removed |
| `typing:update` | `{ conversationId, userId, isTyping }` | Typing state change |
| `presence:update` | `{ userId, isOnline, lastSeen }` | User presence change |
| `conversation:update` | Conversation object | Metadata updated |
| `group:member:added` | `{ groupId, members[] }` | New member joined |
| `group:member:removed` | `{ groupId, userId }` | Member removed |
| `status:new` | `{ userId, statusId }` | Contact posted new status |
| `notification` | `{ title, body, data }` | In-app notification |
| `error` | `{ code, message }` | Socket error |

---

## Message Send Flow

```mermaid
sequenceDiagram
    participant CA as Client A (Sender)
    participant WS as WebSocket Gateway
    participant CS as Chat Service
    participant DB as MongoDB
    participant KF as Kafka
    participant RD as Redis
    participant WS2 as WebSocket Gateway (Recipient's Node)
    participant CB as Client B (Recipient)

    CA->>WS: emit('message:send', payload)
    WS->>WS: Validate payload, check auth
    WS->>CS: POST /internal/messages (HTTP)
    CS->>DB: Insert message { status: 'sent' }
    DB-->>CS: Saved message with _id
    CS->>KF: Produce → chat-messages topic
    CS-->>WS: { messageId, status: 'sent' }
    WS-->>CA: emit('message:receive', message) [echo to sender]

    Note over CA,CB: Deliver to recipient
    KF-->>CS: Consume message event
    CS->>RD: GET online:{recipientId}
    alt Recipient Online
        CS->>RD: PUBLISH conv_{conversationId} message:receive event
        RD-->>WS2: Subscribed event
        WS2-->>CB: emit('message:receive', message)
        WS2->>CS: POST /internal/messages/:id/delivery { status: 'delivered' }
        CS->>DB: Update deliveryStatus
        CS->>RD: PUBLISH conv_{conversationId} message:status event
        RD-->>WS: Subscribed
        WS-->>CA: emit('message:status', { messageId, status: 'delivered' })
    else Recipient Offline
        CS->>KF: Produce → notifications topic
        Note over CS,CB: Push notification sent
    end
```

---

## Typing Indicator Flow

```mermaid
sequenceDiagram
    participant CA as Client A (Typing)
    participant WS as WebSocket Gateway
    participant RD as Redis
    participant CB as Client B

    CA->>WS: emit('typing:start', { conversationId })
    WS->>RD: SET typing:{conversationId}:{userId} 1 EX 5
    WS->>RD: PUBLISH conv_{conversationId} typing:update { userId, isTyping: true }
    RD-->>WS: (all nodes receive)
    WS-->>CB: emit('typing:update', { conversationId, userId, isTyping: true })

    Note over CA,CB: After 5s or explicit stop
    CA->>WS: emit('typing:stop', { conversationId })
    WS->>RD: DEL typing:{conversationId}:{userId}
    WS->>RD: PUBLISH conv_{conversationId} typing:update { userId, isTyping: false }
    WS-->>CB: emit('typing:update', { conversationId, userId, isTyping: false })
```

---

## Seen Receipt Flow

```mermaid
sequenceDiagram
    participant CB as Client B (Reader)
    participant WS as WebSocket Gateway
    participant CS as Chat Service
    participant DB as MongoDB
    participant RD as Redis
    participant CA as Client A (Original Sender)

    CB->>WS: emit('message:seen', { conversationId, messageId })
    WS->>CS: PATCH /internal/messages/seen
    CS->>DB: Update seenBy[], deliveryStatus for all messages up to messageId
    DB-->>CS: Updated count
    CS->>RD: PUBLISH conv_{conversationId} message:status { status: 'seen', userId: B }
    RD-->>WS: (all nodes)
    WS-->>CA: emit('message:status', { messageId, userId: B, status: 'seen', at: now })
```

---

## Presence Flow

```mermaid
sequenceDiagram
    participant CA as Client A (Goes Online)
    participant WS as WebSocket Gateway
    participant RD as Redis
    participant DB as MongoDB
    participant CB as Client B (Contact)

    Note over CA,CB: Client A connects
    CA->>WS: WebSocket connect + JWT
    WS->>RD: SET online:{A} 1 EX 30
    WS->>DB: users.updateOne isOnline=true
    WS->>RD: GET contacts:{A}  ← cached contact list
    WS->>RD: PUBLISH room_{B}, room_{C}... presence:update { userId: A, isOnline: true }
    RD-->>WS: (nodes for B, C...)
    WS-->>CB: emit('presence:update', { userId: A, isOnline: true, lastSeen: null })

    Note over CA,CB: Client A disconnects
    CA->>WS: [disconnect]
    WS->>RD: DEL online:{A}
    WS->>DB: users.updateOne isOnline=false, lastSeen=now
    WS->>RD: PUBLISH room_{B}, room_{C}... presence:update { userId: A, isOnline: false, lastSeen: now }
    WS-->>CB: emit('presence:update', { userId: A, isOnline: false, lastSeen: "..." })
```

---

## Multi-Device Handling

```mermaid
sequenceDiagram
    participant D1 as Device 1 (Active)
    participant D2 as Device 2 (Inactive)
    participant WS as WebSocket Gateway
    participant RD as Redis

    Note over D1,RD: Both devices connected → user is online
    D1->>WS: Connect
    WS->>RD: SADD userSockets:{userId} socketId1
    WS->>RD: SET online:{userId} 1 EX 30

    D2->>WS: Connect
    WS->>RD: SADD userSockets:{userId} socketId2

    Note over D1,RD: Device 1 disconnects — user STILL online (Device 2)
    D1->>WS: Disconnect
    WS->>RD: SREM userSockets:{userId} socketId1
    WS->>RD: SCARD userSockets:{userId}
    RD-->>WS: Count = 1 (Device 2 still connected)
    Note over WS: Do NOT set offline — still has active socket

    Note over D1,RD: Device 2 also disconnects → user offline
    D2->>WS: Disconnect
    WS->>RD: SREM userSockets:{userId} socketId2
    WS->>RD: SCARD userSockets:{userId}
    RD-->>WS: Count = 0
    WS->>RD: DEL online:{userId}
    Note over WS: Now broadcast offline to contacts
```

---

## Socket.io Namespaces

| Namespace | Purpose |
|-----------|---------|
| `/` (default) | Main chat namespace |
| `/presence` | Dedicated presence updates (lighter events) |
| `/notifications` | In-app notification delivery |

---

## Error Handling

| Error | Code | Action |
|-------|------|--------|
| Invalid/expired JWT | `AUTH_FAILED` | Disconnect with error event |
| Unauthorized room | `FORBIDDEN` | Silently ignore join attempt |
| Message validation fail | `VALIDATION_ERROR` | Return error event to sender |
| Service unavailable | `SERVICE_ERROR` | Return error event, log |
| Rate limit exceeded | `RATE_LIMIT` | Drop event, return error |

---

## Socket.io Configuration

```typescript
// Socket.io server config
{
  cors: { origin: process.env.ALLOWED_ORIGINS, credentials: true },
  transports: ['websocket', 'polling'],  // WS preferred, polling fallback
  pingTimeout: 60000,
  pingInterval: 25000,
  upgradeTimeout: 30000,
  maxHttpBufferSize: 1e6,  // 1MB max event payload
  adapter: createAdapter(redisPublisher, redisSubscriber),
}
```
