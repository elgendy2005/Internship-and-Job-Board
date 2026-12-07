import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';
import { randomUUID } from 'node:crypto';
import { ApiExceptionFilter, CsrfGuard, OwnerWriteRateLimitGuard, RolesGuard, SessionGuard } from './http/guards';
import { AuthController } from './modules/auth.controller';
import { HealthController } from './modules/health.controller';
import { JourneyController } from './modules/journey.controller';
import { OwnerController, OwnerJourneyController } from './modules/owner.controller';
import { ApplicationsController, MeController, PublicController } from './modules/public.controller';
import { RecruiterController } from './modules/recruiter.controller';
import { ReviewController } from './modules/review.controller';

@Module({
  imports: [
    LoggerModule.forRoot({
      pinoHttp: {
        level: process.env.LOG_LEVEL ?? (process.env.NODE_ENV === 'test' ? 'silent' : 'info'),
        genReqId: (req, res) => {
          const incoming = req.headers['x-request-id'];
          const id = typeof incoming === 'string' && /^[\w-]{8,64}$/.test(incoming) ? incoming : randomUUID();
          res.setHeader('X-Request-Id', id);
          return id;
        },
        // Never log credentials, cookies or OAuth codes.
        redact: ['req.headers.cookie', 'req.headers.authorization', 'res.headers["set-cookie"]', 'req.query.code', 'req.query.state'],
        autoLogging: { ignore: (req) => req.url === '/api/health' },
        serializers: {
          req: (req: { id: string; method: string; url: string }) => ({ id: req.id, method: req.method, url: req.url.split('?')[0] }),
          res: (res: { statusCode: number }) => ({ statusCode: res.statusCode }),
        },
      },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    PublicController,
    MeController,
    ApplicationsController,
    RecruiterController,
    ReviewController,
    OwnerController,
    OwnerJourneyController,
    JourneyController,
  ],
  providers: [
    // Order matters: resolve the session first, then CSRF, then role checks, then owner write limits.
    { provide: APP_GUARD, useClass: SessionGuard },
    { provide: APP_GUARD, useClass: CsrfGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_GUARD, useClass: OwnerWriteRateLimitGuard },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
