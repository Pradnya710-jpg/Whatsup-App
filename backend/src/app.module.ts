import { Module } from '@nestjs/common';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import appConfig from './config/app.config';
import databaseConfig from './config/database.config';
import redisConfig from './config/redis.config';
import kafkaConfig from './config/kafka.config';
import jwtConfig from './config/jwt.config';
import awsConfig from './config/aws.config';
import { DatabaseModule } from './database/database.module';
import { RedisModule } from './redis/redis.module';
import { AuthModule } from './modules/auth/auth.module';
import { UserModule } from './modules/user/user.module';
import { ContactModule } from './modules/contact/contact.module';
import { ChatModule } from './modules/chat/chat.module';
import { WebsocketModule } from './websocket/websocket.module';
import { MediaModule } from './modules/media/media.module';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { AppController } from './app.controller';

@Module({
  imports: [
    // ─── Config ────────────────────────────────────────────────────────────
    ConfigModule.forRoot({
      isGlobal: true,
      load: [appConfig, databaseConfig, redisConfig, kafkaConfig, jwtConfig, awsConfig],
      envFilePath: ['.env.local', '.env'],
    }),

    // ─── Pino Logger ───────────────────────────────────────────────────────
    LoggerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => {
        const isProd = config.get('app.nodeEnv') === 'production';
        return {
          pinoHttp: {
            level: config.get('app.logLevel', 'debug'),
            transport: isProd
              ? undefined
              : {
                  target: 'pino-pretty',
                  options: {
                    singleLine: true,
                    colorize: true,
                    translateTime: 'SYS:HH:MM:ss',
                    ignore: 'pid,hostname',
                  },
                },
            serializers: {
              req: (req) => ({
                method: req.method,
                url: req.url,
                userAgent: req.headers['user-agent'],
              }),
              res: (res) => ({ statusCode: res.statusCode }),
            },
            redact: {
              paths: ['req.headers.authorization', 'req.body.password', 'req.body.code'],
              censor: '[REDACTED]',
            },
          },
        };
      },
    }),

    // ─── Rate Limiting ─────────────────────────────────────────────────────
    ThrottlerModule.forRootAsync({
      imports: [ConfigModule],
      inject: [ConfigService],
      useFactory: (config: ConfigService) => ({
        throttlers: [
          {
            ttl: config.get<number>('app.throttleTtl', 60000),
            limit: config.get<number>('app.throttleLimit', 100),
          },
        ],
      }),
    }),

    // ─── Scheduler ─────────────────────────────────────────────────────────
    ScheduleModule.forRoot(),

    // ─── Infrastructure ────────────────────────────────────────────────────
    DatabaseModule,
    RedisModule,

    // ─── Feature Modules ───────────────────────────────────────────────────
    AuthModule,
    UserModule,
    ContactModule,
    ChatModule,
    WebsocketModule,
    MediaModule,
    // PresenceModule,
    // StatusModule,
    // NotificationModule,
    // ReactionModule,
    // BlockModule,
    // SearchModule,
    // AnalyticsModule,
  ],
  controllers: [AppController],
  providers: [
    // Register JwtAuthGuard globally — every route is protected by default.
    // Use @Public() decorator to opt out on specific routes.
    { provide: APP_GUARD, useClass: JwtAuthGuard },
  ],
})
export class AppModule {}
