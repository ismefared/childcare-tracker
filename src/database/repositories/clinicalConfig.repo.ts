import { db } from '@/database/db';
import {
  canTransition,
  validateConfigFields,
  validateConfigForActivation,
  validateConfigForVerification,
} from '@/engine/clinical-config/validation';
import type {
  ClinicalMedicationConfig,
  ContraindicationRule,
  CumulativeWindow,
  DoseRule,
  VerificationMethod,
} from '@/types/domain';
import { AppError } from '@/utils/errors';
import { newId, nowIso } from '@/utils/ids';
import { recordAudit } from './audit.repo';
import { productDisplayName } from './products.repo';

export interface ClinicalConfigDraftInput {
  doseRule: DoseRule;
  allowWeightBasedDosing?: boolean;
  minimumAgeMonths?: number;
  maximumAgeMonths?: number;
  minimumWeightKg?: number;
  maximumWeightKg?: number;
  maximumSingleDoseMg?: number;
  maximumSingleDoseMgPerKg?: number;
  maximumDailyDoseMg?: number;
  maximumDailyDoseMgPerKg?: number;
  cumulativeWindow: CumulativeWindow;
  minimumIntervalHours?: number;
  maximumAdministrationsPerDay?: number;
  contraindications: ContraindicationRule[];
  clinicalReference: string;
  referenceVersion: string;
  referenceNotes?: string;
}

export interface VerificationInput {
  verifiedBy: string;
  verifiedAt: string;
  verificationMethod: VerificationMethod;
  clinicalReference: string;
  referenceVersion: string;
  referenceNotes?: string;
}

export interface ClinicalConfigUpdatePatch extends Partial<ClinicalConfigDraftInput> {
  status?: never;
}

function parseSemver(version: string): [number, number, number] {
  const match = /^(\d+)\.(\d+)\.(\d+)$/.exec(version.trim());
  if (!match) return [1, 0, 0];
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

function bumpMinor(version: string): string {
  const [major, minor] = parseSemver(version);
  return `${major}.${minor + 1}.0`;
}

export async function listClinicalConfigs(): Promise<ClinicalMedicationConfig[]> {
  const configs = await db.clinicalConfigs.toArray();
  return configs.sort(
    (a, b) =>
      a.medicationId.localeCompare(b.medicationId) ||
      a.productId.localeCompare(b.productId) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}

export async function getClinicalConfig(id: string): Promise<ClinicalMedicationConfig> {
  const config = await db.clinicalConfigs.get(id);
  if (!config) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
  return config;
}

export async function getConfigsByProduct(productId: string): Promise<ClinicalMedicationConfig[]> {
  const configs = await db.clinicalConfigs.where('productId').equals(productId).toArray();
  return configs.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function getActiveConfigForProduct(
  productId: string,
): Promise<ClinicalMedicationConfig | undefined> {
  const configs = await getConfigsByProduct(productId);
  return configs.find((config) => config.status === 'ACTIVE');
}

export async function nextConfigVersion(productId: string): Promise<string> {
  const configs = await getConfigsByProduct(productId);
  if (configs.length === 0) return '1.0.0';
  const sorted = [...configs].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return bumpMinor(sorted[0].version);
}

function cleanDraftFields(input: ClinicalConfigDraftInput): ClinicalConfigDraftInput {
  return {
    ...input,
    clinicalReference: input.clinicalReference?.trim() ?? '',
    referenceVersion: input.referenceVersion?.trim() ?? '',
    referenceNotes: input.referenceNotes?.trim() || undefined,
    contraindications: input.contraindications.map((item) => ({
      code: item.code.trim(),
      label: item.label.trim(),
      severity: item.severity,
    })),
  };
}

function throwIfErrors(errors: string[], fallbackCode: string): void {
  if (errors.length > 0) {
    throw new AppError(fallbackCode, errors.join(' '));
  }
}

export async function createDraftConfig(
  productId: string,
  input: ClinicalConfigDraftInput,
): Promise<ClinicalMedicationConfig> {
  const product = await db.medicationProducts.get(productId);
  if (!product) throw new AppError('PRODUCT_NOT_FOUND', 'Medication product could not be found.');
  if (product.archived) {
    throw new AppError('VALIDATION', 'Archived products cannot receive new configurations.');
  }
  const timestamp = nowIso();
  const existing = await getConfigsByProduct(productId);
  const active = existing.find((config) => config.status === 'ACTIVE');
  const version = await nextConfigVersion(productId);
  const draft: ClinicalMedicationConfig = {
    id: newId('config'),
    version,
    medicationId: product.medicationId,
    productId: product.id,
    productName: productDisplayName(product),
    activeIngredient: product.activeIngredient,
    formulation: product.formulation,
    // Snapshot of the product at draft creation; never mutated afterwards.
    concentrationMg: product.concentrationMg,
    concentrationVolumeMl: product.concentrationVolumeMl,
    measurementIncrementMl: product.measurementIncrementMl,
    ...cleanDraftFields(input),
    status: 'DRAFT',
    supersedesId: active?.id,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const errors = validateConfigFields(draft, { enforceCetirizineGuard: false });
  throwIfErrors(errors, 'CONFIG_INVALID');

  await db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    await db.clinicalConfigs.add(draft);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: draft.id,
      action: 'CREATE',
      newValue: {
        productId: draft.productId,
        version: draft.version,
        status: draft.status,
        doseRule: draft.doseRule,
      },
    });
  });
  return draft;
}

export async function updateDraftConfig(
  id: string,
  patch: ClinicalConfigUpdatePatch,
): Promise<ClinicalMedicationConfig> {
  return db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (existing.status !== 'DRAFT') {
      throw new AppError(
        'CONFIG_IMMUTABLE',
        'Only DRAFT configurations can be edited. Create a new version to change an active rule.',
      );
    }
    const patchValues = patch as Partial<ClinicalConfigDraftInput>;
    const pick = <K extends keyof ClinicalConfigDraftInput>(
      key: K,
      fallback: ClinicalConfigDraftInput[K],
    ): ClinicalConfigDraftInput[K] =>
      Object.prototype.hasOwnProperty.call(patch, key)
        ? (patchValues[key] as ClinicalConfigDraftInput[K])
        : fallback;

    const editable: ClinicalConfigDraftInput = {
      doseRule: patch.doseRule ?? existing.doseRule,
      allowWeightBasedDosing: pick('allowWeightBasedDosing', existing.allowWeightBasedDosing),
      minimumAgeMonths: pick('minimumAgeMonths', existing.minimumAgeMonths),
      maximumAgeMonths: pick('maximumAgeMonths', existing.maximumAgeMonths),
      minimumWeightKg: pick('minimumWeightKg', existing.minimumWeightKg),
      maximumWeightKg: pick('maximumWeightKg', existing.maximumWeightKg),
      maximumSingleDoseMg: pick('maximumSingleDoseMg', existing.maximumSingleDoseMg),
      maximumSingleDoseMgPerKg: pick('maximumSingleDoseMgPerKg', existing.maximumSingleDoseMgPerKg),
      maximumDailyDoseMg: pick('maximumDailyDoseMg', existing.maximumDailyDoseMg),
      maximumDailyDoseMgPerKg: pick('maximumDailyDoseMgPerKg', existing.maximumDailyDoseMgPerKg),
      cumulativeWindow: patch.cumulativeWindow ?? existing.cumulativeWindow,
      minimumIntervalHours: pick('minimumIntervalHours', existing.minimumIntervalHours),
      maximumAdministrationsPerDay: pick(
        'maximumAdministrationsPerDay',
        existing.maximumAdministrationsPerDay,
      ),
      contraindications: patch.contraindications ?? existing.contraindications,
      clinicalReference: pick('clinicalReference', existing.clinicalReference),
      referenceVersion: pick('referenceVersion', existing.referenceVersion),
      referenceNotes: pick('referenceNotes', existing.referenceNotes),
    };
    const updated: ClinicalMedicationConfig = {
      ...existing,
      ...cleanDraftFields(editable),
      updatedAt: nowIso(),
    };
    const errors = validateConfigFields(updated, { enforceCetirizineGuard: false });
    throwIfErrors(errors, 'CONFIG_INVALID');

    await db.clinicalConfigs.put(updated);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'UPDATE',
      previousValue: { doseRule: existing.doseRule, limits: limitSummary(existing) },
      newValue: { doseRule: updated.doseRule, limits: limitSummary(updated) },
    });
    return updated;
  });
}

export async function verifyConfig(id: string, verification: VerificationInput): Promise<ClinicalMedicationConfig> {
  return db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (!canTransition(existing.status, 'VERIFIED') || existing.status !== 'DRAFT') {
      throw new AppError('CONFIG_TRANSITION', `A ${existing.status} configuration cannot be verified.`);
    }
    const updated: ClinicalMedicationConfig = {
      ...existing,
      ...verification,
      verifiedBy: verification.verifiedBy.trim(),
      verifiedAt: verification.verifiedAt,
      clinicalReference: verification.clinicalReference.trim(),
      referenceVersion: verification.referenceVersion.trim(),
      referenceNotes: verification.referenceNotes?.trim() || undefined,
      status: 'VERIFIED',
      updatedAt: nowIso(),
    };
    const errors = validateConfigForVerification(updated);
    throwIfErrors(errors, 'CONFIG_INVALID');

    await db.clinicalConfigs.put(updated);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'VERIFY',
      previousValue: { status: existing.status },
      newValue: {
        status: updated.status,
        verifiedBy: updated.verifiedBy,
        verifiedAt: updated.verifiedAt,
        verificationMethod: updated.verificationMethod,
      },
    });
    return updated;
  });
}

export async function revertToDraft(id: string): Promise<ClinicalMedicationConfig> {
  return db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (!canTransition(existing.status, 'DRAFT')) {
      throw new AppError('CONFIG_TRANSITION', `A ${existing.status} configuration cannot be returned to draft.`);
    }
    const updated: ClinicalMedicationConfig = {
      ...existing,
      status: 'DRAFT',
      updatedAt: nowIso(),
    };
    await db.clinicalConfigs.put(updated);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'UPDATE',
      previousValue: { status: existing.status },
      newValue: { status: 'DRAFT' },
    });
    return updated;
  });
}

export async function activateConfig(id: string): Promise<ClinicalMedicationConfig> {
  return db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (existing.status !== 'VERIFIED') {
      throw new AppError(
        'CONFIG_TRANSITION',
        'Only a VERIFIED configuration can be activated. Verify this configuration first.',
      );
    }
    const errors = validateConfigForActivation(existing);
    throwIfErrors(errors, 'CONFIG_INVALID');

    const siblings = await db.clinicalConfigs.where('productId').equals(existing.productId).toArray();
    const previousActive = siblings.find(
      (config) => config.status === 'ACTIVE' && config.id !== existing.id,
    );
    const timestamp = nowIso();
    let retiredId: string | undefined;

    if (previousActive) {
      const retired: ClinicalMedicationConfig = {
        ...previousActive,
        status: 'RETIRED',
        supersededById: existing.id,
        updatedAt: timestamp,
      };
      await db.clinicalConfigs.put(retired);
      retiredId = previousActive.id;
      await recordAudit({
        entityType: 'clinicalConfig',
        entityId: previousActive.id,
        action: 'RETIRE',
        previousValue: { status: 'ACTIVE', version: previousActive.version },
        newValue: { status: 'RETIRED', supersededById: existing.id },
      });
    }

    const activated: ClinicalMedicationConfig = {
      ...existing,
      status: 'ACTIVE',
      supersedesId: previousActive?.id ?? existing.supersedesId,
      supersededById: undefined,
      updatedAt: timestamp,
    };
    await db.clinicalConfigs.put(activated);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'ACTIVATE',
      previousValue: { status: existing.status, version: existing.version },
      newValue: { status: 'ACTIVE', version: existing.version, retiredConfigurationId: retiredId },
    });
    return activated;
  });
}

export async function retireConfig(id: string): Promise<ClinicalMedicationConfig> {
  return db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (existing.status !== 'ACTIVE') {
      throw new AppError('CONFIG_TRANSITION', 'Only an ACTIVE configuration can be retired.');
    }
    const updated: ClinicalMedicationConfig = {
      ...existing,
      status: 'RETIRED',
      updatedAt: nowIso(),
    };
    await db.clinicalConfigs.put(updated);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'RETIRE',
      previousValue: { status: 'ACTIVE' },
      newValue: { status: 'RETIRED' },
    });
    return updated;
  });
}

export async function deleteDraftConfig(id: string): Promise<void> {
  await db.transaction('rw', db.clinicalConfigs, db.medicationRecords, db.auditEvents, async () => {
    const existing = await db.clinicalConfigs.get(id);
    if (!existing) throw new AppError('CONFIG_NOT_FOUND', 'Clinical configuration could not be found.');
    if (existing.status !== 'DRAFT') {
      throw new AppError('CONFIG_IMMUTABLE', 'Only DRAFT configurations can be deleted.');
    }
    const referenced = await db.medicationRecords.where('clinicalConfigId').equals(id).count();
    if (referenced > 0) {
      throw new AppError(
        'CONFIG_IN_USE',
        'This configuration is referenced by medication records and must be retained.',
      );
    }
    await db.clinicalConfigs.delete(id);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: id,
      action: 'DELETE',
      previousValue: { status: existing.status, version: existing.version },
    });
  });
}

export async function duplicateConfig(id: string): Promise<ClinicalMedicationConfig> {
  const source = await getClinicalConfig(id);
  const timestamp = nowIso();
  const version = await nextConfigVersion(source.productId);
  const copy: ClinicalMedicationConfig = {
    id: newId('config'),
    version,
    medicationId: source.medicationId,
    productId: source.productId,
    productName: source.productName,
    activeIngredient: source.activeIngredient,
    formulation: source.formulation,
    concentrationMg: source.concentrationMg,
    concentrationVolumeMl: source.concentrationVolumeMl,
    measurementIncrementMl: source.measurementIncrementMl,
    doseRule: structuredClone(source.doseRule),
    allowWeightBasedDosing: source.allowWeightBasedDosing,
    minimumAgeMonths: source.minimumAgeMonths,
    maximumAgeMonths: source.maximumAgeMonths,
    minimumWeightKg: source.minimumWeightKg,
    maximumWeightKg: source.maximumWeightKg,
    maximumSingleDoseMg: source.maximumSingleDoseMg,
    maximumSingleDoseMgPerKg: source.maximumSingleDoseMgPerKg,
    maximumDailyDoseMg: source.maximumDailyDoseMg,
    maximumDailyDoseMgPerKg: source.maximumDailyDoseMgPerKg,
    cumulativeWindow: source.cumulativeWindow,
    minimumIntervalHours: source.minimumIntervalHours,
    maximumAdministrationsPerDay: source.maximumAdministrationsPerDay,
    contraindications: structuredClone(source.contraindications),
    clinicalReference: source.clinicalReference,
    referenceVersion: source.referenceVersion,
    referenceNotes: source.referenceNotes,
    status: 'DRAFT',
    supersedesId: source.status === 'ACTIVE' || source.status === 'VERIFIED' ? source.id : source.supersedesId,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  const errors = validateConfigFields(copy, { enforceCetirizineGuard: false });
  throwIfErrors(errors, 'CONFIG_INVALID');

  await db.transaction('rw', db.clinicalConfigs, db.auditEvents, async () => {
    await db.clinicalConfigs.add(copy);
    await recordAudit({
      entityType: 'clinicalConfig',
      entityId: copy.id,
      action: 'CREATE',
      previousValue: { duplicatedFromId: source.id, version: source.version },
      newValue: { status: copy.status, version: copy.version },
    });
  });
  return copy;
}

export function limitSummary(config: ClinicalMedicationConfig): Record<string, number | undefined> {
  return {
    maximumSingleDoseMg: config.maximumSingleDoseMg,
    maximumSingleDoseMgPerKg: config.maximumSingleDoseMgPerKg,
    maximumDailyDoseMg: config.maximumDailyDoseMg,
    maximumDailyDoseMgPerKg: config.maximumDailyDoseMgPerKg,
    minimumIntervalHours: config.minimumIntervalHours,
    maximumAdministrationsPerDay: config.maximumAdministrationsPerDay,
  };
}
