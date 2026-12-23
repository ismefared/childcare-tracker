import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/database/db';
import { createChild } from '@/database/repositories/children.repo';
import {
  activateConfig,
  createDraftConfig,
  retireConfig,
  verifyConfig,
} from '@/database/repositories/clinicalConfig.repo';
import { createGrowth } from '@/database/repositories/growth.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { createProduct, updateProduct } from '@/database/repositories/products.repo';
import {
  calculateMedication,
  cancelRecord,
  correctRecord,
  getConfigAvailability,
  markNotAdministered,
  recordAdministration,
  saveCalculation,
  updateRecordNotes,
} from '@/services/medication.service';
import { todayLocalDate } from '@/utils/date';
import {
  makeActiveConfig,
  makeDraftInput,
  makeRecord,
} from '../fixtures/clinicalFixtures';

const VERIFICATION = {
  verifiedBy: 'Synthetic Tester',
  verifiedAt: '2026-01-01',
  verificationMethod: 'LEAFLET_ATTESTATION' as const,
  clinicalReference: 'SYNTHETIC_TEST_ONLY reference',
  referenceVersion: 'test-1',
};

async function seedActiveProduct() {
  const child = await createChild({ name: 'Service Child', dateOfBirth: '2024-01-15' });
  const product = await createProduct({
    medicationId: 'PARACETAMOL',
    brandName: 'Synthetic Product',
    formulation: 'ORAL_SUSPENSION',
    concentrationMg: 120,
    concentrationVolumeMl: 5,
    measurementIncrementMl: 0.25,
  });
  const draft = await createDraftConfig(product.id, makeDraftInput());
  await verifyConfig(draft.id, VERIFICATION);
  const active = await activateConfig(draft.id);
  const growth = await createGrowth({
    childId: child.id,
    measuredAt: todayLocalDate(),
    weightKg: 14,
    heightCm: 95,
    measurementType: 'STANDING_HEIGHT',
  });
  return { child, product, config: active, growth };
}

beforeEach(async () => {
  const tables = [
    db.children,
    db.growthRecords,
    db.medicationProducts,
    db.clinicalConfigs,
    db.medicationRecords,
    db.illnessEpisodes,
    db.auditEvents,
  ];
  await Promise.all(tables.map((table) => table.clear()));
});

describe('medication service — full calculation to administration workflow', () => {
  it('calculates, saves a calculation, confirms administration separately, and preserves snapshots', async () => {
    const { child, product, config } = await seedActiveProduct();

    const calculation = await calculateMedication({
      childId: child.id,
      productId: product.id,
    });
    expect(calculation.result.ok).toBe(true);
    if (!calculation.result.ok) return;
    expect(calculation.result.doseMg).toBe(138);
    expect(calculation.result.volumeMl).toBe(5.75);
    expect(calculation.result.configId).toBe(config.id);
    expect(calculation.result.configVersion).toBe('1.0.0');

    const saved = await saveCalculation({
      childId: child.id,
      configId: config.id,
      result: calculation.result,
      notes: 'Fever noted',
    });
    expect(saved.status).toBe('CALCULATED');
    expect(saved.administeredAt).toBeUndefined();
    expect(saved.calculatedDoseMg).toBe(138);
    expect(saved.calculatedVolumeMl).toBe(5.75);
    expect(saved.concentrationMg).toBe(120);
    expect(saved.weightKg).toBe(14);
    expect(saved.productId).toBe(product.id);
    expect(saved.clinicalConfigVersion).toBe('1.0.0');
    expect(saved.doseRuleSnapshot).toContain('MG_PER_KG');

    // Differs from the calculated value: requires explicit acknowledgement and notes.
    await expect(
      recordAdministration(saved.id, {
        administeredDoseMg: 140,
        administeredVolumeMl: 5.8,
      }),
    ).rejects.toThrow(/differs/i);
    await expect(
      recordAdministration(saved.id, {
        administeredDoseMg: 140,
        administeredVolumeMl: 5.8,
        acknowledgeDifferentDose: true,
      }),
    ).rejects.toThrow(/notes/i);

    const administered = await recordAdministration(saved.id, {
      administeredDoseMg: 140,
      administeredVolumeMl: 5.8,
      acknowledgeDifferentDose: true,
      notes: 'Measured with a different syringe',
    });
    expect(administered.status).toBe('ADMINISTERED');
    expect(administered.administeredDoseMg).toBe(140);
    expect(administered.administeredVolumeMl).toBe(5.8);
    expect(administered.administeredAt).toBeDefined();
    expect(administered.administeredRecordedAt).toBeDefined();
    // The original calculation snapshot is preserved.
    expect(administered.calculatedDoseMg).toBe(138);

    // Immediately after administration, the minimum interval blocks a new calculation.
    const second = await calculateMedication({ childId: child.id, productId: product.id });
    expect(second.result.ok).toBe(false);
    if (!second.result.ok) expect(second.result.code).toBe('MIN_INTERVAL_NOT_ELAPSED');

    // Changing the weight and the product must not alter the historical record.
    await createGrowth({
      childId: child.id,
      measuredAt: todayLocalDate(),
      weightKg: 16,
      measurementType: 'STANDING_HEIGHT',
    });
    await updateProduct(product.id, { concentrationMg: 250 });
    const unchanged = await db.medicationRecords.get(saved.id);
    expect(unchanged?.weightKg).toBe(14);
    expect(unchanged?.concentrationMg).toBe(120);
    expect(unchanged?.administeredVolumeMl).toBe(5.8);

    // Notes can be edited with an audit trail.
    const noted = await updateRecordNotes(saved.id, 'Updated note');
    expect(noted.notes).toBe('Updated note');
    const auditActions = (await db.auditEvents.toArray()).map((event) => event.action);
    expect(auditActions).toContain('CREATE');
    expect(auditActions).toContain('UPDATE');
  });

  it('rejects future administration times and only allows valid status transitions', async () => {
    const { child } = await seedActiveProduct();
    const nowIso = new Date().toISOString();
    await db.medicationRecords.add(
      makeRecord({
        id: 'calculated-record',
        childId: child.id,
        status: 'CALCULATED',
        calculatedAt: nowIso,
        createdAt: nowIso,
        updatedAt: nowIso,
        administeredAt: undefined,
        administeredDoseMg: undefined,
        administeredVolumeMl: undefined,
      }),
    );

    const future = new Date(Date.now() + 3_600_000).toISOString();
    await expect(
      recordAdministration('calculated-record', { administeredAt: future }),
    ).rejects.toThrow(/future/i);

    const notAdministered = await markNotAdministered('calculated-record');
    expect(notAdministered.status).toBe('NOT_ADMINISTERED');
    await expect(recordAdministration('calculated-record', {})).rejects.toThrow(/CALCULATED/);

    await db.medicationRecords.add(
      makeRecord({
        id: 'cancelled-record',
        childId: child.id,
        status: 'CALCULATED',
        administeredAt: undefined,
        administeredDoseMg: undefined,
        administeredVolumeMl: undefined,
      }),
    );
    const cancelled = await cancelRecord('cancelled-record');
    expect(cancelled.status).toBe('CANCELLED');
    await expect(cancelRecord('cancelled-record')).rejects.toThrow(/CALCULATED/);
  });

  it('corrections create a linked record and retain the superseded original', async () => {
    const { child, product, config } = await seedActiveProduct();
    const calculation = await calculateMedication({ childId: child.id, productId: product.id });
    expect(calculation.result.ok).toBe(true);
    if (!calculation.result.ok) return;
    const saved = await saveCalculation({
      childId: child.id,
      configId: config.id,
      result: calculation.result,
    });
    const administered = await recordAdministration(saved.id, {
      administeredAt: new Date(Date.now() - 60_000).toISOString(),
    });

    const corrected = await correctRecord(administered.id, {
      administeredVolumeMl: 5.5,
      reason: 'Transcription error',
      notes: 'Verified against syringe markings',
    });
    expect(corrected.id).not.toBe(administered.id);
    expect(corrected.correctedFromId).toBe(administered.id);
    expect(corrected.administeredVolumeMl).toBe(5.5);
    expect(corrected.status).toBe('ADMINISTERED');

    const original = await db.medicationRecords.get(administered.id);
    expect(original?.supersededById).toBe(corrected.id);
    // The original dose fields are not mutated in place.
    expect(original?.administeredVolumeMl).toBe(5.75);

    const all = await listMedicationRecords({ childId: child.id });
    expect(all.map((record) => record.id)).toEqual(
      expect.arrayContaining([administered.id, corrected.id]),
    );
  });

  it('blocks saving a calculation once its configuration is retired', async () => {
    const { child, product, config } = await seedActiveProduct();
    const calculation = await calculateMedication({ childId: child.id, productId: product.id });
    expect(calculation.result.ok).toBe(true);
    if (!calculation.result.ok) return;

    await retireConfig(config.id);
    await expect(
      saveCalculation({
        childId: child.id,
        configId: config.id,
        result: calculation.result,
      }),
    ).rejects.toThrow(/no longer active/i);

    const afterRetire = await calculateMedication({ childId: child.id, productId: product.id });
    expect(afterRetire.result.ok).toBe(false);
    if (!afterRetire.result.ok) {
      expect(afterRetire.result.code).toBe('CONFIG_NOT_ACTIVE');
      expect(afterRetire.result.message).toMatch(/retired/i);
    }
  });
});

describe('configuration availability states', () => {
  it('reports the correct message state for each configuration status', () => {
    expect(getConfigAvailability([])).toBe('NO_CONFIGURATION');
    const base = makeActiveConfig();
    expect(getConfigAvailability([{ ...base, status: 'DRAFT' }])).toBe('UNVERIFIED_DRAFT');
    expect(getConfigAvailability([{ ...base, status: 'VERIFIED' }])).toBe('VERIFIED_NOT_ACTIVE');
    expect(getConfigAvailability([{ ...base, status: 'RETIRED' }])).toBe('RETIRED');
    expect(
      getConfigAvailability([
        { ...base, id: 'a', status: 'DRAFT' },
        { ...base, id: 'b', status: 'ACTIVE' },
      ]),
    ).toBe('ACTIVE');
  });
});
