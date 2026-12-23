import { db } from '@/database/db';
import type { IllnessEpisode } from '@/types/domain';
import { isFutureLocalDate, isValidDateString } from '@/utils/date';
import { AppError } from '@/utils/errors';
import { newId, nowIso } from '@/utils/ids';
import { recordAudit } from './audit.repo';

export interface EpisodeInput {
  childId: string;
  startDate: string;
  endDate?: string;
  symptoms?: string[];
  notes?: string;
}

function validateEpisode(input: Pick<EpisodeInput, 'startDate' | 'endDate'>): void {
  if (!isValidDateString(input.startDate)) {
    throw new AppError('VALIDATION', 'Episode start date must be a valid date.');
  }
  if (isFutureLocalDate(input.startDate)) {
    throw new AppError('VALIDATION', 'Episode start date cannot be in the future.');
  }
  if (input.endDate !== undefined) {
    if (!isValidDateString(input.endDate)) {
      throw new AppError('VALIDATION', 'Episode end date must be a valid date.');
    }
    if (isFutureLocalDate(input.endDate)) {
      throw new AppError('VALIDATION', 'Episode end date cannot be in the future.');
    }
    if (input.endDate < input.startDate) {
      throw new AppError('VALIDATION', 'Episode end date cannot be before the start date.');
    }
  }
}

export async function listEpisodes(childId: string): Promise<IllnessEpisode[]> {
  const episodes = await db.illnessEpisodes.where('childId').equals(childId).toArray();
  return episodes.sort((a, b) => b.startDate.localeCompare(a.startDate));
}

export async function getEpisode(id: string): Promise<IllnessEpisode> {
  const episode = await db.illnessEpisodes.get(id);
  if (!episode) throw new AppError('EPISODE_NOT_FOUND', 'Illness episode could not be found.');
  return episode;
}

export async function createEpisode(input: EpisodeInput): Promise<IllnessEpisode> {
  validateEpisode(input);
  const episode: IllnessEpisode = {
    id: newId('episode'),
    childId: input.childId,
    startDate: input.startDate,
    endDate: input.endDate,
    symptoms: (input.symptoms ?? []).map((item) => item.trim()).filter(Boolean),
    notes: input.notes?.trim() || undefined,
    createdAt: nowIso(),
  };
  await db.transaction('rw', db.children, db.illnessEpisodes, db.auditEvents, async () => {
    const child = await db.children.get(input.childId);
    if (!child) throw new AppError('CHILD_NOT_FOUND', 'Child profile could not be found.');
    await db.illnessEpisodes.add(episode);
    await recordAudit({
      entityType: 'illnessEpisode',
      entityId: episode.id,
      action: 'CREATE',
      newValue: { childId: episode.childId, startDate: episode.startDate },
    });
  });
  return episode;
}

export async function updateEpisode(
  id: string,
  patch: Partial<Pick<EpisodeInput, 'startDate' | 'endDate' | 'symptoms' | 'notes'>>,
): Promise<IllnessEpisode> {
  return db.transaction('rw', db.illnessEpisodes, db.auditEvents, async () => {
    const existing = await db.illnessEpisodes.get(id);
    if (!existing) throw new AppError('EPISODE_NOT_FOUND', 'Illness episode could not be found.');
    const merged = {
      startDate: patch.startDate ?? existing.startDate,
      endDate: patch.endDate !== undefined ? patch.endDate : existing.endDate,
    };
    validateEpisode(merged);
    const updated: IllnessEpisode = {
      ...existing,
      ...merged,
      symptoms:
        patch.symptoms !== undefined
          ? patch.symptoms.map((item) => item.trim()).filter(Boolean)
          : existing.symptoms,
      notes: patch.notes !== undefined ? patch.notes.trim() || undefined : existing.notes,
    };
    await db.illnessEpisodes.put(updated);
    await recordAudit({
      entityType: 'illnessEpisode',
      entityId: id,
      action: 'UPDATE',
      previousValue: { startDate: existing.startDate, endDate: existing.endDate },
      newValue: { startDate: updated.startDate, endDate: updated.endDate },
    });
    return updated;
  });
}

export async function deleteEpisode(id: string): Promise<void> {
  await db.transaction(
    'rw',
    db.illnessEpisodes,
    db.medicationRecords,
    db.auditEvents,
    async () => {
      const existing = await db.illnessEpisodes.get(id);
      if (!existing) throw new AppError('EPISODE_NOT_FOUND', 'Illness episode could not be found.');
      const linked = await db.medicationRecords.where('episodeId').equals(id).toArray();
      for (const record of linked) {
        await db.medicationRecords.put({ ...record, episodeId: undefined, updatedAt: nowIso() });
      }
      await db.illnessEpisodes.delete(id);
      await recordAudit({
        entityType: 'illnessEpisode',
        entityId: id,
        action: 'DELETE',
        previousValue: { startDate: existing.startDate, unlinkedRecords: linked.length },
      });
    },
  );
}
