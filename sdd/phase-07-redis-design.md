# Phase 07 — Redis Design

---

## Why Redis in This System

| Role | How Used |
|------|----------|
| **Presence Store** | Online/offline state, last seen |
| **Session Cache** | JWT validation data (avoid DB hit per request) |
| **Socket Registry** | Map userId → socketId(s) for multi-device |
| **Typing Indicators** | Short-lived per-conversation typing state |
| **Pub/Sub Bus** | WebSocket cross-node message delivery |
| **Rate Limiter** | Sliding window counters per user/IP |
| **OTP Cooldown** | Track per-phone OTP rate limits |
| **Cache Layer** | User profiles, conversation metadata |
| **Kafka Offset Cache** | Consumer lag awareness |
| **Idempotency Keys** | Prevent duplicate message processing |

---

## Redis Key Design

> Convention: `{namespace}:{scope}:{identifier}` — always lowercase, colon-separated.

### Presence

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `online:{userId}` | String | `"1"` | 30s | User is online; renewed by heartbeat every 25s |
| `lastSeen:{userId}` | String | ISO timestamp | Persistent | Updated on disconnect |
| `userSockets:{userId}` | Set | `{socketId, ...}` | None | All active socket IDs for user (multi-device) |

```
SET online:64abc123 1 EX 30
GET online:64abc123                → "1" (online) or nil (offline)
SADD userSockets:64abc123 socket_abc
SREM userSockets:64abc123 socket_abc
SCARD userSockets:64abc123         → 0 (all disconnected)
```

---

### Typing Indicators

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `typing:{conversationId}:{userId}` | String | `"1"` | 5s | Auto-expires; client sends stop event or TTL clears it |

```
SET typing:conv123:user456 1 EX 5
GET typing:conv123:user456         → "1" (typing) or nil (not typing)
```

**Strategy:** Client sends `typing:start` → sets key. Client sends `typing:stop` → deletes key. If client disconnects mid-type, TTL auto-clears it within 5 seconds.

---

### Session Cache

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `session:{userId}` | Hash | User auth data | 15min | Avoid DB hit on every JWT validation |
| `session:revoked:{jti}` | String | `"1"` | Token lifetime | Revoked token blacklist |

```
HSET session:64abc123 userId 64abc123 isVerified 1 accountStatus active
EXPIRE session:64abc123 900

SET session:revoked:jti-abc123 1 EX 900
```

**JWT Validation Flow:**
1. Extract `userId` and `jti` from JWT
2. Check `session:revoked:{jti}` → if exists, reject
3. Check `session:{userId}` cache → if hit, use cached data
4. On cache miss → query MongoDB, populate cache

---

### Rate Limiting (Sliding Window)

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `ratelimit:otp:{phone}` | String | Request count | 60s | OTP request limiter |
| `ratelimit:msg:{userId}` | String | Message count | 60s | Message send limiter |
| `ratelimit:api:{userId}` | String | API call count | 60s | General API limiter |
| `ratelimit:api:ip:{ip}` | String | Request count | 60s | IP-based limiter |

```lua
-- Lua sliding window script (atomic)
local key = KEYS[1]
local limit = tonumber(ARGV[1])
local window = tonumber(ARGV[2])
local current = redis.call('INCR', key)
if current == 1 then
  redis.call('EXPIRE', key, window)
end
if current > limit then
  return 0  -- rate limited
end
return 1  -- allowed
```

**Limits:**
```
OTP:     3 requests per phone per 60s, 5 per hour
Messages: 100 per userId per 60s
API:     100 per userId per 60s
IP:      200 per IP per 60s
```

---

### Profile Cache

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `user:{userId}` | Hash | User profile fields | 10min | Cached user profile |
| `contacts:{userId}` | Set | `{contactId, ...}` | 5min | Contact IDs for presence broadcast |
| `blocked:{userId}` | Set | `{blockedId, ...}` | 5min | Blocked user IDs |

```
HSET user:64abc123 name "John Doe" avatarUrl "https://..." isVerified 1
EXPIRE user:64abc123 600

SADD contacts:64abc123 64def456 64ghi789
EXPIRE contacts:64abc123 300
```

---

### Conversation Cache

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `conv:meta:{conversationId}` | Hash | Conversation metadata | 5min | Avoid repeated DB lookups |
| `conv:participants:{conversationId}` | Set | `{userId, ...}` | 5min | Participant IDs for room management |
| `conv:unread:{conversationId}:{userId}` | String | Unread count | Persistent | Unread message counter |

```
HINCRBY conv:unread:conv123:user456 1
HSET conv:unread:conv123:user456 0   ← on seen
```

---

### Socket Registry

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `socket:{socketId}` | Hash | `{ userId, deviceId, connectedAt }` | None | Socket metadata |
| `userSockets:{userId}` | Set | `{socketId, ...}` | None | All sockets for user |

```
HSET socket:abc-def-123 userId 64abc123 deviceId device-uuid connectedAt 1700000000
SADD userSockets:64abc123 abc-def-123

-- On disconnect:
HDEL socket:abc-def-123
SREM userSockets:64abc123 abc-def-123
```

---

### Idempotency Keys

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `idem:{clientMessageId}` | String | `{serverId}` | 24h | Prevent duplicate messages on retry |

```
SET idem:client-uuid-msg-123 server-mongo-id-456 EX 86400
```

**Flow:** Client sends `clientMessageId` with every message. Server checks Redis before inserting. If found, return the existing message ID without re-inserting.

---

### Pub/Sub Channels

| Channel | Publisher | Subscriber | Payload |
|---------|-----------|------------|---------|
| `room:{userId}` | Any service | WebSocket node where user is connected | Events for that user |
| `conv:{conversationId}` | Chat Service | All WS nodes with conv participants | Message events |
| `presence:{userId}` | WebSocket Gateway | Contacts' WS nodes | Online/offline events |

```
PUBLISH room:64abc123 '{"event":"message:receive","data":{...}}'
SUBSCRIBE room:64abc123

PUBLISH conv:abc456 '{"event":"typing:update","data":{...}}'
```

---

### OTP Cooldown

| Key | Type | Value | TTL | Description |
|-----|------|-------|-----|-------------|
| `otp:cooldown:{phone}` | String | `"1"` | 15min | Set after 3 failed attempts |
| `otp:hourly:{phone}` | String | Count | 3600s | Hour-window OTP count |

---

## TTL Strategy Summary

| Category | TTL | Rationale |
|----------|-----|-----------|
| Online presence | 30s | Must be renewed by heartbeat; auto-clears on crash |
| Typing indicator | 5s | Short-lived; prevents stuck "typing..." |
| Session cache | 15min | Matches JWT access token lifetime |
| Revoked token blacklist | Token TTL | Garbage-collects itself |
| User profile cache | 10min | Balance freshness vs DB load |
| Contact list cache | 5min | Semi-static; refreshed on contact change |
| Rate limit window | 60s | Sliding window resets |
| OTP cooldown | 15min | Punishment window for brute-force |
| Conversation cache | 5min | Frequently accessed, refreshed on message |
| Idempotency keys | 24h | Cover retry windows |

---

## Redis Configuration (Production)

```yaml
# Redis Cluster: 3 masters, 3 replicas
cluster-enabled: yes
cluster-node-timeout: 15000

# Persistence
appendonly: yes
appendfsync: everysec      # Balance durability vs performance

# Memory policy — evict LRU when full
maxmemory: 8gb
maxmemory-policy: allkeys-lru

# Connection pooling per service
pool:
  min: 5
  max: 50
  acquireTimeout: 10000

# Separate Redis instances (recommended):
# - redis-session:  session + auth data (no eviction)
# - redis-presence: online state + pub/sub
# - redis-cache:    profiles, conversations (LRU eviction OK)
```

---

## Cache Invalidation Patterns

| Trigger | Keys Invalidated |
|---------|-----------------|
| User updates profile | `user:{userId}` |
| User adds/removes contact | `contacts:{userId}` |
| User blocks/unblocks | `blocked:{userId}`, `contacts:{userId}` |
| User logs out | `session:{userId}`, `session:revoked:{jti}` |
| Conversation metadata changes | `conv:meta:{conversationId}` |
| Group member joins/leaves | `conv:participants:{conversationId}` |

**Pattern:** Services call `cache.invalidate(key)` after writes. No cache stampede protection needed at this scale — staggered TTLs and low write frequency handles it. Add Lua-based check-and-set for high-contention keys.
