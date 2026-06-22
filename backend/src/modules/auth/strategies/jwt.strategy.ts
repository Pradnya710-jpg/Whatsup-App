import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { ConfigService } from '@nestjs/config';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { RedisService } from '../../../redis/redis.service';
import { User, UserDocument, AccountStatus } from '../schemas/user.schema';
import { JwtPayload } from '../../../common/decorators/current-user.decorator';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    config: ConfigService,
    private readonly redisService: RedisService,
    @InjectModel(User.name) private readonly userModel: Model<UserDocument>,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: config.get<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: JwtPayload): Promise<JwtPayload> {
    // Fast path: check Redis blacklist first (avoids DB hit for revoked tokens)
    const isRevoked = await this.redisService.exists(`session:revoked:${payload.jti}`);
    if (isRevoked) {
      throw new UnauthorizedException('Token has been revoked');
    }

    // Verify user is still active — cached in Redis to reduce DB load
    const cached = await this.redisService.hget(`session:${payload.sub}`, 'accountStatus');
    if (cached) {
      if (cached !== AccountStatus.ACTIVE) {
        throw new UnauthorizedException('Account is inactive');
      }
      return payload;
    }

    // Cache miss — query DB and populate cache
    const user = await this.userModel
      .findById(payload.sub)
      .select('accountStatus')
      .lean()
      .exec();

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    if (user.accountStatus !== AccountStatus.ACTIVE) {
      throw new UnauthorizedException('Account is suspended or deleted');
    }

    // Cache for 15 minutes (matches access token lifetime)
    await this.redisService.hmset(`session:${payload.sub}`, {
      accountStatus: user.accountStatus,
    });
    await this.redisService.expire(`session:${payload.sub}`, 900);

    return payload;
  }
}
