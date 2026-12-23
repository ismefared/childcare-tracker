import { db } from '@/database/db';
import type { AuditAction, AuditEvent } from '@/types/domain';
import { newId, nowIso } from '@/utils/ids';

export interface AuditInput {
  entityType: string;
  entityId: string;
  action: AuditAction;
  previousValue?: unknown;
  newValue?: unknown;
}

export async function recordAudit(input: AuditInput): Promise<AuditEvent> {
  const event: AuditEvent = {
    id: newId('aud'),
    entityType: input.entityType,
    entityId: input.entityId,
    action: input.action,
    previousValue: input.previousValue,
    newValue: input.newValue,
    timestamp: nowIso(),
  };
  await db.auditEvents.add(event);
  return event;
}

export async function listAuditEvents(options?: {
  entityType?: string;
  entityId?: string;
}): Promise<AuditEvent[]> {
  let events: AuditEvent[];
  if (options?.entityId) {
    events = await db.auditEvents.where('entityId').equals(options.entityId).toArray();
  } else {
    events = await db.auditEvents.toArray();
  }
  if (options?.entityType) {
    events = events.filter((event) => event.entityType === options.entityType);
  }
  return events.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
}
