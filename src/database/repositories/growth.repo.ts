import { db } from '@/database/db';
import type { GrowthRecord, MeasurementType } from '@/types/domain';
import { isFutureLocalDate, isValidDateString } from '@/utils/date';
import { AppError } from '@/utils/errors';
import { newId, nowIso } from '@/utils/ids';
import { recordAudit } from './audit.repo';

export interface GrowthInput {
  childId: string;
  measuredAt: string;
  weightKg: number;
  heightCm?: number;
  measurementType: MeasurementType;
  notes?: string;
}

function validateGrowth(input: {
  measuredAt: string;
  weightKg: number;
  heightCm?: number;
  measurementType: MeasurementType;
}): void {
  if (!isValidDateString(input.measuredAt)) {
    throw new AppError('VALIDATION', 'Measurement date must be a valid date.');
  }
  if (isFutureLocalDate(input.measuredAt)) {
    throw new AppError('VALIDATION', 'Measurement date cannot be in the future.');
  }
  if (!Number.isFinite(input.weightKg) || input.weightKg <= 0) {
    throw new AppError('VALIDATION', 'Weight must be a positive number in kilograms.');
  }
  if (
    input.heightCm !== undefined &&
    (!Number.isFinite(input.heightCm) || input.heightCm <= 0)
  ) {
    throw new AppError('VALIDATION', 'Height must be a positive number in centimetres when provided.');
  }
  if (input.measurementType !== 'STANDING_HEIGHT' && input.measurementType !== 'RECUMBENT_LENGTH') {
    throw new AppError('VALIDATION', 'Measurement type is invalid.');
  }
}

export async function listGrowthByChild(childId: string): Promise<GrowthRecord[]> {
  const records = await db.growthRecords.where('childId').equals(childId).toArray();
  return records.sort((a, b) => {
    const dateCompare = a.measuredAt.localeCompare(b.measuredAt);
    return dateCompare !== 0 ? dateCompare : a.createdAt.localeCompare(b.createdAt);
  });
}

export async function getLatestGrowth(childId: string): Promise<GrowthRecord | undefined> {
  const records = await listGrowthByChild(childId);
  return records.length > 0 ? records[records.length - 1] : undefined;
}

export async function createGrowth(input: GrowthInput): Promise<GrowthRecord> {
  validateGrowth(input);
  const timestamp = nowIso();
  const record: GrowthRecord = {
    id: newId('growth'),
    childId: input.childId,
    measuredAt: input.measuredAt,
    weightKg: input.weightKg,
    heightCm: input.heightCm,
    measurementType: input.measurementType,
    notes: input.notes?.trim() || undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await db.transaction('rw', db.children, db.growthRecords, db.auditEvents, async () => {
    const child = await db.children.get(input.childId);
    if (!child) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
    await db.growthRecords.add(record);
    await recordAudit({
      entityType: 'growthRecord',
      entityId: record.id,
      action: 'CREATE',
      newValue: {
        childId: record.childId,
        measuredAt: record.measuredAt,
        weightKg: record.weightKg,
        heightCm: record.heightCm,
      },
    });
  });
  return record;
}

/** Corrects a measurement with an audit trail; never overwrites silently. */
export async function updateGrowth(
  id: string,
  patch: Partial<Pick<GrowthInput, 'measuredAt' | 'weightKg' | 'heightCm' | 'measurementType' | 'notes'>>,
): Promise<GrowthRecord> {
  return db.transaction('rw', db.growthRecords, db.auditEvents, async () => {
    const existing = await db.growthRecords.get(id);
    if (!existing) throw new AppError('GROWTH_NOT_FOUND', 'Growth record could not be found.');

    const merged = {
      measuredAt: patch.measuredAt ?? existing.measuredAt,
      weightKg: patch.weightKg ?? existing.weightKg,
      heightCm: patch.heightCm !== undefined ? patch.heightCm : existing.heightCm,
      measurementType: patch.measurementType ?? existing.measurementType,
    };
    validateGrowth(merged);

    const updated: GrowthRecord = {
      ...existing,
      ...merged,
      notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
      updatedAt: nowIso(),
    };
    await db.growthRecords.put(updated);
    await recordAudit({
      entityType: 'growthRecord',
      entityId: id,
      action: 'UPDATE',
      previousValue: {
        measuredAt: existing.measuredAt,
        weightKg: existing.weightKg,
        heightCm: existing.heightCm,
        measurementType: existing.measurementType,
        notes: existing.notes,
      },
      newValue: {
        measuredAt: updated.measuredAt,
        weightKg: updated.weightKg,
        heightCm: updated.heightCm,
        measurementType: updated.measurementType,
        notes: updated.notes,
      },
    });
    return updated;
  });
}

export async function deleteGrowth(id: string): Promise<void> {
  await db.transaction('rw', db.growthRecords, db.auditEvents, async () => {
    const existing = await db.growthRecords.get(id);
    if (!existing) throw new AppError('GROWTH_NOT_FOUND', 'Growth record could not be found.');
    await db.growthRecords.delete(id);
    await recordAudit({
      entityType: 'growthRecord',
      entityId: id,
      action: 'DELETE',
      previousValue: {
        childId: existing.childId,
        measuredAt: existing.measuredAt,
        weightKg: existing.weightKg,
        heightCm: existing.heightCm,
        measurementType: existing.measurementType,
        notes: existing.notes,
      },
    });
  });
}
