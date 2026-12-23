import { describe, expect, it } from 'vitest';

import { resolveDoseMg } from '@/engine/dosage/doseRule';
import type { DoseRule } from '@/types/domain';

describe('resolveDoseMg', () => {
  it('calculates MG_PER_KG from weight', () => {
    const result = resolveDoseMg({ type: 'MG_PER_KG', doseMgPerKg: 10 }, {
      weightKg: 14,
      ageMonths: 20,
    });
    expect(result).toEqual({ ok: true, doseMg: 140, ruleType: 'MG_PER_KG' });
  });

  it('requires positive weight for weight-based rules', () => {
    expect(
      resolveDoseMg({ type: 'MG_PER_KG', doseMgPerKg: 10 }, { ageMonths: 20 }).ok,
    ).toBe(false);
    expect(
      resolveDoseMg({ type: 'MG_PER_KG', doseMgPerKg: 10 }, { weightKg: 0, ageMonths: 20 }).ok,
    ).toBe(false);
  });

  it('resolves weight bands with lower-inclusive, upper-exclusive boundaries', () => {
    const rule: DoseRule = {
      type: 'WEIGHT_BAND',
      bands: [
        { minWeightKg: 10, maxWeightKg: 15, doseMg: 150 },
        { minWeightKg: 15, maxWeightKg: 20, doseMg: 200 },
      ],
    };
    expect(resolveDoseMg(rule, { weightKg: 10, ageMonths: 24 })).toMatchObject({
      ok: true,
      doseMg: 150,
    });
    expect(resolveDoseMg(rule, { weightKg: 14.99, ageMonths: 24 })).toMatchObject({
      ok: true,
      doseMg: 150,
    });
    expect(resolveDoseMg(rule, { weightKg: 15, ageMonths: 24 })).toMatchObject({
      ok: true,
      doseMg: 200,
    });
    expect(resolveDoseMg(rule, { weightKg: 20, ageMonths: 24 })).toMatchObject({
      ok: false,
    });
  });

  it('resolves age bands with lower-inclusive, upper-exclusive boundaries', () => {
    const rule: DoseRule = {
      type: 'AGE_BAND',
      bands: [
        { minAgeMonths: 6, maxAgeMonths: 12, doseMg: 2.5 },
        { minAgeMonths: 12, maxAgeMonths: 24, doseMg: 5 },
      ],
    };
    expect(resolveDoseMg(rule, { ageMonths: 6 })).toMatchObject({ ok: true, doseMg: 2.5 });
    expect(resolveDoseMg(rule, { ageMonths: 11.999 })).toMatchObject({ ok: true, doseMg: 2.5 });
    expect(resolveDoseMg(rule, { ageMonths: 12 })).toMatchObject({ ok: true, doseMg: 5 });
    expect(resolveDoseMg(rule, { ageMonths: 5.9 })).toMatchObject({ ok: false });
    expect(resolveDoseMg(rule, { ageMonths: 24 })).toMatchObject({ ok: false });
  });

  it('resolves FIXED doses', () => {
    expect(resolveDoseMg({ type: 'FIXED', doseMg: 5 }, { ageMonths: 40 })).toEqual({
      ok: true,
      doseMg: 5,
      ruleType: 'FIXED',
    });
  });

  it('never resolves a dose for PRESCRIBED_ONLY', () => {
    const result = resolveDoseMg({ type: 'PRESCRIBED_ONLY' }, { weightKg: 14, ageMonths: 40 });
    expect(result.ok).toBe(false);
  });
});
