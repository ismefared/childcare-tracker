import { db } from '@/database/db';
import { getChild } from '@/database/repositories/children.repo';
import {
  getClinicalConfig,
  getConfigsByProduct,
} from '@/database/repositories/clinicalConfig.repo';
import { getLatestGrowth } from '@/database/repositories/growth.repo';
import {
  getMedicationRecord,
  listMedicationRecords,
} from '@/database/repositories/medication.repo';
import { getProduct } from '@/database/repositories/products.repo';
import { recordAudit } from '@/database/repositories/audit.repo';
import {
  calculateDose,
  type DoseCalculationFailure,
  type DoseCalculationResult,
  type DoseCalculationSuccess,
  type WeightInput,
} from '@/engine/dosage/engine';
import type {
  Child,
  ClinicalMedicationConfig,
  GrowthRecord,
  MedicationProduct,
  MedicationRecord,
} from '@/types/domain';
import { isFutureLocalDate } from '@/utils/date';
import { AppError } from '@/utils/errors';
import { newId, nowIso } from '@/utils/ids';

export type ConfigAvailability =
  | 'NO_CONFIGURATION'
  | 'UNVERIFIED_DRAFT'
  | 'VERIFIED_NOT_ACTIVE'
  | 'RETIRED'
  | 'ACTIVE';

export function getConfigAvailability(configs: ClinicalMedicationConfig[]): ConfigAvailability {
  if (configs.some((config) => config.status === 'ACTIVE')) return 'ACTIVE';
  if (configs.some((config) => config.status === 'DRAFT')) return 'UNVERIFIED_DRAFT';
  if (configs.some((config) => config.status === 'VERIFIED')) return 'VERIFIED_NOT_ACTIVE';
  if (configs.some((config) => config.status === 'RETIRED')) return 'RETIRED';
  return 'NO_CONFIGURATION';
}

export function availabilityMessage(state: ConfigAvailability): string {
  switch (state) {
    case 'NO_CONFIGURATION':
      return 'Medication calculation is currently unavailable because no clinical configuration exists for this product.';
    case 'UNVERIFIED_DRAFT':
      return 'Medication calculation is currently unavailable because its clinical configuration has not been verified.';
    case 'VERIFIED_NOT_ACTIVE':
      return 'Medication calculation is currently unavailable because its clinical configuration has not been activated.';
    case 'RETIRED':
      return 'Medication calculation is currently unavailable because its clinical configuration has been retired.';
    case 'ACTIVE':
      return '';
  }
}

export interface CalculatorContext {
  child: Child;
  product: MedicationProduct;
  configs: ClinicalMedicationConfig[];
  activeConfig?: ClinicalMedicationConfig;
  availability: ConfigAvailability;
  message: string;
  latestGrowth?: GrowthRecord;
  records: MedicationRecord[];
}

export async function getCalculatorContext(
  childId: string,
  productId: string,
): Promise<CalculatorContext> {
  const [child, product, configs, latestGrowth, records] = await Promise.all([
    getChild(childId),
    getProduct(productId),
    getConfigsByProduct(productId),
    getLatestGrowth(childId),
    listMedicationRecords({ childId }),
  ]);
  const activeConfig = configs.find((config) => config.status === 'ACTIVE');
  const availability = getConfigAvailability(configs);
  return {
    child,
    product,
    configs,
    activeConfig,
    availability,
    message: availabilityMessage(availability),
    latestGrowth,
    records,
  };
}

export interface CalculateMedicationInput {
  childId: string;
  productId: string;
  weight?: WeightInput;
  acknowledgeStaleWeight?: boolean;
  contraindicationCodes?: string[];
  now?: Date;
}

export interface CalculateMedicationOutput {
  result: DoseCalculationResult;
  child: Child;
  product: MedicationProduct;
  activeConfig?: ClinicalMedicationConfig;
  latestGrowth?: GrowthRecord;
  availability: ConfigAvailability;
}

export async function calculateMedication(
  input: CalculateMedicationInput,
): Promise<CalculateMedicationOutput> {
  const now = input.now ?? new Date();
  const context = await getCalculatorContext(input.childId, input.productId);

  if (!context.activeConfig) {
    const failure: DoseCalculationFailure = {
      ok: false,
      code: 'CONFIG_NOT_ACTIVE',
      message: context.message,
    };
    return { ...context, result: failure };
  }

  const weight: WeightInput | undefined =
    input.weight ??
    (context.latestGrowth
      ? {
          weightKg: context.latestGrowth.weightKg,
          measuredAt: context.latestGrowth.measuredAt,
          recordId: context.latestGrowth.id,
        }
      : undefined);

  const result = calculateDose({
    config: context.activeConfig,
    child: context.child,
    asOf: now,
    weight,
    acknowledgeStaleWeight: input.acknowledgeStaleWeight,
    contraindicationCodes: input.contraindicationCodes,
    recentRecords: context.records,
  });

  return { ...context, result };
}

export interface SaveCalculationInput {
  childId: string;
  configId: string;
  result: DoseCalculationSuccess;
  notes?: string;
  episodeId?: string;
}

export async function saveCalculation(input: SaveCalculationInput): Promise<MedicationRecord> {
  if (!input.result.ok) {
    throw new AppError('CALCULATION_BLOCKED', 'A blocked calculation cannot be saved.');
  }
  const config = await getClinicalConfig(input.configId);
  if (config.status !== 'ACTIVE') {
    throw new AppError(
      'CONFIG_NOT_ACTIVE',
      'This calculation used a configuration that is no longer active. Recalculate before saving.',
    );
  }
  const timestamp = nowIso();
  const record: MedicationRecord = {
    id: newId('med'),
    childId: input.childId,
    medicationId: config.medicationId,
    productId: config.productId,
    productName: config.productName,
    activeIngredient: config.activeIngredient,
    concentrationMg: config.concentrationMg,
    concentrationVolumeMl: config.concentrationVolumeMl,
    weightKg: input.result.weightKg,
    weightMeasuredAt: input.result.weightMeasuredAt,
    ageMonths: Number(input.result.ageMonths.toFixed(4)),
    calculatedDoseMg: input.result.doseMg,
    calculatedDoseMgUnrounded: input.result.doseMgUnrounded,
    calculatedVolumeMl: input.result.volumeMl,
    calculatedVolumeMlUnrounded: input.result.volumeMlUnrounded,
    status: 'CALCULATED',
    calculatedAt: timestamp,
    clinicalConfigId: config.id,
    clinicalConfigVersion: config.version,
    doseRuleSnapshot: JSON.stringify(config.doseRule),
    episodeId: input.episodeId || undefined,
    notes: input.notes?.trim() || undefined,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  await db.transaction('rw', db.medicationRecords, db.auditEvents, async () => {
    await db.medicationRecords.add(record);
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: record.id,
      action: 'CREATE',
      newValue: {
        childId: record.childId,
        medicationId: record.medicationId,
        status: record.status,
        calculatedDoseMg: record.calculatedDoseMg,
        calculatedVolumeMl: record.calculatedVolumeMl,
        clinicalConfigVersion: record.clinicalConfigVersion,
      },
    });
  });
  return record;
}

function assertNotSuperseded(record: MedicationRecord): void {
  if (record.supersededById) {
    throw new AppError(
      'RECORD_SUPERSEDED',
      'This record has been superseded by a correction. Edit the corrected record instead.',
    );
  }
}

function validateAdministeredTime(value: string, now: Date): void {
  const time = new Date(value).getTime();
  if (Number.isNaN(time)) {
    throw new AppError('VALIDATION', 'Administration time is not valid.');
  }
  if (time > now.getTime()) {
    throw new AppError('VALIDATION', 'Administration time cannot be in the future.');
  }
}

export interface RecordAdministrationInput {
  administeredAt?: string;
  administeredDoseMg?: number;
  administeredVolumeMl?: number;
  notes?: string;
  acknowledgeDifferentDose?: boolean;
}

export async function recordAdministration(
  recordId: string,
  input: RecordAdministrationInput,
  now: Date = new Date(),
): Promise<MedicationRecord> {
  return db.transaction('rw', db.medicationRecords, db.auditEvents, async () => {
    const record = await getMedicationRecord(recordId);
    assertNotSuperseded(record);
    if (record.status !== 'CALCULATED') {
      throw new AppError(
        'RECORD_STATUS',
        `Only a CALCULATED record can be confirmed as administered. Current status: ${record.status}.`,
      );
    }

    const administeredAt = input.administeredAt ?? now.toISOString();
    validateAdministeredTime(administeredAt, now);

    const administeredDoseMg = input.administeredDoseMg ?? record.calculatedDoseMg;
    const administeredVolumeMl = input.administeredVolumeMl ?? record.calculatedVolumeMl;
    if (administeredDoseMg === undefined || administeredVolumeMl === undefined) {
      throw new AppError('VALIDATION', 'Administered dose and volume are required.');
    }
    if (!Number.isFinite(administeredDoseMg) || administeredDoseMg <= 0) {
      throw new AppError('VALIDATION', 'Administered dose must be a positive number.');
    }
    if (!Number.isFinite(administeredVolumeMl) || administeredVolumeMl <= 0) {
      throw new AppError('VALIDATION', 'Administered volume must be a positive number.');
    }

    const calculatedDose = record.calculatedDoseMg ?? 0;
    const calculatedVolume = record.calculatedVolumeMl ?? 0;
    const differs =
      Math.abs(administeredDoseMg - calculatedDose) > 1e-6 ||
      Math.abs(administeredVolumeMl - calculatedVolume) > 1e-6;
    if (differs) {
      if (!input.acknowledgeDifferentDose) {
        throw new AppError(
          'ADMINISTERED_DIFFERS',
          'The administered dose or volume differs from the calculated value. Confirm this difference explicitly.',
        );
      }
      if (!input.notes?.trim()) {
        throw new AppError(
          'VALIDATION',
          'A reason in notes is required when the administered dose differs from the calculated value.',
        );
      }
    }

    const updated: MedicationRecord = {
      ...record,
      status: 'ADMINISTERED',
      administeredAt,
      administeredRecordedAt: now.toISOString(),
      administeredDoseMg,
      administeredVolumeMl,
      notes: input.notes?.trim() || record.notes,
      updatedAt: nowIso(),
    };
    await db.medicationRecords.put(updated);
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: record.id,
      action: 'UPDATE',
      previousValue: { status: record.status },
      newValue: {
        status: 'ADMINISTERED',
        administeredAt,
        administeredDoseMg,
        administeredVolumeMl,
      },
    });
    return updated;
  });
}

export async function markNotAdministered(recordId: string): Promise<MedicationRecord> {
  return setCalculatedStatusTransition(recordId, 'NOT_ADMINISTERED');
}

export async function cancelRecord(recordId: string): Promise<MedicationRecord> {
  return setCalculatedStatusTransition(recordId, 'CANCELLED');
}

async function setCalculatedStatusTransition(
  recordId: string,
  status: 'NOT_ADMINISTERED' | 'CANCELLED',
): Promise<MedicationRecord> {
  return db.transaction('rw', db.medicationRecords, db.auditEvents, async () => {
    const record = await getMedicationRecord(recordId);
    assertNotSuperseded(record);
    if (record.status !== 'CALCULATED') {
      throw new AppError('RECORD_STATUS', 'Only a CALCULATED record can be updated.');
    }
    const updated: MedicationRecord = { ...record, status, updatedAt: nowIso() };
    await db.medicationRecords.put(updated);
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: record.id,
      action: 'UPDATE',
      previousValue: { status: record.status },
      newValue: { status },
    });
    return updated;
  });
}

export async function updateRecordNotes(
  recordId: string,
  notes: string,
): Promise<MedicationRecord> {
  return db.transaction('rw', db.medicationRecords, db.auditEvents, async () => {
    const record = await getMedicationRecord(recordId);
    const updated: MedicationRecord = {
      ...record,
      notes: notes.trim() || undefined,
      updatedAt: nowIso(),
    };
    await db.medicationRecords.put(updated);
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: record.id,
      action: 'UPDATE',
      previousValue: { notes: record.notes ?? null },
      newValue: { notes: updated.notes ?? null },
    });
    return updated;
  });
}

export interface CorrectRecordInput {
  administeredAt?: string;
  administeredDoseMg?: number;
  administeredVolumeMl?: number;
  notes?: string;
  reason: string;
}

/**
 * Corrections never mutate dose, concentration or timestamp fields in place.
 * A new linked record is created; the original is marked superseded and retained.
 */
export async function correctRecord(
  originalId: string,
  input: CorrectRecordInput,
  now: Date = new Date(),
): Promise<MedicationRecord> {
  if (!input.reason?.trim()) {
    throw new AppError('VALIDATION', 'A correction reason is required.');
  }
  return db.transaction('rw', db.medicationRecords, db.auditEvents, async () => {
    const original = await getMedicationRecord(originalId);
    const administeredAt = input.administeredAt ?? original.administeredAt;
    if (administeredAt) validateAdministeredTime(administeredAt, now);
    const administeredDoseMg = input.administeredDoseMg ?? original.administeredDoseMg;
    const administeredVolumeMl = input.administeredVolumeMl ?? original.administeredVolumeMl;
    if (administeredDoseMg !== undefined && (!Number.isFinite(administeredDoseMg) || administeredDoseMg <= 0)) {
      throw new AppError('VALIDATION', 'Administered dose must be a positive number.');
    }
    if (
      administeredVolumeMl !== undefined &&
      (!Number.isFinite(administeredVolumeMl) || administeredVolumeMl <= 0)
    ) {
      throw new AppError('VALIDATION', 'Administered volume must be a positive number.');
    }

    const timestamp = nowIso();
    const noteParts = [input.reason.trim(), input.notes?.trim()].filter(Boolean);
    const corrected: MedicationRecord = {
      ...original,
      id: newId('med'),
      correctedFromId: original.id,
      supersededById: undefined,
      administeredAt,
      administeredDoseMg,
      administeredVolumeMl,
      administeredRecordedAt: original.administeredRecordedAt ?? timestamp,
      notes: noteParts.join(' — '),
      createdAt: timestamp,
      updatedAt: timestamp,
    };
    const supersededOriginal: MedicationRecord = {
      ...original,
      supersededById: corrected.id,
      updatedAt: timestamp,
    };

    await db.medicationRecords.put(supersededOriginal);
    await db.medicationRecords.add(corrected);
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: original.id,
      action: 'UPDATE',
      previousValue: {
        status: original.status,
        administeredAt: original.administeredAt,
        administeredDoseMg: original.administeredDoseMg,
        administeredVolumeMl: original.administeredVolumeMl,
      },
      newValue: { supersededById: corrected.id },
    });
    await recordAudit({
      entityType: 'medicationRecord',
      entityId: corrected.id,
      action: 'CREATE',
      previousValue: { correctedFromId: original.id },
      newValue: {
        status: corrected.status,
        administeredAt: corrected.administeredAt,
        administeredDoseMg: corrected.administeredDoseMg,
        administeredVolumeMl: corrected.administeredVolumeMl,
      },
    });
    return corrected;
  });
}

export async function listRecordsForChild(childId: string): Promise<MedicationRecord[]> {
  return listMedicationRecords({ childId });
}

export async function getNextEligibleInfo(
  childId: string,
  productId: string,
): Promise<{ activeConfig?: ClinicalMedicationConfig; message: string }> {
  const context = await getCalculatorContext(childId, productId);
  return { activeConfig: context.activeConfig, message: context.message };
}

export function dateIsFuture(date: string, now: Date = new Date()): boolean {
  return isFutureLocalDate(date, now);
}
