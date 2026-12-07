import {
  Catch,
  HttpException,
  SetMetadata,
  type ArgumentsHost,
  type CanActivate,
  type ExceptionFilter,
  type ExecutionContext,
} from '@nestjs/common';
import { isDomainError, type Actor, type ApiErrorBody, type Role } from '@ijb/shared';
import type { Request, Response } from 'express';
import { consumeRateLimit, loadSessionActor, makeContext, RATE_LIMITS, type ServiceContext } from '@ijb/api/domain';
import { env } from '../config/env';
import { SESSION_COOKIE, SESSION_REFRESH_AFTER_S, clearSessionCookie, setSessionCookie, verifySession } from './session';

export type ApiRequest = Request & { actor?: Actor | null; id?: string | number };

/** The domain context for this request. The actor was loaded by SessionGuard, never from client input. */
export function ctxOf(req: Request): ServiceContext {
  return makeContext((req as ApiRequest).actor ?? null, { timeZone: env().PLATFORM_TIMEZONE });
}

/**
 * Global guard #1: resolve the session cookie into a fresh Actor from MongoDB.
 * It never rejects by itself: anonymous requests continue with actor=null and the
 * domain layer (authorize / scoped queries) decides what they may see.
 */
export class SessionGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ApiRequest>();
    const res = context.switchToHttp().getResponse<Response>();
    const token = (req.cookies as Record<string, string> | undefined)?.[SESSION_COOKIE];
    req.actor = null;
    if (!token) return true;
    const claims = await verifySession(token);
    const actor = claims ? await loadSessionActor(claims.uid, claims.sv) : null;
    if (!claims || !actor) {
      clearSessionCookie(res); // stale, tampered, suspended or bumped session version
      return true;
    }
    req.actor = actor;
    if (Date.now() / 1000 - claims.iat > SESSION_REFRESH_AFTER_S) await setSessionCookie(res, claims.uid, claims.sv);
    return true;
  }
}

const UNSAFE = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
export const CSRF_HEADER = 'x-ijb-csrf';

/**
 * Global guard #2: cross-site request protection for cookie-authenticated writes.
 * A custom header cannot be added by a cross-site form or by cross-origin fetch without
 * a CORS preflight (and the API answers no CORS), and a present Origin must be ours.
 */
export class CsrfGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    if (!UNSAFE.has(req.method)) return true;
    if (req.get(CSRF_HEADER) !== '1') throw new HttpException(errorBody('CSRF', 'Missing request verification header.'), 403);
    const origin = req.get('origin');
    if (origin && origin !== env().WEB_URL && origin !== env().CHANGELOG_URL) {
      throw new HttpException(errorBody('CSRF', 'Cross-site request blocked.'), 403);
    }
    return true;
  }
}

/** Global guard #4: every Owner write is rate limited per actor (on top of authorization). */
export class OwnerWriteRateLimitGuard implements CanActivate {
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const req = context.switchToHttp().getRequest<ApiRequest>();
    if (!UNSAFE.has(req.method) || !req.path.startsWith('/api/owner/') || !req.actor) return true;
    await consumeRateLimit('owner', req.actor.id, RATE_LIMITS.adminMutation);
    return true;
  }
}

const ROLES_KEY = 'ijb:roles';
/** Defence in depth on top of the domain checks: reject the wrong role before any work happens. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export class RolesGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const roles: Role[] | undefined =
      Reflect.getMetadata(ROLES_KEY, context.getHandler()) ?? Reflect.getMetadata(ROLES_KEY, context.getClass());
    if (!roles?.length) return true;
    const actor = context.switchToHttp().getRequest<ApiRequest>().actor;
    if (!actor) throw new HttpException(errorBody('UNAUTHENTICATED', 'Please sign in to continue.'), 401);
    if (actor.status !== 'ACTIVE') throw new HttpException(errorBody('FORBIDDEN', 'Your account is suspended. Contact the platform owner.'), 403);
    if (!roles.includes(actor.role)) throw new HttpException(errorBody('FORBIDDEN', 'You do not have permission to do that.'), 403);
    return true;
  }
}

export function errorBody(code: string, message: string, extra: Partial<ApiErrorBody['error']> = {}): ApiErrorBody {
  return { error: { code, message, ...extra } };
}

/**
 * Every error leaves the API in one shape. Domain errors carry safe messages; anything
 * unexpected is logged with the request id and answered with a generic 500.
 */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  catch(exception: unknown, host: ArgumentsHost): void {
    const req = host.switchToHttp().getRequest<ApiRequest>();
    const res = host.switchToHttp().getResponse<Response>();
    if (res.headersSent) return;
    const requestId = req.id != null ? String(req.id) : undefined;

    if (isDomainError(exception)) {
      res.status(exception.httpStatus).json(errorBody(exception.code, exception.message, { fieldErrors: exception.fieldErrors, requestId }));
      return;
    }
    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'object' && body && 'error' in body && typeof (body as ApiErrorBody).error === 'object') {
        res.status(status).json({ error: { ...(body as ApiErrorBody).error, requestId } });
        return;
      }
      const message = status === 404 ? 'Not found.' : status === 413 ? 'The upload is too large.' : exception.message;
      res.status(status).json(errorBody(status === 404 ? 'NOT_FOUND' : `HTTP_${status}`, message, { requestId }));
      return;
    }
    (req as { log?: { error: (o: unknown, m: string) => void } }).log?.error({ err: exception }, 'unhandled error');
    if (!(req as { log?: unknown }).log) console.error('[api] unhandled error', exception);
    res.status(500).json(errorBody('INTERNAL', 'Something went wrong. Please try again.', { requestId }));
  }
}
