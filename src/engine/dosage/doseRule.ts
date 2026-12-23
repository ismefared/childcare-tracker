import type { DoseRule } from '@/types/domain';

export interface DoseResolutionInput {
  weightKg?: number;
  ageMonths: number;
}

export type DoseResolution =
  | { ok: true; doseMg: number; ruleType: DoseRule['type'] }
  | { ok: false; reason: string; ruleType: DoseRule['type'] };

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/**
 * Pure, deterministic dose-rule resolution.
 * Band boundaries are lower-bound inclusive and upper-bound exclusive.
 */
export function resolveDoseMg(rule: DoseRule, input: DoseResolutionInput): DoseResolution {
  switch (rule.type) {
    case 'MG_PER_KG': {
      if (!isPositiveFinite(input.weightKg)) {
        return { ok: false, reason: 'Weight is required for weight-based dosing.', ruleType: rule.type };
      }
      if (!isPositiveFinite(rule.doseMgPerKg)) {
        return { ok: false, reason: 'Dose per kg is not valid.', ruleType: rule.type };
      }
      return { ok: true, doseMg: input.weightKg * rule.doseMgPerKg, ruleType: rule.type };
    }
    case 'WEIGHT_BAND': {
      if (!isPositiveFinite(input.weightKg)) {
        return { ok: false, reason: 'Weight is required for weight-band dosing.', ruleType: rule.type };
      }
      const band = rule.bands.find(
        (candidate) =>
          input.weightKg! >= candidate.minWeightKg && input.weightKg! < candidate.maxWeightKg,
      );
      if (!band) {
        return {
          ok: false,
          reason: 'Child weight does not fall within any approved weight band.',
          ruleType: rule.type,
        };
      }
      return { ok: true, doseMg: band.doseMg, ruleType: rule.type };
    }
    case 'AGE_BAND': {
      if (!Number.isFinite(input.ageMonths) || input.ageMonths < 0) {
        return { ok: false, reason: 'Age is not valid.', ruleType: rule.type };
      }
      const band = rule.bands.find(
        (candidate) =>
          input.ageMonths >= candidate.minAgeMonths && input.ageMonths < candidate.maxAgeMonths,
      );
      if (!band) {
        return {
          ok: false,
          reason: 'Child age does not fall within any approved age band.',
          ruleType: rule.type,
        };
      }
      return { ok: true, doseMg: band.doseMg, ruleType: rule.type };
    }
    case 'FIXED': {
      if (!isPositiveFinite(rule.doseMg)) {
        return { ok: false, reason: 'Fixed dose is not valid.', ruleType: rule.type };
      }
      return { ok: true, doseMg: rule.doseMg, ruleType: rule.type };
    }
    case 'PRESCRIBED_ONLY': {
      return {
        ok: false,
        reason:
          'This medication must be dosed according to a prescription or healthcare professional instructions.',
        ruleType: rule.type,
      };
    }
    default: {
      const exhaustive: never = rule;
      return { ok: false, reason: `Unsupported dose rule: ${String(exhaustive)}`, ruleType: 'FIXED' };
    }
  }
}
