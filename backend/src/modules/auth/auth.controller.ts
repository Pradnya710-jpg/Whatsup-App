import {
  Controller,
  Post,
  Get,
  Delete,
  Body,
  Param,
  HttpCode,
  HttpStatus,
  Req,
} from '@nestjs/common';
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from '@nestjs/swagger';
import { Request } from 'express';
import { AuthService } from './auth.service';
import { RequestOtpDto } from './dto/request-otp.dto';
import { VerifyOtpDto } from './dto/verify-otp.dto';
import { RefreshTokenDto } from './dto/refresh-token.dto';
import {
  TokenPairResponseDto,
  VerifyOtpResponseDto,
  SessionResponseDto,
} from './dto/session-response.dto';
import { Public } from '../../common/decorators/public.decorator';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  // ─── POST /auth/request-otp ──────────────────────────────────────────────
  @Public()
  @Post('request-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Request OTP for phone number verification' })
  @ApiResponse({ status: 200, description: 'OTP sent successfully' })
  @ApiResponse({ status: 429, description: 'Rate limit exceeded' })
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req: Request) {
    const result = await this.authService.requestOtp(dto);
    return {
      success: true,
      data: { message: 'OTP sent successfully', ...result },
    };
  }

  // ─── POST /auth/verify-otp ───────────────────────────────────────────────
  @Public()
  @Post('verify-otp')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Verify OTP and receive JWT token pair' })
  @ApiResponse({ status: 200, type: VerifyOtpResponseDto })
  @ApiResponse({ status: 400, description: 'Invalid or expired OTP' })
  @ApiResponse({ status: 429, description: 'Too many attempts' })
  async verifyOtp(@Body() dto: VerifyOtpDto, @Req() req: Request) {
    const ipAddress = this.getIp(req);
    const userAgent = req.headers['user-agent'] ?? 'unknown';
    const data = await this.authService.verifyOtp(dto, ipAddress, userAgent);
    return { success: true, data };
  }

  // ─── POST /auth/refresh ──────────────────────────────────────────────────
  @Public()
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate refresh token and get a new token pair' })
  @ApiResponse({ status: 200, type: TokenPairResponseDto })
  @ApiResponse({ status: 401, description: 'Invalid or expired refresh token' })
  async refresh(@Body() dto: RefreshTokenDto, @Req() req: Request) {
    const ipAddress = this.getIp(req);
    const userAgent = req.headers['user-agent'] ?? 'unknown';
    const data = await this.authService.refresh(dto.refreshToken, ipAddress, userAgent);
    return { success: true, data };
  }

  // ─── POST /auth/logout ───────────────────────────────────────────────────
  @Post('logout')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Logout current device — revokes this session' })
  @ApiResponse({ status: 200, description: 'Logged out successfully' })
  async logout(@CurrentUser() user: JwtPayload) {
    await this.authService.logout(user.sub, user.jti);
    return { success: true, data: { message: 'Logged out successfully' } };
  }

  // ─── POST /auth/logout-all ───────────────────────────────────────────────
  @Post('logout-all')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Logout all devices — revokes every session' })
  @ApiResponse({ status: 200, description: 'All sessions revoked' })
  async logoutAll(@CurrentUser() user: JwtPayload) {
    const result = await this.authService.logoutAll(user.sub, user.jti);
    return {
      success: true,
      data: { message: 'All sessions revoked', ...result },
    };
  }

  // ─── GET /auth/sessions ──────────────────────────────────────────────────
  @Get('sessions')
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'List all active sessions for the current user' })
  @ApiResponse({ status: 200, type: [SessionResponseDto] })
  async getSessions(@CurrentUser() user: JwtPayload) {
    const data = await this.authService.getSessions(user.sub, user.jti);
    return { success: true, data };
  }

  // ─── DELETE /auth/sessions/:sessionId ───────────────────────────────────
  @Delete('sessions/:sessionId')
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth('access-token')
  @ApiOperation({ summary: 'Revoke a specific device session' })
  @ApiParam({ name: 'sessionId', description: 'Session ID from GET /auth/sessions' })
  @ApiResponse({ status: 200, description: 'Session revoked' })
  async revokeSession(
    @Param('sessionId') sessionId: string,
    @CurrentUser() user: JwtPayload,
  ) {
    await this.authService.revokeSession(sessionId, user.sub);
    return { success: true, data: { message: 'Session revoked' } };
  }

  private getIp(req: Request): string {
    const forwarded = req.headers['x-forwarded-for'];
    if (typeof forwarded === 'string') return forwarded.split(',')[0].trim();
    return req.socket.remoteAddress ?? 'unknown';
  }
}
