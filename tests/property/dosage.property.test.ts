import { describe, expect, it } from 'vitest';
import * as fc from 'fast-check';

import { calculateDose } from '@/engine/dosage/engine';
import { FIXED_NOW, makeActiveConfig, makeChild, makeRecord } from '../fixtures/clinicalFixtures';

const child = makeChild();
const asOf = FIXED_NOW;
const weightDate = '2026-03-09';

function runWithConfig(
  config = makeActiveConfig({ maximumSingleDoseMg: 200 }),
  weightKg = 14,
  existing: { doseMg: number; hoursAgo: number } | null = null,
) {
  return calculateDose({
    config,
    child,
    asOf,
    weight: { weightKg, measuredAt: weightDate },
    recentRecords: existing
      ? [
          makeRecord({
            id: 'existing',
            administeredAt: new Date(asOf.getTime() - existing.hoursAgo * 3_600_000).toISOString(),
            administeredDoseMg: existing.doseMg,
          }),
        ]
      : [],
  });
}

describe('dosage engine property-based tests', () => {
  it('never returns a dose above the configured maximum and never rounds upward', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 4, max: 50, noNaN: true, noDefaultInfinity: true }),
        (weightKg) => {
          const result = runWithConfig(
            makeActiveConfig({ maximumSingleDoseMg: 200 }),
            weightKg,
          );
          if (!result.ok) return true;
          expect(result.doseMg).toBeLessThanOrEqual(200 + 1e-6);
          expect(result.volumeMl).toBeLessThanOrEqual(result.volumeMlUnrounded + 1e-9);
          expect(result.doseMg).toBeLessThanOrEqual(result.doseMgUnrounded + 1e-6);
          const steps = result.volumeMl / 0.25;
          expect(Math.abs(steps - Math.round(steps))).toBeLessThan(1e-6);
          return true;
        },
      ),
      { numRuns: 150 },
    );
  });

  it('never produces a valid dose for non-positive, NaN or infinite weight', () => {
    fc.assert(
      fc.property(fc.double({ min: -1000, max: 0, noNaN: true }), (weightKg) => {
        expect(runWithConfig(undefined, weightKg).ok).toBe(false);
        return true;
      }),
      { numRuns: 80 },
    );
    for (const badWeight of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
      expect(runWithConfig(undefined, badWeight).ok).toBe(false);
    }
  });

  it('never produces a valid dose for non-positive concentration', () => {
    fc.assert(
      fc.property(fc.double({ min: -100, max: 0, noNaN: true }), (concentrationMg) => {
        const result = runWithConfig(makeActiveConfig({ concentrationMg }));
        expect(result.ok).toBe(false);
        return true;
      }),
      { numRuns: 50 },
    );
  });

  it('increasing weight never bypasses the fixed maximum dose', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 4, max: 30, noNaN: true }),
        fc.double({ min: 0.01, max: 20, noNaN: true }),
        (low, delta) => {
          const high = Math.min(low + delta, 50);
          const config = makeActiveConfig({ maximumSingleDoseMg: 200 });
          const lowResult = runWithConfig(config, low);
          const highResult = runWithConfig(config, high);
          if (highResult.ok) {
            expect(highResult.doseMg).toBeLessThanOrEqual(200 + 1e-6);
          }
          if (lowResult.ok) {
            expect(lowResult.doseMg).toBeLessThanOrEqual(200 + 1e-6);
          }
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });

  it('existing cumulative dose plus the new dose never exceeds the daily limit', () => {
    fc.assert(
      fc.property(
        fc.double({ min: 0, max: 2100, noNaN: true }),
        fc.double({ min: 4, max: 50, noNaN: true }),
        (existingDose, weightKg) => {
          const config = makeActiveConfig({
            maximumDailyDoseMg: 2000,
            minimumIntervalHours: undefined,
            maximumAdministrationsPerDay: undefined,
          });
          const result = runWithConfig(config, weightKg, {
            doseMg: existingDose,
            hoursAgo: 8,
          });
          if (result.ok) {
            expect(result.existingDailyDoseMg + result.doseMg).toBeLessThanOrEqual(2000 + 1e-6);
          }
          return true;
        },
      ),
      { numRuns: 150 },
    );
  });

  it('never returns a result for PRESCRIBED_ONLY or non-ACTIVE configurations', () => {
    const prescribed = runWithConfig(makeActiveConfig({ doseRule: { type: 'PRESCRIBED_ONLY' } }));
    expect(prescribed.ok).toBe(false);
    const draft = runWithConfig(makeActiveConfig({ status: 'DRAFT' }));
    expect(draft.ok).toBe(false);
    const retired = runWithConfig(makeActiveConfig({ status: 'RETIRED' }));
    expect(retired.ok).toBe(false);
  });
});
