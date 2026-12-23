import { describe, expect, it } from 'vitest';

import { calculateDose, type DoseCalculationInput } from '@/engine/dosage/engine';
import type { ClinicalMedicationConfig, MedicationRecord } from '@/types/domain';
import {
  FIXED_NOW,
  makeActiveConfig,
  makeChild,
  makeRecord,
} from '../fixtures/clinicalFixtures';

function calc(
  configOverrides: Partial<ClinicalMedicationConfig> = {},
  inputOverrides: Partial<DoseCalculationInput> = {},
) {
  return calculateDose({
    config: makeActiveConfig(configOverrides),
    child: makeChild(),
    asOf: FIXED_NOW,
    weight: { weightKg: 14, measuredAt: '2026-03-09' },
    recentRecords: [],
    ...inputOverrides,
  });
}

function hoursBefore(hours: number): string {
  return new Date(FIXED_NOW.getTime() - hours * 3_600_000).toISOString();
}

function administeredRecord(overrides: Partial<MedicationRecord> = {}): MedicationRecord {
  return makeRecord({
    calculatedAt: hoursBefore(10),
    administeredAt: hoursBefore(8),
    createdAt: hoursBefore(10),
    updatedAt: hoursBefore(8),
    ...overrides,
  });
}

describe('dosage engine — valid calculations and rounding', () => {
  it('calculates a weight-based dose and floors the volume to the measurement increment', () => {
    const result = calc();
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.ruleType).toBe('MG_PER_KG');
    expect(result.concentrationMgPerMl).toBe(24);
    expect(result.doseMgUnrounded).toBe(140);
    expect(result.volumeMlUnrounded).toBeCloseTo(5.833333, 5);
    expect(result.volumeMl).toBe(5.75);
    expect(result.doseMg).toBe(138);
    expect(result.configVersion).toBe('1.0.0');
  });

  it('enforces the maximum single dose cap and never rounds above it', () => {
    const result = calc({ maximumSingleDoseMg: 200 }, { weight: { weightKg: 25, measuredAt: '2026-03-09' } });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doseMgUnrounded).toBe(200);
    expect(result.volumeMl).toBe(8.25);
    expect(result.doseMg).toBe(198);
    expect(result.doseMg).toBeLessThanOrEqual(200);
  });

  it('caps the dose to the remaining daily allowance', () => {
    const result = calc(
      { maximumDailyDoseMg: 200 },
      {
        recentRecords: [
          administeredRecord({ administeredAt: hoursBefore(8), administeredDoseMg: 180 }),
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existingDailyDoseMg).toBe(180);
    expect(result.dailyLimitMg).toBe(200);
    expect(result.doseMgUnrounded).toBe(20);
    expect(result.volumeMl).toBe(0.75);
    expect(result.doseMg).toBe(18);
  });

  it('rounds down to one increment when the result is below the increment', () => {
    const result = calc(
      {
        doseRule: { type: 'MG_PER_KG', doseMgPerKg: 0.001 },
        maximumSingleDoseMg: undefined,
        maximumSingleDoseMgPerKg: undefined,
        minimumWeightKg: 4,
      },
      { weight: { weightKg: 4, measuredAt: '2026-03-09' } },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('ROUNDING_BELOW_INCREMENT');
  });

  it('rounding never pushes the dose above the configured maximum', () => {
    const result = calc({ maximumSingleDoseMg: 10 });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.doseMg).toBe(6);
    expect(result.volumeMl).toBe(0.25);
    expect(result.doseMg).toBeLessThanOrEqual(10);
  });

  it('resolves weight-band rules and rejects weights outside every band', () => {
    const bands = {
      doseRule: {
        type: 'WEIGHT_BAND' as const,
        bands: [
          { minWeightKg: 10, maxWeightKg: 15, doseMg: 150 },
          { minWeightKg: 15, maxWeightKg: 20, doseMg: 200 },
        ],
      },
    };
    const atBoundary = calc(bands, { weight: { weightKg: 15, measuredAt: '2026-03-09' } });
    expect(atBoundary.ok).toBe(true);
    if (atBoundary.ok) {
      expect(atBoundary.doseMgUnrounded).toBe(200);
      expect(atBoundary.ruleType).toBe('WEIGHT_BAND');
    }

    const outside = calc(bands, { weight: { weightKg: 20, measuredAt: '2026-03-09' } });
    expect(outside.ok).toBe(false);
    if (!outside.ok) expect(outside.code).toBe('RULE_RESOLUTION_FAILED');
  });

  it('resolves age-band rules using exact age without requiring weight', () => {
    const cetirizineOverrides: Partial<ClinicalMedicationConfig> = {
      medicationId: 'CETIRIZINE',
      activeIngredient: 'CETIRIZINE',
      formulation: 'ORAL_SOLUTION',
      concentrationMg: 5,
      concentrationVolumeMl: 5,
      measurementIncrementMl: 0.5,
      doseRule: {
        type: 'AGE_BAND',
        bands: [
          { minAgeMonths: 0, maxAgeMonths: 12, doseMg: 2.5 },
          { minAgeMonths: 12, maxAgeMonths: 24, doseMg: 5 },
          { minAgeMonths: 24, maxAgeMonths: 72, doseMg: 10 },
        ],
      },
      minimumAgeMonths: 0,
      maximumAgeMonths: 72,
      minimumWeightKg: undefined,
      maximumWeightKg: undefined,
      maximumSingleDoseMg: undefined,
      maximumSingleDoseMgPerKg: undefined,
      maximumDailyDoseMg: 10,
      maximumDailyDoseMgPerKg: undefined,
      minimumIntervalHours: 12,
      maximumAdministrationsPerDay: 1,
    };

    const older = calc(cetirizineOverrides, { weight: undefined });
    expect(older.ok).toBe(true);
    if (older.ok) {
      expect(older.doseMgUnrounded).toBe(10);
      expect(older.volumeMl).toBe(10);
      expect(older.weightKg).toBeUndefined();
    }

    const exactlyTwelveMonths = calc(cetirizineOverrides, {
      child: makeChild({ dateOfBirth: '2025-03-10' }),
      weight: undefined,
    });
    expect(exactlyTwelveMonths.ok).toBe(true);
    if (exactlyTwelveMonths.ok) expect(exactlyTwelveMonths.doseMgUnrounded).toBe(5);

    const justUnderTwelve = calc(cetirizineOverrides, {
      child: makeChild({ dateOfBirth: '2025-03-11' }),
      weight: undefined,
    });
    expect(justUnderTwelve.ok).toBe(true);
    if (justUnderTwelve.ok) expect(justUnderTwelve.doseMgUnrounded).toBe(2.5);
  });
});

describe('dosage engine — eligibility and safety failures (fail closed)', () => {
  it('rejects configurations that are not ACTIVE', () => {
    const result = calc({ status: 'DRAFT' });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('CONFIG_NOT_ACTIVE');
  });

  it('rejects invalid configuration values', () => {
    const result = calc({ concentrationMg: 0 });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('CONFIG_INVALID');
  });

  it('rejects age outside the configured range and invalid dates of birth', () => {
    const tooYoung = calc({}, { child: makeChild({ dateOfBirth: '2026-02-01' }) });
    expect(tooYoung.ok).toBe(false);
    if (!tooYoung.ok) expect(tooYoung.code).toBe('AGE_OUT_OF_RANGE');

    const tooOld = calc({ maximumAgeMonths: 24 });
    expect(tooOld.ok).toBe(false);
    if (!tooOld.ok) expect(tooOld.code).toBe('AGE_OUT_OF_RANGE');

    const invalid = calc({}, { child: makeChild({ dateOfBirth: 'bad-date' }) });
    expect(invalid.ok).toBe(false);
    if (!invalid.ok) expect(invalid.code).toBe('AGE_INVALID');
  });

  it('requires a valid weight within range for weight-based rules', () => {
    const missing = calc({}, { weight: undefined });
    expect(missing.ok).toBe(false);
    if (!missing.ok) expect(missing.code).toBe('WEIGHT_REQUIRED');

    const zero = calc({}, { weight: { weightKg: 0, measuredAt: '2026-03-09' } });
    expect(zero.ok).toBe(false);
    if (!zero.ok) expect(zero.code).toBe('WEIGHT_INVALID');

    const negative = calc({}, { weight: { weightKg: -5, measuredAt: '2026-03-09' } });
    expect(negative.ok).toBe(false);
    if (!negative.ok) expect(negative.code).toBe('WEIGHT_INVALID');

    const tooLight = calc({}, { weight: { weightKg: 3.5, measuredAt: '2026-03-09' } });
    expect(tooLight.ok).toBe(false);
    if (!tooLight.ok) expect(tooLight.code).toBe('WEIGHT_OUT_OF_RANGE');

    const tooHeavy = calc({}, { weight: { weightKg: 60, measuredAt: '2026-03-09' } });
    expect(tooHeavy.ok).toBe(false);
    if (!tooHeavy.ok) expect(tooHeavy.code).toBe('WEIGHT_OUT_OF_RANGE');
  });

  it('rejects future-dated weight measurements', () => {
    const result = calc({}, { weight: { weightKg: 14, measuredAt: '2026-03-11' } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('WEIGHT_FUTURE');
  });

  it('requires confirmation for stale weights using age-dependent thresholds', () => {
    const stale = calc({}, { weight: { weightKg: 14, measuredAt: '2026-01-01' } });
    expect(stale.ok).toBe(false);
    if (!stale.ok) {
      expect(stale.code).toBe('WEIGHT_STALE_CONFIRMATION_REQUIRED');
      expect(stale.details).toMatchObject({ thresholdDays: 30 });
    }

    const acknowledged = calc(
      {},
      { weight: { weightKg: 14, measuredAt: '2026-01-01' }, acknowledgeStaleWeight: true },
    );
    expect(acknowledged.ok).toBe(true);
    if (acknowledged.ok) {
      expect(acknowledged.warnings.some((warning) => /measured \d+ days ago/i.test(warning))).toBe(
        true,
      );
    }

    const infantStale = calc(
      {},
      {
        child: makeChild({ dateOfBirth: '2025-06-01' }),
        weight: { weightKg: 8, measuredAt: '2026-02-15' },
      },
    );
    expect(infantStale.ok).toBe(false);
    if (!infantStale.ok) {
      expect(infantStale.code).toBe('WEIGHT_STALE_CONFIRMATION_REQUIRED');
      expect(infantStale.details).toMatchObject({ thresholdDays: 14 });
    }
  });

  it('blocks calculation when the device clock precedes a recorded administration', () => {
    const futureRecord = administeredRecord({ administeredAt: hoursBefore(-1) });
    const result = calc({}, { recentRecords: [futureRecord] });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('CLOCK_INCONSISTENT');
  });

  it('blocks BLOCK contraindications and warns for WARN contraindications', () => {
    const blocked = calc({}, { contraindicationCodes: ['liver_disease'] });
    expect(blocked.ok).toBe(false);
    if (!blocked.ok) expect(blocked.code).toBe('CONTRAINDICATION_BLOCKED');

    const warned = calc({}, { contraindicationCodes: ['other_paracetamol_product'] });
    expect(warned.ok).toBe(true);
    if (warned.ok) {
      expect(warned.warnings.some((warning) => warning.includes('Other paracetamol product'))).toBe(
        true,
      );
    }
  });

  it('refuses PRESCRIBED_ONLY rules', () => {
    const result = calc({ doseRule: { type: 'PRESCRIBED_ONLY' } });
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('PRESCRIBED_ONLY');
  });

  it('blocks when the daily dose limit has already been reached', () => {
    const result = calc(
      { maximumDailyDoseMg: 150 },
      {
        recentRecords: [
          administeredRecord({ administeredAt: hoursBefore(8), administeredDoseMg: 180 }),
        ],
      },
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.code).toBe('DAILY_LIMIT_EXCEEDED');
  });

  it('blocks when the minimum dosing interval has not elapsed and reports the earliest time', () => {
    const lastTime = hoursBefore(2);
    const result = calc(
      {},
      {
        recentRecords: [
          administeredRecord({ administeredAt: lastTime, administeredDoseMg: 140 }),
        ],
      },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('MIN_INTERVAL_NOT_ELAPSED');
    expect(new Date(result.earliestEligibleAt as string).getTime()).toBe(
      new Date(lastTime).getTime() + 6 * 3_600_000,
    );
  });

  it('blocks when maximum administrations in the window are reached', () => {
    const oldest = hoursBefore(8);
    const result = calc(
      { maximumAdministrationsPerDay: 2 },
      {
        recentRecords: [
          administeredRecord({ id: 'a', administeredAt: oldest, administeredDoseMg: 140 }),
          administeredRecord({ id: 'b', administeredAt: hoursBefore(7), administeredDoseMg: 140 }),
        ],
      },
    );
    expect(result.ok).toBe(false);
    if (result.ok) return;
    expect(result.code).toBe('MAX_ADMINISTRATIONS_REACHED');
    expect(new Date(result.earliestEligibleAt as string).getTime()).toBe(
      new Date(oldest).getTime() + 86_400_000,
    );
  });

  it('uses the configured cumulative window for ROLLING_24H and CALENDAR_DAY', () => {
    const asOf = new Date(2026, 2, 10, 8, 0);
    const lastNight = new Date(2026, 2, 9, 23, 0).toISOString();
    const baseConfig = {
      maximumAdministrationsPerDay: 1,
      minimumIntervalHours: undefined,
      maximumDailyDoseMg: 1000,
    };
    const commonInput = {
      asOf,
      weight: { weightKg: 14, measuredAt: '2026-03-09' },
      recentRecords: [administeredRecord({ administeredAt: lastNight, administeredDoseMg: 140 })],
    };

    const rolling = calc({ ...baseConfig, cumulativeWindow: 'ROLLING_24H' }, commonInput);
    expect(rolling.ok).toBe(false);
    if (!rolling.ok) expect(rolling.code).toBe('MAX_ADMINISTRATIONS_REACHED');

    const calendarDay = calc({ ...baseConfig, cumulativeWindow: 'CALENDAR_DAY' }, commonInput);
    expect(calendarDay.ok).toBe(true);
  });

  it('counts administered doses across different products with the same active ingredient', () => {
    const result = calc(
      { maximumDailyDoseMg: 300 },
      {
        recentRecords: [
          administeredRecord({
            id: 'other-product',
            productId: 'product_other',
            productName: 'Other Brand',
            administeredAt: hoursBefore(8),
            administeredDoseMg: 180,
          }),
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.existingDailyDoseMg).toBe(180);
    expect(result.doseMgUnrounded).toBe(120);
    expect(result.volumeMl).toBe(5);
    expect(result.doseMg).toBe(120);
  });

  it('does not count a different active ingredient toward cumulative limits', () => {
    const result = calc(
      { minimumIntervalHours: undefined, maximumDailyDoseMg: 300 },
      {
        recentRecords: [
          administeredRecord({
            id: 'ibuprofen-record',
            medicationId: 'IBUPROFEN',
            activeIngredient: 'IBUPROFEN',
            productId: 'product_ibu',
            productName: 'Ibuprofen product',
            administeredAt: hoursBefore(1),
            administeredDoseMg: 100,
          }),
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.existingDailyDoseMg).toBe(0);
  });

  it('warns about another product with the same active ingredient in the last 24 hours', () => {
    const result = calc(
      {},
      {
        recentRecords: [
          administeredRecord({
            productId: 'product_other',
            productName: 'Other Brand',
            administeredAt: hoursBefore(8),
            administeredDoseMg: 140,
          }),
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(
        result.warnings.some((warning) =>
          warning.includes('Another Paracetamol product (Other Brand)'),
        ),
      ).toBe(true);
    }
  });

  it('ignores superseded records and non-administered statuses', () => {
    const result = calc(
      { maximumAdministrationsPerDay: 1, minimumIntervalHours: undefined },
      {
        recentRecords: [
          administeredRecord({
            id: 'superseded',
            supersededById: 'replacement',
            administeredAt: hoursBefore(1),
          }),
          administeredRecord({
            id: 'calculated-only',
            status: 'CALCULATED',
            administeredAt: undefined,
            administeredDoseMg: undefined,
            administeredVolumeMl: undefined,
          }),
        ],
      },
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.existingDailyDoseMg).toBe(0);
  });
});
