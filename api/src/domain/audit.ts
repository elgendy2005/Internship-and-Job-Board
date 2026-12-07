import type { AuditAction } from '@ijb/shared';
import { AuditLog } from '@ijb/api/database';
import type { Actor } from './context';

export interface AuditEvent {
  action: AuditAction;
  targetType: string;
  targetId?: string | null;
  summary: string;
  metadata?: Record<string, unknown>;
}

/** Append-only audit trail of sensitive actions. Never stores secrets or tokens. */
export async function recordAudit(actor: Actor | null, event: AuditEvent): Promise<void> {
  await AuditLog.create({
    actorId: actor?.id ?? null,
    actorEmail: actor?.email ?? null,
    actorRole: actor?.role ?? null,
    action: event.action,
    targetType: event.targetType,
    targetId: event.targetId ?? null,
    summary: event.summary.slice(0, 300),
    metadata: event.metadata ?? {},
    at: new Date(),
  });
}
