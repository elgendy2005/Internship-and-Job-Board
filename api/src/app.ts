import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module';
import { env } from './config/env';

/** Builds the HTTP application (used by main.ts and by the HTTP tests). */
export async function createApp(opts: { logger?: boolean } = {}): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: true, logger: opts.logger === false ? false : undefined });
  app.useLogger(app.get(Logger));
  app.setGlobalPrefix('api');
  // Behind the Next.js rewrite proxy (and Docker networking): trust private-network hops only.
  app.set('trust proxy', 'loopback, linklocal, uniquelocal');
  app.disable('x-powered-by');
  app.use(
    helmet({
      contentSecurityPolicy: { directives: { defaultSrc: ["'none'"], connectSrc: ["'self'"], frameAncestors: ["'none'"], imgSrc: ["'self'", 'data:'], styleSrc: ["'self'", "'unsafe-inline'"], scriptSrc: ["'self'", "'unsafe-inline'"] } },
      crossOriginResourcePolicy: { policy: 'same-site' },
    }),
  );
  app.use(cookieParser());
  app.useBodyParser('json', { limit: '256kb' });
  app.enableShutdownHooks();

  if (!env().isProduction || env().API_DOCS === 'true') {
    const config = new DocumentBuilder()
      .setTitle('Internship & Job Board API')
      .setDescription(
        'REST API for the Internship & Job Board (SET 312, Group 2). Authentication is an httpOnly session cookie set by ' +
          '/api/auth/callback/google. State-changing requests must send the header "X-IJB-CSRF: 1". ' +
          'Errors always have the shape { "error": { "code", "message", "fieldErrors"? } }.',
      )
      .setVersion('0.3.0')
      .addCookieAuth('ijb_session')
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), { jsonDocumentUrl: 'api/docs/openapi.json' });
  }
  return app;
}
