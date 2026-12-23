import { db } from '@/database/db';
import type {
  CanonicalIngredient,
  MedicationRecord,
  MedicationRecordStatus,
} from '@/types/domain';
import { formatLocalDate } from '@/utils/date';
import { AppError } from '@/utils/errors';

export interface MedicationFilter {
  childId?: string;
  medicationId?: CanonicalIngredient;
  status?: MedicationRecordStatus;
  fromDate?: string;
  toDate?: string;
  episodeId?: string;
}

export async function listMedicationRecords(
  filter: MedicationFilter = {},
): Promise<MedicationRecord[]> {
  let records: MedicationRecord[];
  if (filter.childId) {
    records = await db.medicationRecords.where('childId').equals(filter.childId).toArray();
  } else {
    records = await db.medicationRecords.toArray();
  }
  return records
    .filter((record) => {
      if (filter.medicationId && record.medicationId !== filter.medicationId) return false;
      if (filter.status && record.status !== filter.status) return false;
      if (filter.episodeId && record.episodeId !== filter.episodeId) return false;
      if (filter.fromDate || filter.toDate) {
        const datePart = formatLocalDate(new Date(record.calculatedAt));
        if (filter.fromDate && datePart < filter.fromDate) return false;
        if (filter.toDate && datePart > filter.toDate) return false;
      }
      return true;
    })
    .sort((a, b) => b.calculatedAt.localeCompare(a.calculatedAt));
}

export async function getMedicationRecord(id: string): Promise<MedicationRecord> {
  const record = await db.medicationRecords.get(id);
  if (!record) throw new AppError('RECORD_NOT_FOUND', 'Medication record could not be found.');
  return record;
}
