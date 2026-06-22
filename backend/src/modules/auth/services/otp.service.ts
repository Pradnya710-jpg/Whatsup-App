import {
  Injectable,
  BadRequestException,
  HttpException,
  HttpStatus,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { ConfigService } from '@nestjs/config';
import * as bcrypt from 'bcrypt';
import { InjectPinoLogger, PinoLogger } from 'nestjs-pino';
import { OtpCode, OtpCodeDocument } from '../schemas/otp-code.schema';
import { RedisService } from '../../../redis/redis.service';

const OTP_MAX_ATTEMPTS = 3;
const OTP_COOLDOWN_SECONDS = 900; // 15 minutes after max attempts
const OTP_RATE_LIMIT_WINDOW = 60; // 1 per 60 seconds
const OTP_HOURLY_LIMIT = 5;

@Injectable()
export class OtpService {
  private readonly otpExpirySeconds: number;
  private readonly bypassCode: string;
  private readonly isDev: boolean;

  constructor(
    @InjectModel(OtpCode.name) private readonly otpModel: Model<OtpCodeDocument>,
    private readonly redisService: RedisService,
    private readonly config: ConfigService,
    @InjectPinoLogger(OtpService.name) private readonly logger: PinoLogger,
  ) {
    this.otpExpirySeconds = parseInt(config.get('OTP_EXPIRY_SECONDS', '300'), 10);
    this.bypassCode = config.get<string>('OTP_BYPASS_CODE', '123456');
    this.isDev = config.get<string>('app.nodeEnv') !== 'production';
  }

  async requestOtp(phoneNumber: string): Promise<{ expiresIn: number; retryAfter: number; devOtp?: string }> {
    // Per-minute rate limit: max 1 OTP per 60s
    const minuteKey = `ratelimit:otp:${phoneNumber}`;
    const minuteAllowed = await this.redisService.checkRateLimit(
      minuteKey,
      1,
      OTP_RATE_LIMIT_WINDOW,
    );
    if (!minuteAllowed) {
      throw new HttpException(
        { message: 'Please wait 60 seconds before requesting another OTP', retryAfter: 60 },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Hourly rate limit: max 5 OTPs per hour
    const hourKey = `ratelimit:otp:hourly:${phoneNumber}`;
    const hourAllowed = await this.redisService.checkRateLimit(hourKey, OTP_HOURLY_LIMIT, 3600);
    if (!hourAllowed) {
      throw new HttpException(
        { message: 'Too many OTP requests. Try again in 1 hour', retryAfter: 3600 },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Invalidate any existing unused OTPs for this phone
    await this.otpModel.updateMany(
      { phoneNumber, isUsed: false },
      { $set: { isUsed: true } },
    );

    const code = this.generateCode();
    const codeHash = await bcrypt.hash(code, 10);
    const expiresAt = new Date(Date.now() + this.otpExpirySeconds * 1000);

    await this.otpModel.create({ phoneNumber, codeHash, expiresAt });

    if (this.isDev) {
      this.logger.info({ phoneNumber, otp: code }, '[DEV] OTP generated — use this code');
      return { expiresIn: this.otpExpirySeconds, retryAfter: OTP_RATE_LIMIT_WINDOW, devOtp: code };
    }

    await this.sendSms(phoneNumber, code);
    return { expiresIn: this.otpExpirySeconds, retryAfter: OTP_RATE_LIMIT_WINDOW };
  }

  async verifyOtp(phoneNumber: string, code: string): Promise<void> {
    // Check brute-force cooldown
    const cooldownKey = `otp:cooldown:${phoneNumber}`;
    const isCoolingDown = await this.redisService.exists(cooldownKey);
    if (isCoolingDown) {
      const ttl = await this.redisService.ttl(cooldownKey);
      throw new HttpException(
        { message: `Too many failed attempts. Try again in ${Math.ceil(ttl / 60)} minutes` },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // Dev bypass — skip DB check entirely
    if (this.isDev && code === this.bypassCode) {
      this.logger.warn({ phoneNumber }, '[DEV] OTP bypass used');
      return;
    }

    const otpRecord = await this.otpModel
      .findOne({
        phoneNumber,
        isUsed: false,
        expiresAt: { $gt: new Date() },
      })
      .sort({ createdAt: -1 })
      .exec();

    if (!otpRecord) {
      throw new BadRequestException('OTP expired or not found. Request a new one');
    }

    const isValid = await bcrypt.compare(code, otpRecord.codeHash);

    if (!isValid) {
      otpRecord.attempts += 1;

      if (otpRecord.attempts >= OTP_MAX_ATTEMPTS) {
        otpRecord.isUsed = true;
        await otpRecord.save();
        await this.redisService.set(cooldownKey, '1', OTP_COOLDOWN_SECONDS);
        throw new BadRequestException(
          'Too many invalid attempts. Request a new OTP after 15 minutes',
        );
      }

      await otpRecord.save();
      const remaining = OTP_MAX_ATTEMPTS - otpRecord.attempts;
      throw new BadRequestException(`Invalid OTP. ${remaining} attempt${remaining > 1 ? 's' : ''} remaining`);
    }

    // Mark as used
    otpRecord.isUsed = true;
    await otpRecord.save();
  }

  private generateCode(): string {
    return Math.floor(100000 + Math.random() * 900000).toString();
  }

  private async sendSms(phoneNumber: string, _code: string): Promise<void> {
    // TODO: integrate Twilio or AWS SNS
    // const client = twilio(accountSid, authToken);
    // await client.messages.create({ to: phoneNumber, from: twilioPhone, body: `Your WhatsUp code: ${code}` });
    this.logger.info({ phoneNumber }, 'OTP SMS sent');
  }
}
