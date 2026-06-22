import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import compression from 'compression';
import { AppModule } from './app.module';
import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, { bufferLogs: true });

  // ─── Pino Logger ─────────────────────────────────────────────────────────
  app.useLogger(app.get(Logger));

  const config = app.get(ConfigService);
  const port = config.get<number>('app.port', 3000);
  const prefix = config.get<string>('app.apiPrefix', 'api/v1');
  const isProd = config.get<string>('app.nodeEnv') === 'production';

  // ─── Security ────────────────────────────────────────────────────────────
  app.use(helmet());
  app.use(compression());
  app.enableCors({
    origin: config.get<string[]>('app.allowedOrigins'),
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization'],
  });

  // ─── API Prefix & Versioning ─────────────────────────────────────────────
  app.setGlobalPrefix(prefix);
  app.enableVersioning({ type: VersioningType.URI });

  // ─── Global Pipes ────────────────────────────────────────────────────────
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  // ─── Global Filters & Interceptors ───────────────────────────────────────
  app.useGlobalFilters(new HttpExceptionFilter());
  app.useGlobalInterceptors(new ResponseInterceptor());

  // ─── Swagger (dev only) ──────────────────────────────────────────────────
  if (!isProd) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('WhatsUp API')
      .setDescription('WhatsApp-like application REST API documentation')
      .setVersion('1.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'access-token',
      )
      .addTag('Auth', 'Authentication & session management')
      .addTag('Users', 'User profiles and contacts')
      .addTag('Chat', 'Conversations and messages')
      .addTag('Groups', 'Group management')
      .addTag('Status', 'Stories and status updates')
      .addTag('Media', 'File uploads and media')
      .addTag('Presence', 'Online/offline tracking')
      .addTag('Reactions', 'Message reactions')
      .addTag('Block', 'Block/unblock users')
      .addTag('Search', 'Search across entities')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  await app.listen(port);

  const appLogger = app.get(Logger);
  appLogger.log(`🚀 Server running on http://localhost:${port}/${prefix}`);
  if (!isProd) {
    appLogger.log(`📖 Swagger docs at http://localhost:${port}/docs`);
  }
}

bootstrap();
