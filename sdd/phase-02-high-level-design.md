# Phase 02 — High-Level System Design

---

## Service Inventory

| Service | Port | Responsibility |
|---------|------|----------------|
| API Gateway | 3000 | Auth verification, rate limiting, routing, SSL termination |
| Auth Service | 3001 | OTP, JWT issuance, refresh token rotation, sessions |
| User Service | 3002 | Profiles, contacts, privacy settings, search |
| Chat Service | 3003 | Messages, conversations, delivery/seen tracking |
| Group Service | 3004 | Groups, membership, admin roles |
| Presence Service | 3005 | Online/offline state, typing indicators, last seen |
| Media Service | 3006 | Presigned URL gen, upload confirm, CDN metadata |
| Notification Service | 3007 | FCM/APNs push, device tokens, preferences |
| Status Service | 3008 | Stories creation, viewer tracking, 24hr expiry |
| Analytics Service | 3009 | Event ingestion, DAU/MAU, usage metrics |
| WebSocket Gateway | 3010 | Socket.io server cluster, rooms, broadcasts |

---

## High-Level Architecture

```mermaid
graph TB
    subgraph Clients["Clients"]
        MA[Mobile App\nReact Native]
        WA[Web App\nReact + TypeScript]
    end

    subgraph Edge["Edge Layer"]
        CDN[CloudFront CDN]
        LB[Load Balancer\nNginx / AWS ALB]
    end

    subgraph Gateway["API Gateway Layer"]
        AG[API Gateway\nRate Limit · JWT Verify · Route]
        WSG[WebSocket Gateway\nSocket.io Cluster]
    end

    subgraph Services["Microservices"]
        direction TB
        AS[Auth Service]
        US[User Service]
        CS[Chat Service]
        GS[Group Service]
        PS[Presence Service]
        MS[Media Service]
        NS[Notification Service]
        SS[Status Service]
        ANS[Analytics Service]
    end

    subgraph Data["Data Layer"]
        MDB[(MongoDB\nReplica Set)]
        RDB[(Redis\nCluster)]
        KFK[Kafka\nCluster]
        S3[(S3 / MinIO\nObject Store)]
    end

    subgraph External["External Services"]
        FCM[FCM / APNs]
        OTP[Twilio / AWS SNS\nOTP Provider]
    end

    MA & WA --> LB
    MA & WA --> CDN
    CDN --> S3

    LB --> AG
    LB --> WSG

    AG --> AS & US & CS & GS & MS & SS
    WSG --> PS & CS
    WSG <--> RDB

    AS --> MDB & RDB & OTP
    US --> MDB & RDB
    CS --> MDB & KFK & RDB
    GS --> MDB & KFK
    PS --> RDB & KFK
    MS --> S3 & MDB
    NS --> KFK & FCM & MDB
    SS --> MDB & S3 & KFK
    ANS --> KFK & MDB

    KFK --> NS & ANS & CS & PS
```

---

## Request Lifecycle — REST

```mermaid
sequenceDiagram
    participant C as Client
    participant LB as Load Balancer
    participant GW as API Gateway
    participant SVC as Microservice
    participant RD as Redis Cache
    participant DB as MongoDB

    C->>LB: HTTPS Request + Bearer Token
    LB->>GW: Forward request
    GW->>GW: Verify JWT signature & expiry
    GW->>GW: Check rate limit (Redis sliding window)
    GW->>SVC: Proxy to target service
    SVC->>RD: Check cache
    alt Cache Hit
        RD-->>SVC: Return cached data
    else Cache Miss
        SVC->>DB: Query MongoDB
        DB-->>SVC: Return documents
        SVC->>RD: Write cache with TTL
    end
    SVC-->>GW: JSON Response
    GW-->>C: 200 OK + JSON
```

---

## Request Lifecycle — WebSocket

```mermaid
sequenceDiagram
    participant C as Client
    participant LB as Load Balancer (sticky)
    participant WSG as WebSocket Gateway
    participant RD as Redis Pub/Sub
    participant SVC as Microservice
    participant DB as MongoDB

    C->>LB: WS Upgrade + JWT in handshake
    LB->>WSG: Sticky session route
    WSG->>WSG: Verify JWT
    WSG->>RD: SET online:{userId} socketId
    WSG->>RD: Subscribe to user channel

    Note over C,DB: Message Send Flow
    C->>WSG: emit('message:send', payload)
    WSG->>SVC: HTTP call to Chat Service
    SVC->>DB: Persist message
    SVC->>RD: PUBLISH to recipient channel
    RD-->>WSG: Message event (all WSG nodes)
    WSG-->>C: emit('message:receive', message)
```

---

## Inter-Service Communication

| Pattern | Use Case | Technology |
|---------|----------|------------|
| Synchronous (request/response) | Auth validation, profile fetch | HTTP/REST via API Gateway |
| Asynchronous (fire-and-forget) | Notifications, analytics, delivery receipts | Kafka topics |
| Real-time push | Message delivery, presence, typing | Redis Pub/Sub → Socket.io |
| Cache-aside | User profiles, session data | Redis |

---

## Deployment Architecture (Docker Compose — Local Dev)

```mermaid
graph LR
    subgraph docker-compose
        nginx[Nginx\nReverse Proxy\n:80 :443]
        gw[API Gateway\n:3000]
        wsg[WebSocket GW\n:3010]
        auth[Auth Service\n:3001]
        user[User Service\n:3002]
        chat[Chat Service\n:3003]
        group[Group Service\n:3004]
        presence[Presence Service\n:3005]
        media[Media Service\n:3006]
        notify[Notification Service\n:3007]
        status[Status Service\n:3008]

        mongo[(MongoDB\n:27017)]
        redis[(Redis\n:6379)]
        kafka[Kafka\n:9092]
        zk[Zookeeper\n:2181]
        minio[(MinIO\n:9000)]
    end

    nginx --> gw & wsg
    gw --> auth & user & chat & group & media & status
    wsg --> presence & chat

    auth & user & chat & group & presence & media & notify & status --> mongo
    auth & user & presence & wsg --> redis
    chat & group & presence & notify & status --> kafka
    kafka --> zk
    media & status --> minio
```

---

## Failure Modes & Mitigations

| Failure | Impact | Mitigation |
|---------|--------|------------|
| API Gateway crash | Full outage | Multiple instances behind LB |
| Chat Service crash | Messages not persisted | Kafka replay on restart |
| Redis crash | Presence data lost | Redis Sentinel / Cluster; presence rebuilt on reconnect |
| MongoDB replica lag | Stale reads | Read from primary for critical paths |
| Kafka broker down | Event loss | Replication factor 3, ISR ≥ 2 |
| Media Service crash | Upload fails | Presigned URLs direct to S3; metadata written async |
| WebSocket node crash | Connection drop | Client auto-reconnect; session state in Redis |
| OTP provider down | Registration fails | Secondary provider fallback |
