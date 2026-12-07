import {
  DomainError,
  can,
  forbidden,
  unauthenticated,
  type Permission,
} from '@ijb/shared';
import { DEFAULT_TIMEZONE } from '@ijb/shared';
import type { Actor } from '@ijb/shared';
export type { Actor };


export interface ServiceContext {
  actor: Actor | null;
  now: Date;
  timeZone: string;
}

export function makeContext(actor: Actor | null, opts: { now?: Date; timeZone?: string } = {}): ServiceContext {
  return {
    actor,
    now: opts.now ?? new Date(),
    timeZone: opts.timeZone ?? process.env.PLATFORM_TIMEZONE ?? DEFAULT_TIMEZONE,
  };
}

/** Assert that a signed-in, active actor holds a permission. Returns the actor (narrowed). */
export function authorize(ctx: ServiceContext, permission: Permission): Actor {
  const actor = ctx.actor;
  if (!actor) throw unauthenticated();
  if (actor.status !== 'ACTIVE') throw forbidden('Your account is suspended. Contact the platform owner.');
  if (!can(actor.role, permission)) throw forbidden();
  return actor;
}

export function requireSignedIn(ctx: ServiceContext): Actor {
  if (!ctx.actor) throw unauthenticated();
  if (ctx.actor.status !== 'ACTIVE') throw forbidden('Your account is suspended. Contact the platform owner.');
  return ctx.actor;
}

export function requireCompanyId(actor: Actor): string {
  if (!actor.companyId) throw forbidden('Your account is not linked to a company.');
  return actor.companyId;
}

export function requireCareerOfficeId(actor: Actor): string {
  if (!actor.careerOfficeId) throw forbidden('Your account is not linked to a career office.');
  return actor.careerOfficeId;
}

export { DomainError };
