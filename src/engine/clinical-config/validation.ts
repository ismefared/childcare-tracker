import type {
  ClinicalMedicationConfig,
  ConfigStatus,
  DoseRule,
  MedicationProduct,
} from '@/types/domain';

export const CONFIG_STATUSES: ConfigStatus[] = ['DRAFT', 'VERIFIED', 'ACTIVE', 'RETIRED'];

const ALLOWED_TRANSITIONS: Record<ConfigStatus, ConfigStatus[]> = {
  DRAFT: ['VERIFIED'],
  VERIFIED: ['ACTIVE', 'DRAFT'],
  ACTIVE: ['RETIRED'],
  RETIRED: [],
};

export function canTransition(from: ConfigStatus, to: ConfigStatus): boolean {
  return ALLOWED_TRANSITIONS[from]?.includes(to) ?? false;
}

function isPositiveFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

function isNonNegativeFinite(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

export function validateDoseRule(rule: DoseRule): string[] {
  const errors: string[] = [];
  switch (rule.type) {
    case 'MG_PER_KG': {
      if (!isPositiveFinite(rule.doseMgPerKg)) {
        errors.push('Dose per kg must be a positive number.');
      }
      break;
    }
    case 'FIXED': {
      if (!isPositiveFinite(rule.doseMg)) {
        errors.push('Fixed dose must be a positive number.');
      }
      break;
    }
    case 'WEIGHT_BAND': {
      if (!Array.isArray(rule.bands) || rule.bands.length === 0) {
        errors.push('Weight band rule requires at least one band.');
        break;
      }
      rule.bands.forEach((band, index) => {
        if (!isPositiveFinite(band.minWeightKg)) {
          errors.push(`Weight band ${index + 1}: minimum weight must be positive.`);
        }
        if (!isPositiveFinite(band.maxWeightKg)) {
          errors.push(`Weight band ${index + 1}: maximum weight must be positive.`);
        }
        if (
          isPositiveFinite(band.minWeightKg) &&
          isPositiveFinite(band.maxWeightKg) &&
          band.maxWeightKg <= band.minWeightKg
        ) {
          errors.push(`Weight band ${index + 1}: maximum weight must exceed minimum weight.`);
        }
        if (!isPositiveFinite(band.doseMg)) {
          errors.push(`Weight band ${index + 1}: dose must be positive.`);
        }
        if (index > 0) {
          const previous = rule.bands[index - 1];
          if (band.minWeightKg < previous.minWeightKg) {
            errors.push('Weight bands must be sorted in ascending order.');
          }
          if (isPositiveFinite(previous.maxWeightKg) && isPositiveFinite(band.minWeightKg)) {
            if (Math.abs(band.minWeightKg - previous.maxWeightKg) > 1e-9) {
              if (band.minWeightKg < previous.maxWeightKg) {
                errors.push(`Weight band ${index + 1} overlaps the previous band.`);
              } else {
                errors.push(`Weight band ${index + 1} leaves a gap after the previous band.`);
              }
            }
          }
        }
      });
      break;
    }
    case 'AGE_BAND': {
      if (!Array.isArray(rule.bands) || rule.bands.length === 0) {
        errors.push('Age band rule requires at least one band.');
        break;
      }
      rule.bands.forEach((band, index) => {
        if (!isNonNegativeFinite(band.minAgeMonths)) {
          errors.push(`Age band ${index + 1}: minimum age must be zero or greater.`);
        }
        if (!isPositiveFinite(band.maxAgeMonths)) {
          errors.push(`Age band ${index + 1}: maximum age must be positive.`);
        }
        if (
          isNonNegativeFinite(band.minAgeMonths) &&
          isPositiveFinite(band.maxAgeMonths) &&
          band.maxAgeMonths <= band.minAgeMonths
        ) {
          errors.push(`Age band ${index + 1}: maximum age must exceed minimum age.`);
        }
        if (!isPositiveFinite(band.doseMg)) {
          errors.push(`Age band ${index + 1}: dose must be positive.`);
        }
        if (index > 0) {
          const previous = rule.bands[index - 1];
          if (band.minAgeMonths < previous.minAgeMonths) {
            errors.push('Age bands must be sorted in ascending order.');
          }
          if (
            isPositiveFinite(previous.maxAgeMonths) &&
            isNonNegativeFinite(band.minAgeMonths) &&
            Math.abs(band.minAgeMonths - previous.maxAgeMonths) > 1e-9
          ) {
            if (band.minAgeMonths < previous.maxAgeMonths) {
              errors.push(`Age band ${index + 1} overlaps the previous band.`);
            } else {
              errors.push(`Age band ${index + 1} leaves a gap after the previous band.`);
            }
          }
        }
      });
      break;
    }
    case 'PRESCRIBED_ONLY':
      break;
    default: {
      const exhaustive: never = rule;
      errors.push(`Unsupported dose rule: ${String(exhaustive)}`);
    }
  }
  return errors;
}

/**
 * Validates the cetirizine weight-based guard defined in section 8.2C:
 * MG_PER_KG is rejected unless explicitly flagged and professionally reviewed.
 */
export function validateCetirizineWeightGuard(config: {
  medicationId: string;
  doseRule: DoseRule;
  allowWeightBasedDosing?: boolean;
  verificationMethod?: string;
}): string[] {
  if (config.medicationId !== 'CETIRIZINE') return [];
  if (config.doseRule.type !== 'MG_PER_KG') return [];
  const errors: string[] = [];
  if (config.allowWeightBasedDosing !== true) {
    errors.push(
      'Cetirizine may not use a weight-based (MG_PER_KG) rule without allowWeightBasedDosing explicitly enabled.',
    );
  }
  if (config.verificationMethod !== 'PROFESSIONAL_REVIEW') {
    errors.push(
      'Cetirizine weight-based dosing requires verificationMethod PROFESSIONAL_REVIEW.',
    );
  }
  return errors;
}

export function validateConfigFields(
  config: ClinicalMedicationConfig,
  options?: { enforceCetirizineGuard?: boolean },
): string[] {
  const errors: string[] = [];

  if (!config.id?.trim()) errors.push('Configuration ID is required.');
  if (!config.version?.trim()) errors.push('Configuration version is required.');
  if (!config.productId?.trim()) errors.push('A product must be selected.');
  if (!config.productName?.trim()) errors.push('Product name is required.');

  if (!isPositiveFinite(config.concentrationMg)) {
    errors.push('Concentration (mg) must be positive.');
  }
  if (!isPositiveFinite(config.concentrationVolumeMl)) {
    errors.push('Concentration volume (ml) must be positive.');
  }
  if (!isPositiveFinite(config.measurementIncrementMl)) {
    errors.push('Measurement increment (ml) must be positive.');
  }

  errors.push(...validateDoseRule(config.doseRule));
  if (options?.enforceCetirizineGuard !== false) {
    errors.push(...validateCetirizineWeightGuard(config));
  }

  if (
    config.minimumAgeMonths !== undefined &&
    !isNonNegativeFinite(config.minimumAgeMonths)
  ) {
    errors.push('Minimum age must be zero or greater.');
  }
  if (config.maximumAgeMonths !== undefined) {
    if (!isPositiveFinite(config.maximumAgeMonths)) {
      errors.push('Maximum age must be positive.');
    } else if (
      config.minimumAgeMonths !== undefined &&
      config.maximumAgeMonths < config.minimumAgeMonths
    ) {
      errors.push('Maximum age must not be lower than minimum age.');
    }
  }

  if (config.minimumWeightKg !== undefined && !isPositiveFinite(config.minimumWeightKg)) {
    errors.push('Minimum weight must be positive.');
  }
  if (config.maximumWeightKg !== undefined) {
    if (!isPositiveFinite(config.maximumWeightKg)) {
      errors.push('Maximum weight must be positive.');
    } else if (
      config.minimumWeightKg !== undefined &&
      config.maximumWeightKg < config.minimumWeightKg
    ) {
      errors.push('Maximum weight must not be lower than minimum weight.');
    }
  }

  const limitFields: (keyof ClinicalMedicationConfig)[] = [
    'maximumSingleDoseMg',
    'maximumSingleDoseMgPerKg',
    'maximumDailyDoseMg',
    'maximumDailyDoseMgPerKg',
  ];
  for (const field of limitFields) {
    const value = config[field];
    if (value !== undefined && !isPositiveFinite(value)) {
      errors.push(`${String(field)} must be positive when defined.`);
    }
  }

  if (config.cumulativeWindow !== 'ROLLING_24H' && config.cumulativeWindow !== 'CALENDAR_DAY') {
    errors.push('A valid cumulative window must be selected.');
  }

  if (config.minimumIntervalHours !== undefined && !isPositiveFinite(config.minimumIntervalHours)) {
    errors.push('Minimum interval must be positive.');
  }
  if (config.maximumAdministrationsPerDay !== undefined) {
    if (
      !isPositiveFinite(config.maximumAdministrationsPerDay) ||
      !Number.isInteger(config.maximumAdministrationsPerDay)
    ) {
      errors.push('Maximum administrations per day must be a positive whole number.');
    }
  }

  if (!Array.isArray(config.contraindications)) {
    errors.push('Contraindications must be a list.');
  } else {
    const seen = new Set<string>();
    config.contraindications.forEach((item) => {
      if (!item.code?.trim() || !item.label?.trim()) {
        errors.push('Every contraindication needs a code and a label.');
      }
      if (seen.has(item.code)) {
        errors.push(`Duplicate contraindication code: ${item.code}`);
      }
      seen.add(item.code);
      if (item.severity !== 'BLOCK' && item.severity !== 'WARN') {
        errors.push(`Contraindication ${item.code} must be BLOCK or WARN.`);
      }
    });
  }

  return errors;
}

/**
 * Additional safety rules required before a configuration may be activated.
 */
export function validateConfigForActivation(config: ClinicalMedicationConfig): string[] {
  const errors = validateConfigFields(config);
  if (config.status !== 'VERIFIED') {
    errors.push('Only a VERIFIED configuration can be activated.');
  }
  if (!config.clinicalReference?.trim()) {
    errors.push('Clinical reference is required.');
  }
  if (!config.referenceVersion?.trim()) {
    errors.push('Reference version is required.');
  }
  if (!config.verifiedBy?.trim()) {
    errors.push('Verifier (verifiedBy) is required.');
  }
  if (!config.verifiedAt?.trim()) {
    errors.push('Verification date (verifiedAt) is required.');
  }
  if (
    config.verificationMethod !== 'LEAFLET_ATTESTATION' &&
    config.verificationMethod !== 'PROFESSIONAL_REVIEW'
  ) {
    errors.push('Verification method is required.');
  }

  // PRESCRIBED_ONLY never calculates a dose, so numeric dose limits and dosing
  // frequency are not applicable; it can be activated to communicate "follow the
  // prescription" instead of falling back to a generic unavailable message.
  if (config.doseRule.type !== 'PRESCRIBED_ONLY') {
    const hasDailyLimit =
      config.maximumDailyDoseMg !== undefined || config.maximumDailyDoseMgPerKg !== undefined;
    if (!hasDailyLimit) {
      errors.push('A maximum daily dose or maximum daily dose per kg is required.');
    }

    const needsSingleLimit = config.doseRule.type === 'MG_PER_KG';
    if (
      needsSingleLimit &&
      config.maximumSingleDoseMg === undefined &&
      config.maximumSingleDoseMgPerKg === undefined
    ) {
      errors.push('A maximum single dose is required for MG_PER_KG rules.');
    }

    if (
      config.minimumIntervalHours === undefined &&
      config.maximumAdministrationsPerDay === undefined
    ) {
      errors.push('A minimum dosing interval or maximum administrations per day is required.');
    }

    const weightBasedLimit =
      config.maximumSingleDoseMgPerKg !== undefined ||
      config.maximumDailyDoseMgPerKg !== undefined;
    if (
      weightBasedLimit &&
      config.doseRule.type !== 'MG_PER_KG' &&
      config.doseRule.type !== 'WEIGHT_BAND'
    ) {
      errors.push('Weight-based limits require a weight-based dose rule.');
    }
  }

  return errors;
}

export function validateConfigForVerification(config: ClinicalMedicationConfig): string[] {
  const errors = validateConfigFields(config);
  if (!config.clinicalReference?.trim()) errors.push('Clinical reference is required.');
  if (!config.referenceVersion?.trim()) errors.push('Reference version is required.');
  if (!config.verifiedBy?.trim()) errors.push('Verifier (verifiedBy) is required.');
  if (!config.verifiedAt?.trim()) errors.push('Verification date (verifiedAt) is required.');
  if (
    config.verificationMethod !== 'LEAFLET_ATTESTATION' &&
    config.verificationMethod !== 'PROFESSIONAL_REVIEW'
  ) {
    errors.push('Verification method is required.');
  }
  return errors;
}

export function productSnapshotMatchesConfig(
  config: ClinicalMedicationConfig,
  product: MedicationProduct,
): boolean {
  return (
    config.productId === product.id &&
    config.medicationId === product.medicationId &&
    config.activeIngredient === product.activeIngredient &&
    config.formulation === product.formulation &&
    config.concentrationMg === product.concentrationMg &&
    config.concentrationVolumeMl === product.concentrationVolumeMl &&
    config.measurementIncrementMl === product.measurementIncrementMl
  );
}
