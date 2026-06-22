import { Inject, Injectable } from '@nestjs/common';
import type { Redis } from 'ioredis';

@Injectable()
export class RedisService {
  constructor(@Inject('REDIS_CLIENT') private readonly redis: Redis) {}

  // ─── Core ─────────────────────────────────────────────────────────────────

  async get(key: string): Promise<string | null> {
    return this.redis.get(key);
  }

  async set(key: string, value: string, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds) {
      await this.redis.set(key, value, 'EX', ttlSeconds);
    } else {
      await this.redis.set(key, value);
    }
  }

  async del(...keys: string[]): Promise<void> {
    if (keys.length) await this.redis.del(...keys);
  }

  async exists(key: string): Promise<boolean> {
    return (await this.redis.exists(key)) === 1;
  }

  async expire(key: string, ttlSeconds: number): Promise<void> {
    await this.redis.expire(key, ttlSeconds);
  }

  async ttl(key: string): Promise<number> {
    return this.redis.ttl(key);
  }

  // ─── Hash ──────────────────────────────────────────────────────────────────

  async hset(key: string, field: string, value: string): Promise<void> {
    await this.redis.hset(key, field, value);
  }

  async hget(key: string, field: string): Promise<string | null> {
    return this.redis.hget(key, field);
  }

  async hmset(key: string, data: Record<string, string>): Promise<void> {
    await this.redis.hmset(key, data);
  }

  async hgetall(key: string): Promise<Record<string, string> | null> {
    const result = await this.redis.hgetall(key);
    return Object.keys(result).length ? result : null;
  }

  async hdel(key: string, ...fields: string[]): Promise<void> {
    await this.redis.hdel(key, ...fields);
  }

  async hincrby(key: string, field: string, increment: number): Promise<number> {
    return this.redis.hincrby(key, field, increment);
  }

  // ─── Set ───────────────────────────────────────────────────────────────────

  async sadd(key: string, ...members: string[]): Promise<void> {
    await this.redis.sadd(key, ...members);
  }

  async srem(key: string, ...members: string[]): Promise<void> {
    await this.redis.srem(key, ...members);
  }

  async smembers(key: string): Promise<string[]> {
    return this.redis.smembers(key);
  }

  async sismember(key: string, member: string): Promise<boolean> {
    return (await this.redis.sismember(key, member)) === 1;
  }

  async scard(key: string): Promise<number> {
    return this.redis.scard(key);
  }

  // ─── Counter / Rate Limit ──────────────────────────────────────────────────

  async incr(key: string): Promise<number> {
    return this.redis.incr(key);
  }

  async incrWithExpiry(key: string, ttlSeconds: number): Promise<number> {
    const pipeline = this.redis.pipeline();
    pipeline.incr(key);
    pipeline.expire(key, ttlSeconds);
    const results = await pipeline.exec();
    return results?.[0]?.[1] as number;
  }

  // ─── Pub/Sub ───────────────────────────────────────────────────────────────

  async publish(channel: string, message: string): Promise<void> {
    await this.redis.publish(channel, message);
  }

  // ─── Presence Helpers ──────────────────────────────────────────────────────

  async setOnline(userId: string, socketId: string): Promise<void> {
    await Promise.all([
      this.set(`online:${userId}`, '1', 30),
      this.sadd(`userSockets:${userId}`, socketId),
    ]);
  }

  async setOffline(userId: string, socketId: string): Promise<void> {
    await this.srem(`userSockets:${userId}`, socketId);
    const remaining = await this.scard(`userSockets:${userId}`);
    if (remaining === 0) {
      await this.del(`online:${userId}`);
    }
  }

  async isOnline(userId: string): Promise<boolean> {
    return this.exists(`online:${userId}`);
  }

  async renewPresence(userId: string): Promise<void> {
    await this.expire(`online:${userId}`, 30);
  }

  async setLastSeen(userId: string, timestamp: string): Promise<void> {
    await this.set(`lastSeen:${userId}`, timestamp);
  }

  async getLastSeen(userId: string): Promise<string | null> {
    return this.get(`lastSeen:${userId}`);
  }

  // ─── Typing Helpers ────────────────────────────────────────────────────────

  async setTyping(conversationId: string, userId: string): Promise<void> {
    await this.set(`typing:${conversationId}:${userId}`, '1', 5);
  }

  async clearTyping(conversationId: string, userId: string): Promise<void> {
    await this.del(`typing:${conversationId}:${userId}`);
  }

  async isTyping(conversationId: string, userId: string): Promise<boolean> {
    return this.exists(`typing:${conversationId}:${userId}`);
  }

  // ─── Rate Limit Helper ─────────────────────────────────────────────────────

  async checkRateLimit(key: string, limit: number, windowSeconds: number): Promise<boolean> {
    const count = await this.incrWithExpiry(key, windowSeconds);
    return count <= limit;
  }

  // ─── Idempotency ───────────────────────────────────────────────────────────

  async setIdempotency(clientId: string, serverId: string): Promise<void> {
    await this.set(`idem:${clientId}`, serverId, 86400);
  }

  async getIdempotency(clientId: string): Promise<string | null> {
    return this.get(`idem:${clientId}`);
  }

  // ─── Cache Helpers ─────────────────────────────────────────────────────────

  async invalidate(...keys: string[]): Promise<void> {
    await this.del(...keys);
  }

  getClient(): Redis {
    return this.redis;
  }
}
