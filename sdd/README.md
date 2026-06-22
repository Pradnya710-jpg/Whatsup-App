# WhatsApp Clone — System Design Document (SDD)

> **Stack:** React.js + TypeScript · NestJS · MongoDB · Redis · Kafka · Socket.io · AWS S3 · Docker · JWT
>
> **Approach:** System Design Driven Development (SDD) — design first, implement module by module.

---

## Document Index

| Phase | Document | Status |
|-------|----------|--------|
| Phase 01 | [Requirements Gathering](./phase-01-requirements.md) | ✅ Done |
| Phase 02 | [High-Level System Design](./phase-02-high-level-design.md) | ✅ Done |
| Phase 03 | [Module Breakdown](./phase-03-module-breakdown.md) | ✅ Done |
| Phase 04 | [Database Design](./phase-04-database-design.md) | ✅ Done |
| Phase 05 | [API Design](./phase-05-api-design.md) | ✅ Done |
| Phase 06 | [Real-Time Architecture](./phase-06-realtime-architecture.md) | ✅ Done |
| Phase 07 | [Redis Design](./phase-07-redis-design.md) | ✅ Done |
| Phase 08 | [Kafka Design](./phase-08-kafka-design.md) | ✅ Done |
| Phase 09 | [Media Storage](./phase-09-media-storage.md) | ✅ Done |
| Phase 10 | [Security Design](./phase-10-security.md) | ✅ Done |
| Phase 11 | [Scalability](./phase-11-scalability.md) | ✅ Done |
| Phase 12 | Implementation (module by module) | 🔜 Next |

---

## Implementation Order (Phase 12)

```
1. Auth Module          → foundation for everything
2. User Module          → profiles, contacts, settings
3. Chat Module          → core messaging
4. Group Module         → group chat
5. Presence Module      → online/offline/typing
6. Status Module        → stories
7. Media Module         → uploads, S3, CDN
8. Notification Module  → push delivery
9. Reaction Module      → emoji reactions
10. Block User Module   → safety
11. Search Module       → full-text search
12. Analytics Module    → events + metrics
```

---

## Tech Stack Decision Record

| Concern | Choice | Reason |
|---------|--------|--------|
| Frontend | React.js + TypeScript | Type safety, ecosystem, SPA |
| Backend | NestJS | Modular, decorator-based, production-ready |
| Primary DB | MongoDB | Flexible schema, horizontal scale, document model fits chat |
| Cache | Redis | Sub-ms latency, pub/sub, TTL support |
| Streaming | Kafka | Durable, high-throughput, replay, fan-out |
| Real-time | Socket.io | Rooms, namespaces, fallback transports |
| Storage | S3 / MinIO | Scalable object store, presigned URLs |
| Auth | JWT + Refresh Tokens | Stateless, multi-device, revokable |
| Containers | Docker + Compose | Dev parity, easy local stack |
