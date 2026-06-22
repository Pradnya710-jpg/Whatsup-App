import { Injectable } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { User, UserDocument } from './schemas/user.schema';
import { OtpService } from './services/otp.service';
import { TokenService, TokenPair, DeviceInfo } from './services/token.service';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';

@Injectable()
export class AuthService {
  constructor(
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
    private readonly otpService: OtpService,
    private readonly tokenService: TokenService,
    @InjectPinoLogger(AuthService.name) private readonly logger: PinoLogger,
  ) {}

  async requestOtp(dto: RequestOtpDto) {
    return this.otpService.requestOtp(dto.phoneNumber);
  }

  async verifyOtp(dto: VerifyOtpDto, ipAddress: string, userAgent: string) {
    // Throws if OTP is invalid — propagates 400/429 directly
    await this.otpService.verifyOtp(dto.phoneNumber, dto.code);

    // Find or create user
    let user = await this.userModel
      .findOne({ phoneNumber: dto.phoneNumber })
      .exec();

    const isNewUser = !user;

    if (!user) {
      user = await this.userModel.create({
        phoneNumber: dto.phoneNumber,
        countryCode: dto.countryCode,
        isVerified: true,
      });
      this.logger.info({ userId: user._id, phoneNumber: dto.phoneNumber }, 'New user registered');
    } else {
      this.logger.info({ userId: user._id }, 'Existing user logged in');
    }

    const device: DeviceInfo = {
      deviceId: dto.deviceId,
      deviceName: dto.deviceName,
      deviceType: dto.deviceType,
      ipAddress,
      userAgent,
    };

    const tokens = await this.tokenService.generateTokenPair(
      (user._id as { toString(): string }).toString(),
      user.phoneNumber,
      device,
    );

    return {
      ...tokens,
      isNewUser,
      user: {
        id: user._id,
        phoneNumber: user.phoneNumber,
        name: user.name ?? null,
        isProfileComplete: Boolean(user.name),
      },
    };
  }

  async refresh(rawRefreshToken: string, ipAddress: string, userAgent: string): Promise<TokenPair> {
    return this.tokenService.rotateRefreshToken(rawRefreshToken, { ipAddress, userAgent });
  }

  async logout(userId: string, jti: string): Promise<void> {
    await this.tokenService.revokeAccessToken(jti);
    this.logger.info({ userId }, 'User logged out');
  }

  async logoutAll(userId: string, jti: string): Promise<{ sessionsRevoked: number }> {
    const sessionsRevoked = await this.tokenService.revokeAllUserSessions(userId, jti);
    return { sessionsRevoked };
  }

  async getSessions(userId: string, currentJti: string) {
    const sessions = await this.tokenService.getActiveSessions(userId);
    return sessions.map((s) => ({
      sessionId: s._id,
      deviceId: s.deviceId,
      deviceName: s.deviceName,
      deviceType: s.deviceType,
      ipAddress: s.ipAddress ?? null,
      lastUsedAt: s.lastUsedAt,
      createdAt: (s as unknown as { createdAt: Date }).createdAt,
      // Mark the session that matches the current JWT's jti
      isCurrent: s.jti === currentJti,
    }));
  }

  async revokeSession(sessionId: string, userId: string): Promise<void> {
    return this.tokenService.revokeSession(sessionId, userId);
  }
}
