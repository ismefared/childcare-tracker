import type { ClinicalConfigDraftInput } from '@/database/repositories/clinicalConfig.repo';
import type {
  Child,
  ClinicalMedicationConfig,
  DoseRule,
  MedicationProduct,
  MedicationRecord,
} from '@/types/domain';

/**
 * SYNTHETIC_TEST_ONLY fixtures.
 * These values are invented for tests and must never be imported into the
 * application source or treated as clinical guidance.
 */
export const SYNTHETIC_TEST_MARKER = 'SYNTHETIC_TEST_ONLY';

export const FIXED_NOW = new Date(2026, 2, 10, 12, 0, 0); // 10 March 2026 12:00 local

export function makeChild(overrides: Partial<Child> = {}): Child {
  return {
    id: 'child_test',
    name: 'Test Child',
    dateOfBirth: '2024-01-15',
    gender: 'UNSPECIFIED',
    allergies: [],
    medicalConditions: [],
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeProduct(overrides: Partial<MedicationProduct> = {}): MedicationProduct {
  return {
    id: 'product_test_para',
    medicationId: 'PARACETAMOL',
    brandName: 'SYNTHETIC_TEST_ONLY product',
    activeIngredient: 'PARACETAMOL',
    formulation: 'ORAL_SUSPENSION',
    concentrationMg: 120,
    concentrationVolumeMl: 5,
    measurementIncrementMl: 0.25,
    archived: false,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeDoseRule(overrides: Partial<Extract<DoseRule, { type: 'MG_PER_KG' }>> = {}): DoseRule {
  return { type: 'MG_PER_KG', doseMgPerKg: 10, ...overrides };
}

export function makeDraftInput(
  overrides: Partial<ClinicalConfigDraftInput> = {},
): ClinicalConfigDraftInput {
  return {
    doseRule: makeDoseRule(),
    minimumAgeMonths: 3,
    maximumAgeMonths: 144,
    minimumWeightKg: 4,
    maximumWeightKg: 50,
    maximumSingleDoseMg: 500,
    maximumSingleDoseMgPerKg: 15,
    maximumDailyDoseMg: 2000,
    cumulativeWindow: 'ROLLING_24H',
    minimumIntervalHours: 6,
    maximumAdministrationsPerDay: 4,
    contraindications: [
      { code: 'liver_disease', label: 'Liver disease', severity: 'BLOCK' },
      { code: 'other_paracetamol_product', label: 'Other paracetamol product', severity: 'WARN' },
    ],
    clinicalReference: 'SYNTHETIC_TEST_ONLY reference',
    referenceVersion: 'test-1',
    ...overrides,
  };
}

export function makeActiveConfig(
  overrides: Partial<ClinicalMedicationConfig> = {},
): ClinicalMedicationConfig {
  return {
    id: 'config_test_para',
    version: '1.0.0',
    medicationId: 'PARACETAMOL',
    productId: 'product_test_para',
    productName: 'SYNTHETIC_TEST_ONLY product',
    activeIngredient: 'PARACETAMOL',
    formulation: 'ORAL_SUSPENSION',
    concentrationMg: 120,
    concentrationVolumeMl: 5,
    measurementIncrementMl: 0.25,
    doseRule: makeDoseRule(),
    minimumAgeMonths: 3,
    maximumAgeMonths: 144,
    minimumWeightKg: 4,
    maximumWeightKg: 50,
    maximumSingleDoseMg: 500,
    maximumSingleDoseMgPerKg: 15,
    maximumDailyDoseMg: 2000,
    cumulativeWindow: 'ROLLING_24H',
    minimumIntervalHours: 6,
    maximumAdministrationsPerDay: 4,
    contraindications: [
      { code: 'liver_disease', label: 'Liver disease', severity: 'BLOCK' },
      { code: 'other_paracetamol_product', label: 'Other paracetamol product', severity: 'WARN' },
    ],
    clinicalReference: 'SYNTHETIC_TEST_ONLY reference',
    referenceVersion: 'test-1',
    verifiedBy: 'Synthetic Tester',
    verifiedAt: '2026-01-01',
    verificationMethod: 'LEAFLET_ATTESTATION',
    status: 'ACTIVE',
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

export function makeRecord(overrides: Partial<MedicationRecord> = {}): MedicationRecord {
  return {
    id: 'med_test_1',
    childId: 'child_test',
    medicationId: 'PARACETAMOL',
    productId: 'product_test_para',
    productName: 'SYNTHETIC_TEST_ONLY product',
    activeIngredient: 'PARACETAMOL',
    concentrationMg: 120,
    concentrationVolumeMl: 5,
    weightKg: 14,
    weightMeasuredAt: '2026-03-09',
    ageMonths: 25,
    calculatedDoseMg: 140,
    calculatedVolumeMl: 5.75,
    administeredDoseMg: 140,
    administeredVolumeMl: 5.75,
    status: 'ADMINISTERED',
    calculatedAt: '2026-03-10T01:00:00.000Z',
    administeredAt: '2026-03-10T01:05:00.000Z',
    clinicalConfigId: 'config_test_para',
    clinicalConfigVersion: '1.0.0',
    createdAt: '2026-03-10T01:00:00.000Z',
    updatedAt: '2026-03-10T01:05:00.000Z',
    ...overrides,
  };
}
