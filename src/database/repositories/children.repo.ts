import { db } from '@/database/db';
import type { Child } from '@/types/domain';
import { isFutureLocalDate, isValidDateString } from '@/utils/date';
import { AppError } from '@/utils/errors';
import { isValidChildPhotoDataUrl } from '@/utils/image';
import { newId, nowIso } from '@/utils/ids';
import { recordAudit } from './audit.repo';

export interface ChildInput {
  name: string;
  dateOfBirth: string;
  gender?: Child['gender'];
  allergies?: string[];
  medicalConditions?: string[];
  medicalNotes?: string;
  /** Pass a data URL to set/change the photo, or null/empty to remove it. */
  photoDataUrl?: string | null;
}

function cleanStrings(values: string[] | undefined): string[] {
  if (!values) return [];
  return values.map((value) => value.trim()).filter(Boolean);
}

function validateChildInput(input: Partial<ChildInput>): void {
  if (input.name !== undefined && !input.name.trim()) {
    throw new AppError('VALIDATION', 'Child name is required.');
  }
  if (input.dateOfBirth !== undefined) {
    if (!isValidDateString(input.dateOfBirth)) {
      throw new AppError('VALIDATION', 'Date of birth must be a valid date.');
    }
    if (isFutureLocalDate(input.dateOfBirth)) {
      throw new AppError('VALIDATION', 'Date of birth cannot be in the future.');
    }
  }
  if (
    input.photoDataUrl !== undefined &&
    input.photoDataUrl !== null &&
    input.photoDataUrl !== '' &&
    !isValidChildPhotoDataUrl(input.photoDataUrl)
  ) {
    throw new AppError('VALIDATION', 'Child photo data is invalid.');
  }
  if (
    input.gender !== undefined &&
    input.gender !== 'MALE' &&
    input.gender !== 'FEMALE' &&
    input.gender !== 'UNSPECIFIED'
  ) {
    throw new AppError('VALIDATION', 'Gender selection is invalid.');
  }
}

export async function listChildren(includeArchived = false): Promise<Child[]> {
  const children = await db.children.toArray();
  return children
    .filter((child) => includeArchived || !child.archived)
    .sort((a, b) => a.name.localeCompare(b.name));
}

export async function getChild(id: string): Promise<Child> {
  const child = await db.children.get(id);
  if (!child) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
  return child;
}

export async function createChild(input: ChildInput): Promise<Child> {
  validateChildInput(input);
  const timestamp = nowIso();
  const child: Child = {
    id: newId('child'),
    name: input.name.trim(),
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    allergies: cleanStrings(input.allergies),
    medicalConditions: cleanStrings(input.medicalConditions),
    medicalNotes: input.medicalNotes?.trim() || undefined,
    photoDataUrl: input.photoDataUrl || undefined,
    archived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await db.transaction('rw', db.children, db.auditEvents, async () => {
    await db.children.add(child);
    await recordAudit({
      entityType: 'child',
      entityId: child.id,
      action: 'CREATE',
      newValue: { name: child.name, dateOfBirth: child.dateOfBirth },
    });
  });
  return child;
}

export async function updateChild(
  id: string,
  patch: Partial<ChildInput>,
): Promise<Child> {
  validateChildInput(patch);
  return db.transaction('rw', db.children, db.auditEvents, async () => {
    const existing = await db.children.get(id);
    if (!existing) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
    const updated: Child = {
      ...existing,
      name: patch.name !== undefined ? patch.name.trim() : existing.name,
      dateOfBirth: patch.dateOfBirth ?? existing.dateOfBirth,
      gender: patch.gender ?? existing.gender,
      allergies: patch.allergies !== undefined ? cleanStrings(patch.allergies) : existing.allergies,
      medicalConditions:
        patch.medicalConditions !== undefined
          ? cleanStrings(patch.medicalConditions)
          : existing.medicalConditions,
      medicalNotes:
        patch.medicalNotes !== undefined
          ? patch.medicalNotes.trim() || undefined
          : existing.medicalNotes,
      photoDataUrl:
        patch.photoDataUrl !== undefined
          ? patch.photoDataUrl || undefined
          : existing.photoDataUrl,
      updatedAt: nowIso(),
    };
    await db.children.put(updated);
    await recordAudit({
      entityType: 'child',
      entityId: id,
      action: 'UPDATE',
      previousValue: {
        name: existing.name,
        dateOfBirth: existing.dateOfBirth,
        allergies: existing.allergies,
        medicalConditions: existing.medicalConditions,
      },
      newValue: {
        name: updated.name,
        dateOfBirth: updated.dateOfBirth,
        allergies: updated.allergies,
        medicalConditions: updated.medicalConditions,
      },
    });
    return updated;
  });
}

export async function archiveChild(id: string): Promise<Child> {
  return db.transaction('rw', db.children, db.auditEvents, async () => {
    const existing = await db.children.get(id);
    if (!existing) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
    if (existing.archived) return existing;
    const updated: Child = { ...existing, archived: true, updatedAt: nowIso() };
    await db.children.put(updated);
    await recordAudit({
      entityType: 'child',
      entityId: id,
      action: 'ARCHIVE',
      previousValue: { archived: false },
      newValue: { archived: true },
    });
    return updated;
  });
}

export async function restoreChild(id: string): Promise<Child> {
  return db.transaction('rw', db.children, db.auditEvents, async () => {
    const existing = await db.children.get(id);
    if (!existing) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
    if (!existing.archived) return existing;
    const updated: Child = { ...existing, archived: false, updatedAt: nowIso() };
    await db.children.put(updated);
    await recordAudit({
      entityType: 'child',
      entityId: id,
      action: 'RESTORE',
      previousValue: { archived: true },
      newValue: { archived: false },
    });
    return updated;
  });
}

/**
 * Deletes the child in one transaction: profile, growth, medication records,
 * episodes and all audit events related to the child and those records.
 */
export async function deleteChild(id: string): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.children,
      db.growthRecords,
      db.medicationRecords,
      db.illnessEpisodes,
      db.auditEvents,
    ],
    async () => {
      const existing = await db.children.get(id);
      if (!existing) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');

      const growth = await db.growthRecords.where('childId').equals(id).toArray();
      const medications = await db.medicationRecords.where('childId').equals(id).toArray();
      const episodes = await db.illnessEpisodes.where('childId').equals(id).toArray();

      const relatedIds = new Set<string>([
        id,
        ...growth.map((record) => record.id),
        ...medications.map((record) => record.id),
        ...episodes.map((record) => record.id),
      ]);

      await db.growthRecords.where('childId').equals(id).delete();
      await db.medicationRecords.where('childId').equals(id).delete();
      await db.illnessEpisodes.where('childId').equals(id).delete();
      await db.children.delete(id);

      const audits = await db.auditEvents.toArray();
      const auditIdsToDelete = audits
        .filter((event) => relatedIds.has(event.entityId))
        .map((event) => event.id);
      if (auditIdsToDelete.length > 0) {
        await db.auditEvents.bulkDelete(auditIdsToDelete);
      }
    },
  );
}
