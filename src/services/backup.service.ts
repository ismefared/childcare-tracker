import { z } from 'zod';

import { db } from '@/database/db';
import {
  APP_NAME,
  APP_VERSION,
  DB_SCHEMA_VERSION,
  type BackupData,
  type BackupEnvelope,
} from '@/types/domain';
import { AppError } from '@/utils/errors';

export const MAX_BACKUP_BYTES = 20 * 1024 * 1024; // 20 MB

const canonicalIngredientSchema = z.enum(['PARACETAMOL', 'IBUPROFEN', 'CETIRIZINE']);
const formulationSchema = z.enum(['ORAL_SUSPENSION', 'ORAL_SOLUTION', 'ORAL_SYRUP']);

const doseRuleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MG_PER_KG'), doseMgPerKg: z.number() }),
  z.object({
    type: z.literal('WEIGHT_BAND'),
    bands: z.array(
      z.object({
        minWeightKg: z.number(),
        maxWeightKg: z.number(),
        doseMg: z.number(),
      }),
    ),
  }),
  z.object({
    type: z.literal('AGE_BAND'),
    bands: z.array(
      z.object({
        minAgeMonths: z.number(),
        maxAgeMonths: z.number(),
        doseMg: z.number(),
      }),
    ),
  }),
  z.object({ type: z.literal('FIXED'), doseMg: z.number() }),
  z.object({ type: z.literal('PRESCRIBED_ONLY') }),
]);

const childSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  dateOfBirth: z.string(),
  gender: z.enum(['MALE', 'FEMALE', 'UNSPECIFIED']).optional(),
  allergies: z.array(z.string()),
  medicalConditions: z.array(z.string()),
  medicalNotes: z.string().optional(),
  photoDataUrl: z
    .string()
    .max(800_000)
    .regex(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/)
    .optional(),
  archived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const growthRecordSchema = z.object({
  id: z.string().min(1),
  childId: z.string().min(1),
  measuredAt: z.string(),
  weightKg: z.number(),
  heightCm: z.number().optional(),
  measurementType: z.enum(['STANDING_HEIGHT', 'RECUMBENT_LENGTH']),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const medicationProductSchema = z.object({
  id: z.string().min(1),
  medicationId: canonicalIngredientSchema,
  brandName: z.string().optional(),
  registrationNumber: z.string().optional(),
  activeIngredient: canonicalIngredientSchema,
  formulation: formulationSchema,
  concentrationMg: z.number(),
  concentrationVolumeMl: z.number(),
  measurementIncrementMl: z.number(),
  archived: z.boolean().optional().default(false),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const contraindicationSchema = z.object({
  code: z.string(),
  label: z.string(),
  severity: z.enum(['BLOCK', 'WARN']),
});

const clinicalConfigSchema = z.object({
  id: z.string().min(1),
  version: z.string(),
  medicationId: canonicalIngredientSchema,
  productId: z.string().min(1),
  productName: z.string(),
  activeIngredient: canonicalIngredientSchema,
  formulation: formulationSchema,
  concentrationMg: z.number(),
  concentrationVolumeMl: z.number(),
  measurementIncrementMl: z.number(),
  doseRule: doseRuleSchema,
  allowWeightBasedDosing: z.boolean().optional(),
  minimumAgeMonths: z.number().optional(),
  maximumAgeMonths: z.number().optional(),
  minimumWeightKg: z.number().optional(),
  maximumWeightKg: z.number().optional(),
  maximumSingleDoseMg: z.number().optional(),
  maximumSingleDoseMgPerKg: z.number().optional(),
  maximumDailyDoseMg: z.number().optional(),
  maximumDailyDoseMgPerKg: z.number().optional(),
  cumulativeWindow: z.enum(['ROLLING_24H', 'CALENDAR_DAY']),
  minimumIntervalHours: z.number().optional(),
  maximumAdministrationsPerDay: z.number().optional(),
  contraindications: z.array(contraindicationSchema),
  clinicalReference: z.string(),
  referenceVersion: z.string(),
  referenceNotes: z.string().optional(),
  verifiedBy: z.string().optional(),
  verifiedAt: z.string().optional(),
  verificationMethod: z.enum(['LEAFLET_ATTESTATION', 'PROFESSIONAL_REVIEW']).optional(),
  status: z.enum(['DRAFT', 'VERIFIED', 'ACTIVE', 'RETIRED']),
  supersedesId: z.string().optional(),
  supersededById: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const medicationRecordSchema = z.object({
  id: z.string().min(1),
  childId: z.string().min(1),
  medicationId: canonicalIngredientSchema,
  productId: z.string().optional(),
  productName: z.string(),
  activeIngredient: canonicalIngredientSchema,
  concentrationMg: z.number(),
  concentrationVolumeMl: z.number(),
  weightKg: z.number().optional(),
  weightMeasuredAt: z.string().optional(),
  ageMonths: z.number(),
  calculatedDoseMg: z.number().optional(),
  calculatedDoseMgUnrounded: z.number().optional(),
  calculatedVolumeMl: z.number().optional(),
  calculatedVolumeMlUnrounded: z.number().optional(),
  administeredDoseMg: z.number().optional(),
  administeredVolumeMl: z.number().optional(),
  status: z.enum(['CALCULATED', 'ADMINISTERED', 'NOT_ADMINISTERED', 'CANCELLED']),
  calculatedAt: z.string(),
  administeredAt: z.string().optional(),
  administeredRecordedAt: z.string().optional(),
  clinicalConfigId: z.string().optional(),
  clinicalConfigVersion: z.string().optional(),
  doseRuleSnapshot: z.string().optional(),
  episodeId: z.string().optional(),
  correctedFromId: z.string().optional(),
  supersededById: z.string().optional(),
  notes: z.string().optional(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const illnessEpisodeSchema = z.object({
  id: z.string().min(1),
  childId: z.string().min(1),
  startDate: z.string(),
  endDate: z.string().optional(),
  symptoms: z.array(z.string()).optional(),
  notes: z.string().optional(),
  createdAt: z.string(),
});

const auditEventSchema = z.object({
  id: z.string().min(1),
  entityType: z.string(),
  entityId: z.string(),
  action: z.enum([
    'CREATE',
    'UPDATE',
    'ARCHIVE',
    'RESTORE',
    'DELETE',
    'VERIFY',
    'ACTIVATE',
    'RETIRE',
  ]),
  previousValue: z.unknown().optional(),
  newValue: z.unknown().optional(),
  timestamp: z.string(),
});

const backupDataSchema = z.object({
  children: z.array(childSchema),
  growthRecords: z.array(growthRecordSchema),
  medicationProducts: z.array(medicationProductSchema),
  clinicalConfigs: z.array(clinicalConfigSchema),
  medicationRecords: z.array(medicationRecordSchema),
  illnessEpisodes: z.array(illnessEpisodeSchema),
  auditEvents: z.array(auditEventSchema),
});

const backupEnvelopeSchema = z.object({
  appName: z.string(),
  appVersion: z.string(),
  schemaVersion: z.number().int(),
  exportedAt: z.string(),
  checksum: z.string(),
  data: backupDataSchema,
});

export async function sha256Hex(text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest('SHA-256', encoded);
  return Array.from(new Uint8Array(digest))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export async function collectBackupData(): Promise<BackupData> {
  const [
    children,
    growthRecords,
    medicationProducts,
    clinicalConfigs,
    medicationRecords,
    illnessEpisodes,
    auditEvents,
  ] = await Promise.all([
    db.children.toArray(),
    db.growthRecords.toArray(),
    db.medicationProducts.toArray(),
    db.clinicalConfigs.toArray(),
    db.medicationRecords.toArray(),
    db.illnessEpisodes.toArray(),
    db.auditEvents.toArray(),
  ]);
  return {
    children,
    growthRecords,
    medicationProducts,
    clinicalConfigs,
    medicationRecords,
    illnessEpisodes,
    auditEvents,
  };
}

export async function buildBackup(): Promise<BackupEnvelope> {
  const data = await collectBackupData();
  const checksum = await sha256Hex(JSON.stringify(data));
  return {
    appName: APP_NAME,
    appVersion: APP_VERSION,
    schemaVersion: DB_SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    checksum,
    data,
  };
}

export function backupFileName(now: Date = new Date()): string {
  const date = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(
    now.getDate(),
  ).padStart(2, '0')}`;
  return `childcare-backup-${date}.json`;
}

export interface BackupSummary {
  children: number;
  growthRecords: number;
  medicationProducts: number;
  clinicalConfigs: number;
  medicationRecords: number;
  illnessEpisodes: number;
  auditEvents: number;
}

export interface RestorePreview {
  envelope: BackupEnvelope;
  summary: BackupSummary;
  warnings: string[];
}

function findDuplicateIds(items: { id: string }[]): string[] {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const item of items) {
    if (seen.has(item.id)) duplicates.add(item.id);
    seen.add(item.id);
  }
  return [...duplicates];
}

export function summarizeBackupData(data: BackupData): BackupSummary {
  return {
    children: data.children.length,
    growthRecords: data.growthRecords.length,
    medicationProducts: data.medicationProducts.length,
    clinicalConfigs: data.clinicalConfigs.length,
    medicationRecords: data.medicationRecords.length,
    illnessEpisodes: data.illnessEpisodes.length,
    auditEvents: data.auditEvents.length,
  };
}

function validateRelationships(data: BackupData): string[] {
  const warnings: string[] = [];
  const childIds = new Set(data.children.map((child) => child.id));
  const productIds = new Set(data.medicationProducts.map((product) => product.id));
  const configIds = new Set(data.clinicalConfigs.map((config) => config.id));
  const episodeIds = new Set(data.illnessEpisodes.map((episode) => episode.id));

  for (const record of data.growthRecords) {
    if (!childIds.has(record.childId)) {
      throw new AppError(
        'BACKUP_INVALID_RELATIONSHIPS',
        'Backup invalid: a growth record references a child that is not in the backup.',
      );
    }
  }
  for (const record of data.medicationRecords) {
    if (!childIds.has(record.childId)) {
      throw new AppError(
        'BACKUP_INVALID_RELATIONSHIPS',
        'Backup invalid: a medication record references a child that is not in the backup.',
      );
    }
    if (record.productId && !productIds.has(record.productId)) {
      warnings.push(
        `Medication record ${record.id} references a product missing from the backup; the snapshot values are still preserved.`,
      );
    }
    if (record.clinicalConfigId && !configIds.has(record.clinicalConfigId)) {
      warnings.push(
        `Medication record ${record.id} references a clinical configuration missing from the backup; the snapshot values are still preserved.`,
      );
    }
    if (record.episodeId && !episodeIds.has(record.episodeId)) {
      warnings.push(
        `Medication record ${record.id} references an illness episode missing from the backup.`,
      );
    }
  }
  for (const config of data.clinicalConfigs) {
    if (!productIds.has(config.productId)) {
      throw new AppError(
        'BACKUP_INVALID_RELATIONSHIPS',
        'Backup invalid: a clinical configuration references a medication product that is not in the backup.',
      );
    }
  }
  for (const episode of data.illnessEpisodes) {
    if (!childIds.has(episode.childId)) {
      throw new AppError(
        'BACKUP_INVALID_RELATIONSHIPS',
        'Backup invalid: an illness episode references a child that is not in the backup.',
      );
    }
  }
  return warnings;
}

export async function parseBackupText(text: string): Promise<RestorePreview> {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_BACKUP_BYTES) {
    throw new AppError('BACKUP_TOO_LARGE', 'Backup file is larger than the 20 MB limit.');
  }
  if (!text.trim()) {
    throw new AppError('BACKUP_INVALID_JSON', 'Backup file is empty.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new AppError('BACKUP_INVALID_JSON', 'Backup file is not valid JSON.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new AppError('BACKUP_INVALID_FORMAT', 'Backup file does not match the expected format.');
  }

  const raw = parsed as Record<string, unknown>;
  if (typeof raw.schemaVersion !== 'number') {
    throw new AppError('BACKUP_INVALID_FORMAT', 'Backup file is missing its schema version.');
  }
  if (raw.schemaVersion !== DB_SCHEMA_VERSION) {
    throw new AppError(
      'BACKUP_UNSUPPORTED_VERSION',
      `Unsupported backup schema version ${String(raw.schemaVersion)}. This application supports version ${DB_SCHEMA_VERSION}.`,
    );
  }
  if (typeof raw.checksum !== 'string' || !raw.data || typeof raw.data !== 'object') {
    throw new AppError('BACKUP_INVALID_FORMAT', 'Backup file is missing its data or checksum.');
  }

  const expectedChecksum = await sha256Hex(JSON.stringify(raw.data));
  if (expectedChecksum !== raw.checksum) {
    throw new AppError(
      'BACKUP_CHECKSUM_MISMATCH',
      'Backup file integrity check failed. The file may be corrupted or was modified after export.',
    );
  }

  let envelope: BackupEnvelope;
  try {
    envelope = backupEnvelopeSchema.parse(raw) as BackupEnvelope;
  } catch {
    throw new AppError(
      'BACKUP_INVALID_FORMAT',
      'Backup file format or data types are invalid. No data was changed.',
    );
  }

  const duplicateTables: [string, { id: string }[]][] = [
    ['children', envelope.data.children],
    ['growthRecords', envelope.data.growthRecords],
    ['medicationProducts', envelope.data.medicationProducts],
    ['clinicalConfigs', envelope.data.clinicalConfigs],
    ['medicationRecords', envelope.data.medicationRecords],
    ['illnessEpisodes', envelope.data.illnessEpisodes],
    ['auditEvents', envelope.data.auditEvents],
  ];
  for (const [table, items] of duplicateTables) {
    const duplicates = findDuplicateIds(items);
    if (duplicates.length > 0) {
      throw new AppError(
        'BACKUP_DUPLICATE_IDS',
        `Backup invalid: duplicate IDs found in ${table}: ${duplicates.slice(0, 5).join(', ')}.`,
      );
    }
  }

  const warnings = validateRelationships(envelope.data);
  return { envelope, summary: summarizeBackupData(envelope.data), warnings };
}

/** Full replace restore in a single transaction. Existing data is never silently merged. */
export async function restoreFromEnvelope(envelope: BackupEnvelope): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.children,
      db.growthRecords,
      db.medicationProducts,
      db.clinicalConfigs,
      db.medicationRecords,
      db.illnessEpisodes,
      db.auditEvents,
    ],
    async () => {
      await Promise.all([
        db.children.clear(),
        db.growthRecords.clear(),
        db.medicationProducts.clear(),
        db.clinicalConfigs.clear(),
        db.medicationRecords.clear(),
        db.illnessEpisodes.clear(),
        db.auditEvents.clear(),
      ]);
      await db.children.bulkAdd(envelope.data.children);
      await db.growthRecords.bulkAdd(envelope.data.growthRecords);
      await db.medicationProducts.bulkAdd(envelope.data.medicationProducts);
      await db.clinicalConfigs.bulkAdd(envelope.data.clinicalConfigs);
      await db.medicationRecords.bulkAdd(envelope.data.medicationRecords);
      await db.illnessEpisodes.bulkAdd(envelope.data.illnessEpisodes);
      await db.auditEvents.bulkAdd(envelope.data.auditEvents);
    },
  );
}

export async function clearAllData(): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.children,
      db.growthRecords,
      db.medicationProducts,
      db.clinicalConfigs,
      db.medicationRecords,
      db.illnessEpisodes,
      db.auditEvents,
    ],
    async () => {
      await Promise.all([
        db.children.clear(),
        db.growthRecords.clear(),
        db.medicationProducts.clear(),
        db.clinicalConfigs.clear(),
        db.medicationRecords.clear(),
        db.illnessEpisodes.clear(),
        db.auditEvents.clear(),
      ]);
    },
  );
}
