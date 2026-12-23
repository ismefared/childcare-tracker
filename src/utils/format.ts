import type {
  ConfigStatus,
  DoseRule,
  MedicationRecord,
  MedicationRecordStatus,
} from '@/types/domain';
import { MEDICATION_LABELS } from '@/types/domain';
import { formatLocalDate } from '@/utils/date';

export function formatDoseRule(rule: DoseRule): string {
  switch (rule.type) {
    case 'MG_PER_KG':
      return `${rule.doseMgPerKg} mg/kg`;
    case 'FIXED':
      return `Fixed ${rule.doseMg} mg`;
    case 'WEIGHT_BAND':
      return `Weight bands: ${rule.bands
        .map((band) => `${band.minWeightKg}–${band.maxWeightKg} kg → ${band.doseMg} mg`)
        .join('; ')}`;
    case 'AGE_BAND':
      return `Age bands: ${rule.bands
        .map((band) => `${band.minAgeMonths}–${band.maxAgeMonths} mo → ${band.doseMg} mg`)
        .join('; ')}`;
    case 'PRESCRIBED_ONLY':
      return 'Prescribed only (no automatic calculation)';
  }
}

export function formatConfigStatusLabel(status: ConfigStatus): string {
  switch (status) {
    case 'DRAFT':
      return 'Draft — not verified';
    case 'VERIFIED':
      return 'Verified — not active';
    case 'ACTIVE':
      return 'Active';
    case 'RETIRED':
      return 'Retired';
  }
}

export function formatRecordStatusLabel(status: MedicationRecordStatus): string {
  switch (status) {
    case 'CALCULATED':
      return 'Calculated only';
    case 'ADMINISTERED':
      return 'Administered';
    case 'NOT_ADMINISTERED':
      return 'Not administered';
    case 'CANCELLED':
      return 'Cancelled';
  }
}

export function toDateTimeLocalValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

export function downloadTextFile(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

function csvEscape(value: string): string {
  if (/[",\n\r]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function buildHistoryCsv(
  records: MedicationRecord[],
  childNameById: Map<string, string>,
): string {
  const headers = [
    'Record ID',
    'Child',
    'Medication',
    'Product',
    'Status',
    'Calculated at',
    'Calculated dose (mg)',
    'Calculated volume (ml)',
    'Administered at',
    'Administered dose (mg)',
    'Administered volume (ml)',
    'Weight (kg)',
    'Weight measured at',
    'Age (months)',
    'Configuration version',
    'Notes',
  ];
  const rows = records.map((record) =>
    [
      record.id,
      childNameById.get(record.childId) ?? '',
      MEDICATION_LABELS[record.medicationId],
      record.productName,
      formatRecordStatusLabel(record.status),
      record.calculatedAt,
      record.calculatedDoseMg !== undefined ? String(record.calculatedDoseMg) : '',
      record.calculatedVolumeMl !== undefined ? String(record.calculatedVolumeMl) : '',
      record.administeredAt ?? '',
      record.administeredDoseMg !== undefined ? String(record.administeredDoseMg) : '',
      record.administeredVolumeMl !== undefined ? String(record.administeredVolumeMl) : '',
      record.weightKg !== undefined ? String(record.weightKg) : '',
      record.weightMeasuredAt ?? '',
      String(record.ageMonths),
      record.clinicalConfigVersion ?? '',
      record.notes ?? '',
    ]
      .map(csvEscape)
      .join(','),
  );
  return [headers.join(','), ...rows].join('\n');
}

export function csvFileName(prefix: string, now: Date = new Date()): string {
  return `${prefix}-${formatLocalDate(now)}.csv`;
}
