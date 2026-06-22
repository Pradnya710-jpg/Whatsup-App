import { Injectable, UnauthorizedException } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { createHash, randomBytes } from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { RefreshToken, RefreshTokenDocument, DeviceType } from '../schemas/refresh-token.schema';
import { RedisService } from '../../../redis/redis.service';

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
}

export interface DeviceInfo {
  deviceId: string;
  deviceName: string;
  deviceType: DeviceType;
  ipAddress?: string;
  userAgent?: string;
}

const MAX_SESSIONS_PER_USER = 4;
const ACCESS_TOKEN_TTL_SECONDS = 900; // 15 min

@Injectable()
export class TokenService {
  constructor(
    private readonly jwtService: JwtService,
    private readonly config: ConfigService,
    private readonly redisService: RedisService,
    @InjectModel(RefreshToken.name)
    private readonly refreshTokenModel: Model<RefreshTokenDocument>,
    @InjectPinoLogger(TokenService.name) private readonly logger: PinoLogger,
  ) {}

  async generateTokenPair(
    userId: string,
    phoneNumber: string,
    device: DeviceInfo,
  ): Promise<TokenPair> {
    // Enforce max sessions — revoke oldest if at limit
    await this.enforceSessionLimit(userId, device.deviceId);

    const jti = uuidv4();

    const accessToken = this.jwtService.sign(
      { sub: userId, phoneNumber, jti },
      {
        secret: this.config.get<string>('jwt.accessSecret'),
        expiresIn: this.config.get<string>('jwt.accessExpiresIn'),
      },
    );

    // Use cryptographically random bytes for refresh token
    const rawRefreshToken = randomBytes(64).toString('hex');
    const tokenHash = this.hashToken(rawRefreshToken);

    const expiresAt = new Date();
    expiresAt.setDate(expiresAt.getDate() + 30);

    await this.refreshTokenModel.create({
      userId: new Types.ObjectId(userId),
      tokenHash,
      jti,
      deviceId: device.deviceId,
      deviceName: device.deviceName,
      deviceType: device.deviceType,
      ipAddress: device.ipAddress ?? null,
      userAgent: device.userAgent ?? null,
      expiresAt,
      lastUsedAt: new Date(),
    });

    this.logger.info({ userId, deviceId: device.deviceId }, 'Token pair issued');

    return { accessToken, refreshToken: rawRefreshToken, expiresIn: ACCESS_TOKEN_TTL_SECONDS };
  }

  async rotateRefreshToken(rawToken: string, partialDevice: Partial<DeviceInfo>): Promise<TokenPair> {
    const tokenHash = this.hashToken(rawToken);

    const existing = await this.refreshTokenModel
      .findOne({ tokenHash, isRevoked: false, expiresAt: { $gt: new Date() } })
      .exec();

    if (!existing) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    // Revoke the used token immediately (rotation)
    await this.refreshTokenModel.findByIdAndUpdate(existing._id, {
      isRevoked: true,
    });

    // Fetch user's phoneNumber for new token payload
    const populated = await this.refreshTokenModel
      .findById(existing._id)
      .populate<{ userId: { _id: Types.ObjectId; phoneNumber: string } }>('userId', 'phoneNumber')
      .exec();

    const user = populated?.userId as unknown as { _id: Types.ObjectId; phoneNumber: string };
    if (!user) throw new UnauthorizedException('User not found');

    await this.refreshTokenModel.findByIdAndUpdate(existing._id, { lastUsedAt: new Date() });

    return this.generateTokenPair(user._id.toString(), user.phoneNumber, {
      deviceId: existing.deviceId,
      deviceName: existing.deviceName,
      deviceType: existing.deviceType,
      ipAddress: partialDevice.ipAddress ?? existing.ipAddress ?? undefined,
      userAgent: partialDevice.userAgent ?? existing.userAgent ?? undefined,
    });
  }

  async revokeAccessToken(jti: string): Promise<void> {
    // Blacklist in Redis for remaining access token lifetime
    await this.redisService.set(
      `session:revoked:${jti}`,
      '1',
      ACCESS_TOKEN_TTL_SECONDS,
    );
  }

  async revokeAllUserSessions(userId: string, currentJti: string): Promise<number> {
    const result = await this.refreshTokenModel.updateMany(
      { userId: new Types.ObjectId(userId), isRevoked: false },
      { $set: { isRevoked: true } },
    );
    await this.revokeAccessToken(currentJti);
    // Invalidate session cache
    await this.redisService.del(`session:${userId}`);
    this.logger.info({ userId, count: result.modifiedCount }, 'All sessions revoked');
    return result.modifiedCount;
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    await this.refreshTokenModel.findOneAndUpdate(
      {
        _id: new Types.ObjectId(sessionId),
        userId: new Types.ObjectId(userId),
        isRevoked: false,
      },
      { $set: { isRevoked: true } },
    );
  }

  async getActiveSessions(userId: string) {
    return this.refreshTokenModel
      .find({
        userId: new Types.ObjectId(userId),
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      })
      .select('_id deviceId deviceName deviceType ipAddress jti lastUsedAt createdAt')
      .sort({ lastUsedAt: -1 })
      .lean()
      .exec();
  }

  // SHA-256 of the raw token — deterministic, enables direct DB lookup without looping
  private hashToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  private async enforceSessionLimit(userId: string, newDeviceId: string): Promise<void> {
    const activeSessions = await this.refreshTokenModel
      .find({
        userId: new Types.ObjectId(userId),
        isRevoked: false,
        expiresAt: { $gt: new Date() },
      })
      .sort({ lastUsedAt: 1 }) // oldest first
      .exec();

    // If the same deviceId reconnects, revoke its old session before creating new
    const sameDeviceSession = activeSessions.find((s) => s.deviceId === newDeviceId);
    if (sameDeviceSession) {
      await this.refreshTokenModel.findByIdAndUpdate(sameDeviceSession._id, { isRevoked: true });
      return;
    }

    // Enforce max 4 unique devices
    if (activeSessions.length >= MAX_SESSIONS_PER_USER) {
      const oldest = activeSessions[0];
      await this.refreshTokenModel.findByIdAndUpdate(oldest._id, { isRevoked: true });
      this.logger.info({ userId, removedDevice: oldest.deviceId }, 'Oldest session evicted for new device');
    }
  }
}
