import { Test, TestingModule } from '@nestjs/testing';
import { getModelToken } from '@nestjs/mongoose';
import { BadRequestException } from '@nestjs/common';
import { AuthService } from './auth.service';
import { OtpService } from './services/otp.service';
import { TokenService } from './services/token.service';
import { User } from './schemas/user.schema';
import { PinoLogger, getLoggerToken } from 'nestjs-pino';
import { DeviceType } from './schemas/refresh-token.schema';

// ─── Mocks ───────────────────────────────────────────────────────────────────

const mockUser = {
  _id: '64abc123def456',
  phoneNumber: '+919876543210',
  countryCode: '+91',
  name: 'John Doe',
  isVerified: true,
  accountStatus: 'active',
  toString: () => '64abc123def456',
};

const mockUserModel = {
  findOne: jest.fn().mockReturnValue({
    exec: jest.fn().mockResolvedValue(mockUser),
  }),
  create: jest.fn().mockResolvedValue(mockUser),
};

const mockOtpService = {
  requestOtp: jest.fn().mockResolvedValue({ expiresIn: 300, retryAfter: 60 }),
  verifyOtp: jest.fn().mockResolvedValue(undefined),
};

const mockTokenPair = {
  accessToken: 'eyJ.access.token',
  refreshToken: 'raw-refresh-token',
  expiresIn: 900,
};

const mockTokenService = {
  generateTokenPair: jest.fn().mockResolvedValue(mockTokenPair),
  rotateRefreshToken: jest.fn().mockResolvedValue(mockTokenPair),
  revokeAccessToken: jest.fn().mockResolvedValue(undefined),
  revokeAllUserSessions: jest.fn().mockResolvedValue(3),
  getActiveSessions: jest.fn().mockResolvedValue([
    {
      _id: 'session-id-1',
      deviceId: 'device-uuid-1',
      deviceName: 'Chrome on Windows',
      deviceType: DeviceType.WEB,
      ipAddress: '127.0.0.1',
      lastUsedAt: new Date(),
      createdAt: new Date(),
      jti: 'current-jti',
    },
  ]),
  revokeSession: jest.fn().mockResolvedValue(undefined),
};

const mockLogger = {
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
};

// ─── Test Suite ──────────────────────────────────────────────────────────────

describe('AuthService', () => {
  let service: AuthService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        AuthService,
        { provide: getModelToken(User.name), useValue: mockUserModel },
        { provide: OtpService, useValue: mockOtpService },
        { provide: TokenService, useValue: mockTokenService },
        { provide: getLoggerToken(AuthService.name), useValue: mockLogger },
      ],
    }).compile();

    service = module.get<AuthService>(AuthService);
    jest.clearAllMocks();
  });

  // ─── requestOtp ──────────────────────────────────────────────────────────

  describe('requestOtp', () => {
    it('should delegate to OtpService and return expiry info', async () => {
      mockOtpService.requestOtp.mockResolvedValueOnce({ expiresIn: 300, retryAfter: 60 });
      const result = await service.requestOtp({ phoneNumber: '+919876543210', countryCode: '+91' });
      expect(mockOtpService.requestOtp).toHaveBeenCalledWith('+919876543210');
      expect(result).toEqual({ expiresIn: 300, retryAfter: 60 });
    });
  });

  // ─── verifyOtp ───────────────────────────────────────────────────────────

  describe('verifyOtp', () => {
    const dto = {
      phoneNumber: '+919876543210',
      countryCode: '+91',
      code: '123456',
      deviceId: '550e8400-e29b-41d4-a716-446655440000',
      deviceName: 'Chrome on Windows',
      deviceType: DeviceType.WEB,
    };

    it('should return tokens for an existing user', async () => {
      mockUserModel.findOne.mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(mockUser) });

      const result = await service.verifyOtp(dto, '127.0.0.1', 'Mozilla/5.0');

      expect(mockOtpService.verifyOtp).toHaveBeenCalledWith('+919876543210', '123456');
      expect(mockTokenService.generateTokenPair).toHaveBeenCalled();
      expect(result.isNewUser).toBe(false);
      expect(result.accessToken).toBe('eyJ.access.token');
      expect(result.user.phoneNumber).toBe('+919876543210');
    });

    it('should create a new user if phone is not registered', async () => {
      mockUserModel.findOne.mockReturnValueOnce({ exec: jest.fn().mockResolvedValue(null) });
      mockUserModel.create.mockResolvedValueOnce({ ...mockUser, name: undefined });

      const result = await service.verifyOtp(dto, '127.0.0.1', 'Mozilla/5.0');

      expect(mockUserModel.create).toHaveBeenCalledWith(
        expect.objectContaining({ phoneNumber: '+919876543210', isVerified: true }),
      );
      expect(result.isNewUser).toBe(true);
      expect(result.user.isProfileComplete).toBe(false);
    });

    it('should propagate error when OTP is invalid', async () => {
      mockOtpService.verifyOtp.mockRejectedValueOnce(
        new BadRequestException('Invalid OTP. 2 attempts remaining'),
      );

      await expect(service.verifyOtp(dto, '127.0.0.1', 'test')).rejects.toThrow(
        'Invalid OTP. 2 attempts remaining',
      );
      expect(mockUserModel.findOne).not.toHaveBeenCalled();
    });
  });

  // ─── refresh ─────────────────────────────────────────────────────────────

  describe('refresh', () => {
    it('should delegate to TokenService.rotateRefreshToken', async () => {
      const result = await service.refresh('raw-token', '127.0.0.1', 'Mozilla/5.0');
      expect(mockTokenService.rotateRefreshToken).toHaveBeenCalledWith('raw-token', {
        ipAddress: '127.0.0.1',
        userAgent: 'Mozilla/5.0',
      });
      expect(result).toEqual(mockTokenPair);
    });
  });

  // ─── logout ──────────────────────────────────────────────────────────────

  describe('logout', () => {
    it('should revoke the access token JTI', async () => {
      await service.logout('user-id', 'jti-123');
      expect(mockTokenService.revokeAccessToken).toHaveBeenCalledWith('jti-123');
    });
  });

  // ─── logoutAll ───────────────────────────────────────────────────────────

  describe('logoutAll', () => {
    it('should revoke all sessions and return the count', async () => {
      mockTokenService.revokeAllUserSessions.mockResolvedValueOnce(3);
      const result = await service.logoutAll('user-id', 'jti-123');
      expect(result).toEqual({ sessionsRevoked: 3 });
    });
  });

  // ─── getSessions ─────────────────────────────────────────────────────────

  describe('getSessions', () => {
    it('should return sessions with isCurrent flag set for matching jti', async () => {
      const sessions = await service.getSessions('user-id', 'current-jti');
      expect(sessions[0].isCurrent).toBe(true);
      expect(sessions[0].sessionId).toBeDefined();
    });

    it('should set isCurrent=false for sessions that do not match the current jti', async () => {
      const sessions = await service.getSessions('user-id', 'different-jti');
      expect(sessions[0].isCurrent).toBe(false);
    });
  });

  // ─── revokeSession ───────────────────────────────────────────────────────

  describe('revokeSession', () => {
    it('should delegate to TokenService.revokeSession', async () => {
      await service.revokeSession('session-id', 'user-id');
      expect(mockTokenService.revokeSession).toHaveBeenCalledWith('session-id', 'user-id');
    });
  });
});
