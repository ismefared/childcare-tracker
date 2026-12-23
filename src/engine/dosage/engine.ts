import type {
  Child,
  ClinicalMedicationConfig,
  CumulativeWindow,
  DoseRule,
  MedicationRecord,
} from '@/types/domain';
import { MEDICATION_LABELS } from '@/types/domain';
import {
  calculateAge,
  daysBetweenLocalDates,
  isValidDateString,
  parseLocalDate,
  startOfLocalDay,
  startOfNextLocalDay,
} from '@/utils/date';
import type { AgeParts } from '@/utils/date';
import { validateConfigFields } from '@/engine/clinical-config/validation';
import { resolveDoseMg } from './doseRule';

export const DEFAULT_WEIGHT_FRESHNESS_DAYS = {
  defaultDays: 30,
  under12MonthsDays: 14,
};

const DAY_MS = 86_400_000;
const EPS = 1e-9;

export type CalculationErrorCode =
  | 'CONFIG_NOT_ACTIVE'
  | 'CONFIG_INVALID'
  | 'AGE_INVALID'
  | 'AGE_OUT_OF_RANGE'
  | 'WEIGHT_REQUIRED'
  | 'WEIGHT_INVALID'
  | 'WEIGHT_OUT_OF_RANGE'
  | 'WEIGHT_FUTURE'
  | 'WEIGHT_STALE_CONFIRMATION_REQUIRED'
  | 'CLOCK_INCONSISTENT'
  | 'CONTRAINDICATION_BLOCKED'
  | 'PRESCRIBED_ONLY'
  | 'RULE_RESOLUTION_FAILED'
  | 'DAILY_LIMIT_EXCEEDED'
  | 'MAX_ADMINISTRATIONS_REACHED'
  | 'MIN_INTERVAL_NOT_ELAPSED'
  | 'ROUNDING_BELOW_INCREMENT';

export interface WeightInput {
  weightKg: number;
  measuredAt: string; // YYYY-MM-DD
  recordId?: string;
}

export interface DoseCalculationInput {
  config: ClinicalMedicationConfig;
  child: Pick<Child, 'id' | 'dateOfBirth'>;
  asOf: Date;
  weight?: WeightInput;
  acknowledgeStaleWeight?: boolean;
  contraindicationCodes?: string[];
  recentRecords: MedicationRecord[];
  weightFreshness?: { defaultDays: number; under12MonthsDays: number };
}

export interface DoseCalculationSuccess {
  ok: true;
  doseMg: number;
  doseMgUnrounded: number;
  volumeMl: number;
  volumeMlUnrounded: number;
  concentrationMgPerMl: number;
  ruleType: DoseRule['type'];
  age: AgeParts;
  ageMonths: number;
  weightKg?: number;
  weightMeasuredAt?: string;
  configId: string;
  configVersion: string;
  warnings: string[];
  dailyLimitMg?: number;
  existingDailyDoseMg: number;
  maxSingleDoseMg?: number;
}

export interface DoseCalculationFailure {
  ok: false;
  code: CalculationErrorCode;
  message: string;
  earliestEligibleAt?: string;
  details?: Record<string, unknown>;
}

export type DoseCalculationResult = DoseCalculationSuccess | DoseCalculationFailure;

function fail(
  code: CalculationErrorCode,
  message: string,
  extra?: Pick<DoseCalculationFailure, 'earliestEligibleAt' | 'details'>,
): DoseCalculationFailure {
  return { ok: false, code, message, ...extra };
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function roundTo(value: number, decimals = 6): number {
  return Number(value.toFixed(decimals));
}

function isAdministered(record: MedicationRecord): boolean {
  return (
    record.status === 'ADMINISTERED' &&
    !record.supersededById &&
    typeof record.administeredAt === 'string' &&
    !Number.isNaN(new Date(record.administeredAt).getTime())
  );
}

function inWindow(records: MedicationRecord[], windowStart: Date, asOf: Date, window: CumulativeWindow) {
  return records.filter((record) => {
    const time = new Date(record.administeredAt as string).getTime();
    if (time > asOf.getTime()) return false;
    return window === 'CALENDAR_DAY'
      ? time >= windowStart.getTime()
      : time > windowStart.getTime();
  });
}

function sortByAdministeredAt(records: MedicationRecord[]): MedicationRecord[] {
  return [...records].sort(
    (a, b) =>
      new Date(a.administeredAt as string).getTime() -
      new Date(b.administeredAt as string).getTime(),
  );
}

function windowExitTime(
  records: MedicationRecord[],
  window: CumulativeWindow,
  asOf: Date,
  exitCount = 1,
): string | undefined {
  if (records.length === 0) return undefined;
  if (window === 'CALENDAR_DAY') {
    return startOfNextLocalDay(asOf).toISOString();
  }
  const sorted = sortByAdministeredAt(records);
  const target = sorted[Math.min(exitCount - 1, sorted.length - 1)];
  return new Date(new Date(target.administeredAt as string).getTime() + DAY_MS).toISOString();
}

export function calculateDose(input: DoseCalculationInput): DoseCalculationResult {
  const { config, child, asOf } = input;

  if (!(asOf instanceof Date) || Number.isNaN(asOf.getTime())) {
    return fail('CONFIG_INVALID', 'Reference time is invalid.');
  }

  if (config.status !== 'ACTIVE') {
    return fail(
      'CONFIG_NOT_ACTIVE',
      `Medication calculation is unavailable because the clinical configuration is ${config.status}.`,
    );
  }

  const configErrors = validateConfigFields(config);
  if (configErrors.length > 0) {
    return fail(
      'CONFIG_INVALID',
      'The clinical configuration is not valid and cannot be used for calculation.',
      { details: { errors: configErrors } },
    );
  }

  let age: AgeParts;
  try {
    age = calculateAge(child.dateOfBirth, asOf);
  } catch {
    return fail('AGE_INVALID', 'Child age could not be calculated. Check the date of birth.');
  }
  const ageMonths = age.exactMonths;

  if (config.minimumAgeMonths !== undefined && ageMonths < config.minimumAgeMonths) {
    return fail(
      'AGE_OUT_OF_RANGE',
      `Child age is below the minimum age for this configuration (${config.minimumAgeMonths} months).`,
    );
  }
  if (config.maximumAgeMonths !== undefined && ageMonths > config.maximumAgeMonths) {
    return fail(
      'AGE_OUT_OF_RANGE',
      `Child age is above the maximum age for this configuration (${config.maximumAgeMonths} months).`,
    );
  }

  const warnings: string[] = [];

  // Device clock integrity: the current time must not precede any recorded administration.
  const childAdministered = input.recentRecords.filter(
    (record) => record.childId === child.id && isAdministered(record),
  );
  const latestRecord = childAdministered.reduce<MedicationRecord | undefined>((latest, record) => {
    if (!latest) return record;
    return new Date(record.administeredAt as string).getTime() >
      new Date(latest.administeredAt as string).getTime()
      ? record
      : latest;
  }, undefined);
  if (latestRecord) {
    const latestTime = new Date(latestRecord.administeredAt as string).getTime();
    if (asOf.getTime() < latestTime) {
      return fail(
        'CLOCK_INCONSISTENT',
        'The device clock appears to be earlier than a recorded administration. Check the device date and time before calculating.',
        { details: { latestAdministeredAt: latestRecord.administeredAt } },
      );
    }
  }

  const ruleType = config.doseRule.type;
  const weightBasedRule = ruleType === 'MG_PER_KG' || ruleType === 'WEIGHT_BAND';
  let weightKg: number | undefined;
  let weightMeasuredAt: string | undefined;

  if (weightBasedRule) {
    if (!input.weight) {
      return fail(
        'WEIGHT_REQUIRED',
        'A current weight measurement is required for this weight-based configuration.',
      );
    }
    weightKg = input.weight.weightKg;
    weightMeasuredAt = input.weight.measuredAt;

    if (!isPositiveFinite(weightKg)) {
      return fail('WEIGHT_INVALID', 'Weight must be a positive number.');
    }
    if (config.minimumWeightKg !== undefined && weightKg < config.minimumWeightKg) {
      return fail(
        'WEIGHT_OUT_OF_RANGE',
        `Weight is below the minimum weight for this configuration (${config.minimumWeightKg} kg).`,
      );
    }
    if (config.maximumWeightKg !== undefined && weightKg > config.maximumWeightKg) {
      return fail(
        'WEIGHT_OUT_OF_RANGE',
        `Weight is above the maximum weight for this configuration (${config.maximumWeightKg} kg).`,
      );
    }
    if (!isValidDateString(weightMeasuredAt)) {
      return fail('WEIGHT_INVALID', 'The weight measurement date is invalid.');
    }
    if (parseLocalDate(weightMeasuredAt).getTime() > startOfLocalDay(asOf).getTime()) {
      return fail('WEIGHT_FUTURE', 'The weight measurement date cannot be in the future.');
    }

    const freshness = input.weightFreshness ?? DEFAULT_WEIGHT_FRESHNESS_DAYS;
    const thresholdDays =
      ageMonths < 12 ? freshness.under12MonthsDays : freshness.defaultDays;
    const weightAgeDays = daysBetweenLocalDates(
      parseLocalDate(weightMeasuredAt),
      startOfLocalDay(asOf),
    );
    if (weightAgeDays > thresholdDays) {
      if (!input.acknowledgeStaleWeight) {
        return fail(
          'WEIGHT_STALE_CONFIRMATION_REQUIRED',
          `The selected weight was measured ${weightAgeDays} days ago. Confirm that it is still appropriate to use.`,
          {
            details: {
              weightAgeDays,
              thresholdDays,
              measuredAt: weightMeasuredAt,
            },
          },
        );
      }
      warnings.push(
        `This weight was measured ${weightAgeDays} days ago (${weightMeasuredAt}). Confirm it is still current.`,
      );
    }
  }

  const selectedCodes = new Set(input.contraindicationCodes ?? []);
  const blockedContraindications = config.contraindications.filter(
    (item) => selectedCodes.has(item.code) && item.severity === 'BLOCK',
  );
  if (blockedContraindications.length > 0) {
    return fail(
      'CONTRAINDICATION_BLOCKED',
      `Calculation blocked because of contraindication: ${blockedContraindications
        .map((item) => item.label)
        .join('; ')}.`,
    );
  }
  for (const item of config.contraindications) {
    if (selectedCodes.has(item.code) && item.severity === 'WARN') {
      warnings.push(`Caution — ${item.label}`);
    }
  }

  const resolution = resolveDoseMg(config.doseRule, { weightKg, ageMonths });
  if (!resolution.ok) {
    return fail(
      ruleType === 'PRESCRIBED_ONLY' ? 'PRESCRIBED_ONLY' : 'RULE_RESOLUTION_FAILED',
      resolution.reason,
    );
  }
  const ruleDoseMg = resolution.doseMg;

  // Cumulative eligibility window (same active ingredient across all products).
  const sameIngredient = childAdministered.filter(
    (record) => record.activeIngredient === config.activeIngredient,
  );
  const windowStart =
    config.cumulativeWindow === 'ROLLING_24H'
      ? new Date(asOf.getTime() - DAY_MS)
      : startOfLocalDay(asOf);
  const recordsInWindow = inWindow(sameIngredient, windowStart, asOf, config.cumulativeWindow);
  const existingDailyDoseMg = roundTo(
    recordsInWindow.reduce((sum, record) => sum + (record.administeredDoseMg ?? 0), 0),
  );

  const dailyLimits: number[] = [];
  if (config.maximumDailyDoseMg !== undefined) dailyLimits.push(config.maximumDailyDoseMg);
  if (config.maximumDailyDoseMgPerKg !== undefined) {
    if (weightKg === undefined) {
      return fail(
        'CONFIG_INVALID',
        'Configuration defines a weight-based daily limit that cannot be evaluated without weight.',
      );
    }
    dailyLimits.push(config.maximumDailyDoseMgPerKg * weightKg);
  }
  const dailyLimitMg = dailyLimits.length > 0 ? Math.min(...dailyLimits) : undefined;

  if (dailyLimitMg !== undefined) {
    const remaining = dailyLimitMg - existingDailyDoseMg;
    if (remaining <= EPS) {
      return fail(
        'DAILY_LIMIT_EXCEEDED',
        'The maximum daily dose for this active ingredient has already been reached for the current dose window.',
        {
          earliestEligibleAt: windowExitTime(
            recordsInWindow,
            config.cumulativeWindow,
            asOf,
          ),
        },
      );
    }
  }

  if (config.maximumAdministrationsPerDay !== undefined) {
    const maxAdmins = config.maximumAdministrationsPerDay;
    if (recordsInWindow.length >= maxAdmins) {
      const sorted = sortByAdministeredAt(recordsInWindow);
      const exitCount = recordsInWindow.length - maxAdmins + 1;
      return fail(
        'MAX_ADMINISTRATIONS_REACHED',
        `The maximum number of administrations for this active ingredient in the current dose window (${maxAdmins}) has been reached.`,
        {
          earliestEligibleAt:
            config.cumulativeWindow === 'CALENDAR_DAY'
              ? startOfNextLocalDay(asOf).toISOString()
              : windowExitTime(sorted, config.cumulativeWindow, asOf, exitCount),
        },
      );
    }
  }

  if (config.minimumIntervalHours !== undefined) {
    const sorted = sortByAdministeredAt(sameIngredient);
    const latest = sorted[sorted.length - 1];
    if (latest) {
      const nextEligibleTime =
        new Date(latest.administeredAt as string).getTime() +
        config.minimumIntervalHours * 3_600_000;
      if (asOf.getTime() < nextEligibleTime) {
        return fail(
          'MIN_INTERVAL_NOT_ELAPSED',
          `The minimum dosing interval of ${config.minimumIntervalHours} hours has not yet elapsed.`,
          {
            earliestEligibleAt: new Date(nextEligibleTime).toISOString(),
            details: { lastAdministeredAt: latest.administeredAt },
          },
        );
      }
    }
  }

  const singleLimits: number[] = [];
  if (config.maximumSingleDoseMg !== undefined) singleLimits.push(config.maximumSingleDoseMg);
  if (config.maximumSingleDoseMgPerKg !== undefined) {
    if (weightKg === undefined) {
      return fail(
        'CONFIG_INVALID',
        'Configuration defines a weight-based single-dose limit that cannot be evaluated without weight.',
      );
    }
    singleLimits.push(config.maximumSingleDoseMgPerKg * weightKg);
  }
  const maxSingleDoseMg = singleLimits.length > 0 ? Math.min(...singleLimits) : undefined;

  let doseMgUnrounded = ruleDoseMg;
  if (maxSingleDoseMg !== undefined) doseMgUnrounded = Math.min(doseMgUnrounded, maxSingleDoseMg);
  if (dailyLimitMg !== undefined) {
    doseMgUnrounded = Math.min(doseMgUnrounded, dailyLimitMg - existingDailyDoseMg);
  }
  if (!(doseMgUnrounded > 0)) {
    return fail('DAILY_LIMIT_EXCEEDED', 'No safe dose remains within the configured limits.');
  }

  const concentrationMgPerMl = config.concentrationMg / config.concentrationVolumeMl;
  if (!isPositiveFinite(concentrationMgPerMl)) {
    return fail('CONFIG_INVALID', 'The product concentration is not valid.');
  }
  const increment = config.measurementIncrementMl;
  if (!isPositiveFinite(increment)) {
    return fail('CONFIG_INVALID', 'The product measurement increment is not valid.');
  }

  const volumeMlUnrounded = doseMgUnrounded / concentrationMgPerMl;
  const roundDownVolume = (volume: number): number =>
    roundTo(Math.floor((volume + EPS) / increment) * increment, 6);

  let volumeMl = roundDownVolume(volumeMlUnrounded);

  const withinLimits = (volume: number): boolean => {
    const mg = volume * concentrationMgPerMl;
    if (maxSingleDoseMg !== undefined && mg > maxSingleDoseMg + EPS) return false;
    if (dailyLimitMg !== undefined && existingDailyDoseMg + mg > dailyLimitMg + EPS) return false;
    return true;
  };

  let guard = 0;
  while (volumeMl > 0 && !withinLimits(volumeMl) && guard < 10_000) {
    volumeMl = roundTo(volumeMl - increment, 6);
    guard += 1;
  }

  if (volumeMl <= 0) {
    return fail(
      'ROUNDING_BELOW_INCREMENT',
      'The safe calculated dose is smaller than one measurable increment for this product.',
    );
  }

  const doseMg = roundTo(volumeMl * concentrationMgPerMl);

  // Duplicate active-ingredient exposure warning across products.
  const last24hStart = new Date(asOf.getTime() - DAY_MS);
  const duplicateOtherProduct = inWindow(
    sameIngredient,
    last24hStart,
    asOf,
    'ROLLING_24H',
  ).find((record) =>
    record.productId
      ? record.productId !== config.productId
      : record.productName !== config.productName,
  );
  if (duplicateOtherProduct) {
    warnings.push(
      `Another ${MEDICATION_LABELS[config.activeIngredient]} product (${duplicateOtherProduct.productName}) was administered in the last 24 hours. Avoid duplicate active-ingredient exposure.`,
    );
  }

  return {
    ok: true,
    doseMg,
    doseMgUnrounded: roundTo(doseMgUnrounded),
    volumeMl,
    volumeMlUnrounded: roundTo(volumeMlUnrounded, 6),
    concentrationMgPerMl,
    ruleType,
    age,
    ageMonths,
    weightKg,
    weightMeasuredAt,
    configId: config.id,
    configVersion: config.version,
    warnings,
    dailyLimitMg,
    existingDailyDoseMg,
    maxSingleDoseMg,
  };
}
