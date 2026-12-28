import { describe, expect, it } from 'vitest';

import {
  canTransition,
  productSnapshotMatchesConfig,
  validateConfigFields,
  validateConfigForActivation,
  validateConfigForVerification,
  validateDoseRule,
} from '@/engine/clinical-config/validation';
import {
  FIXED_NOW,
  makeActiveConfig,
  makeChild,
  makeProduct,
} from '../fixtures/clinicalFixtures';
import { calculateDose } from '@/engine/dosage/engine';

describe('clinical configuration validation', () => {
  it('accepts a valid synthetic configuration', () => {
    expect(validateConfigFields(makeActiveConfig())).toEqual([]);
  });

  it('rejects overlapping, gapped and unsorted bands', () => {
    const overlap = validateDoseRule({
      type: 'WEIGHT_BAND',
      bands: [
        { minWeightKg: 10, maxWeightKg: 16, doseMg: 100 },
        { minWeightKg: 15, maxWeightKg: 20, doseMg: 150 },
      ],
    });
    expect(overlap.some((error) => /overlap/i.test(error))).toBe(true);

    const gap = validateDoseRule({
      type: 'AGE_BAND',
      bands: [
        { minAgeMonths: 0, maxAgeMonths: 12, doseMg: 2 },
        { minAgeMonths: 14, maxAgeMonths: 24, doseMg: 4 },
      ],
    });
    expect(gap.some((error) => /gap/i.test(error))).toBe(true);

    const unsorted = validateDoseRule({
      type: 'WEIGHT_BAND',
      bands: [
        { minWeightKg: 15, maxWeightKg: 20, doseMg: 150 },
        { minWeightKg: 10, maxWeightKg: 15, doseMg: 100 },
      ],
    });
    expect(unsorted.some((error) => /ascending/i.test(error))).toBe(true);
  });

  it('rejects empty or non-positive bands', () => {
    expect(validateDoseRule({ type: 'AGE_BAND', bands: [] }).length).toBeGreaterThan(0);
    expect(
      validateDoseRule({
        type: 'WEIGHT_BAND',
        bands: [{ minWeightKg: 10, maxWeightKg: 10, doseMg: 0 }],
      }).length,
    ).toBeGreaterThan(0);
  });

  it('blocks cetirizine MG_PER_KG unless explicitly authorised and professionally reviewed', () => {
    const base = makeActiveConfig({
      medicationId: 'CETIRIZINE',
      activeIngredient: 'CETIRIZINE',
      productId: 'product_test_cet',
    });
    expect(
      validateConfigFields({ ...base, doseRule: { type: 'MG_PER_KG', doseMgPerKg: 0.25 } }).some(
        (error) => /allowWeightBasedDosing/i.test(error),
      ),
    ).toBe(true);

    const allowed = {
      ...base,
      doseRule: { type: 'MG_PER_KG' as const, doseMgPerKg: 0.25 },
      allowWeightBasedDosing: true,
      verificationMethod: 'LEAFLET_ATTESTATION' as const,
    };
    expect(validateConfigFields(allowed).some((error) => /PROFESSIONAL_REVIEW/.test(error))).toBe(
      true,
    );
    expect(
      validateConfigFields({ ...allowed, verificationMethod: 'PROFESSIONAL_REVIEW' }),
    ).toEqual([]);
  });

  it('engine refuses cetirizine MG_PER_KG unless the guard is satisfied', () => {
    const unsafe = makeActiveConfig({
      medicationId: 'CETIRIZINE',
      activeIngredient: 'CETIRIZINE',
      doseRule: { type: 'MG_PER_KG', doseMgPerKg: 0.25 },
      maximumDailyDoseMg: 10,
    });
    const result = calculateDose({
      config: unsafe,
      child: makeChild(),
      asOf: FIXED_NOW,
      weight: { weightKg: 14, measuredAt: '2026-03-09' },
      recentRecords: [],
    });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('CONFIG_INVALID');
  });

  it('allows only the defined status transitions', () => {
    expect(canTransition('DRAFT', 'VERIFIED')).toBe(true);
    expect(canTransition('VERIFIED', 'ACTIVE')).toBe(true);
    expect(canTransition('VERIFIED', 'DRAFT')).toBe(true);
    expect(canTransition('ACTIVE', 'RETIRED')).toBe(true);
    expect(canTransition('DRAFT', 'ACTIVE')).toBe(false);
    expect(canTransition('ACTIVE', 'DRAFT')).toBe(false);
    expect(canTransition('RETIRED', 'ACTIVE')).toBe(false);
    expect(canTransition('RETIRED', 'DRAFT')).toBe(false);
  });

  it('requires verification metadata before verification and activation', () => {
    const config = makeActiveConfig({
      status: 'DRAFT',
      verifiedBy: undefined,
      verifiedAt: undefined,
      verificationMethod: undefined,
      clinicalReference: '',
      referenceVersion: '',
    });
    expect(validateConfigForVerification(config).length).toBeGreaterThan(0);
    expect(validateConfigForActivation(config).length).toBeGreaterThan(0);
  });

  it('requires safety limits for activation', () => {
    const verified = makeActiveConfig({
      status: 'VERIFIED',
      maximumDailyDoseMg: undefined,
      maximumDailyDoseMgPerKg: undefined,
    });
    expect(validateConfigForActivation(verified).some((error) => /daily dose/i.test(error))).toBe(
      true,
    );

    const noSingle = makeActiveConfig({
      status: 'VERIFIED',
      maximumSingleDoseMg: undefined,
      maximumSingleDoseMgPerKg: undefined,
    });
    expect(validateConfigForActivation(noSingle).some((error) => /single dose/i.test(error))).toBe(
      true,
    );

    const noFrequency = makeActiveConfig({
      status: 'VERIFIED',
      minimumIntervalHours: undefined,
      maximumAdministrationsPerDay: undefined,
    });
    expect(
      validateConfigForActivation(noFrequency).some((error) => /interval|administrations/i.test(error)),
    ).toBe(true);

    const unverified = makeActiveConfig({ status: 'DRAFT' });
    expect(validateConfigForActivation(unverified).some((error) => /VERIFIED/i.test(error))).toBe(
      true,
    );
  });

  it('allows activation of PRESCRIBED_ONLY rules without numeric dose limits', () => {
    const prescribedOnly = makeActiveConfig({
      status: 'VERIFIED',
      doseRule: { type: 'PRESCRIBED_ONLY' },
      maximumSingleDoseMg: undefined,
      maximumSingleDoseMgPerKg: undefined,
      maximumDailyDoseMg: undefined,
      maximumDailyDoseMgPerKg: undefined,
      minimumIntervalHours: undefined,
      maximumAdministrationsPerDay: undefined,
    });
    expect(validateConfigForActivation(prescribedOnly)).toEqual([]);
  });

  it('detects product snapshot drift', () => {
    const product = makeProduct();
    const config = makeActiveConfig();
    expect(productSnapshotMatchesConfig(config, product)).toBe(true);
    expect(productSnapshotMatchesConfig(config, { ...product, concentrationMg: 250 })).toBe(false);
  });
});
