export const CANONICAL_INGREDIENTS = ['PARACETAMOL', 'IBUPROFEN', 'CETIRIZINE'] as const;
export type CanonicalIngredient = (typeof CANONICAL_INGREDIENTS)[number];

export const FORMULATIONS = ['ORAL_SUSPENSION', 'ORAL_SOLUTION', 'ORAL_SYRUP'] as const;
export type Formulation = (typeof FORMULATIONS)[number];

export const MEDICATION_LABELS: Record<CanonicalIngredient, string> = {
  PARACETAMOL: 'Paracetamol',
  IBUPROFEN: 'Ibuprofen',
  CETIRIZINE: 'Cetirizine',
};

export const MEDICATION_PURPOSES: Record<CanonicalIngredient, string[]> = {
  PARACETAMOL: ['Fever', 'Mild to moderate pain'],
  IBUPROFEN: ['Fever', 'Pain', 'Inflammation'],
  CETIRIZINE: [
    'Allergic rhinitis',
    'Sneezing',
    'Itchy eyes',
    'Urticaria and other approved allergy indications',
  ],
};

export const FORMULATION_LABELS: Record<Formulation, string> = {
  ORAL_SUSPENSION: 'Oral suspension',
  ORAL_SOLUTION: 'Oral solution',
  ORAL_SYRUP: 'Oral syrup',
};

export interface Child {
  id: string;
  name: string;
  dateOfBirth: string; // YYYY-MM-DD (local date)
  gender?: 'MALE' | 'FEMALE' | 'UNSPECIFIED';
  allergies: string[];
  medicalConditions: string[];
  medicalNotes?: string;
  /** Optional square JPEG data URL stored locally; never remote. */
  photoDataUrl?: string;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type MeasurementType = 'STANDING_HEIGHT' | 'RECUMBENT_LENGTH';

export interface GrowthRecord {
  id: string;
  childId: string;
  measuredAt: string; // YYYY-MM-DD (local date)
  weightKg: number;
  heightCm?: number;
  measurementType: MeasurementType;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DoseBandKg {
  minWeightKg: number;
  maxWeightKg: number;
  doseMg: number;
}

export interface DoseBandMonths {
  minAgeMonths: number;
  maxAgeMonths: number;
  doseMg: number;
}

export type DoseRule =
  | { type: 'MG_PER_KG'; doseMgPerKg: number }
  | { type: 'WEIGHT_BAND'; bands: DoseBandKg[] }
  | { type: 'AGE_BAND'; bands: DoseBandMonths[] }
  | { type: 'FIXED'; doseMg: number }
  | { type: 'PRESCRIBED_ONLY' };

export interface ContraindicationRule {
  code: string;
  label: string;
  severity: 'BLOCK' | 'WARN';
}

export type CumulativeWindow = 'ROLLING_24H' | 'CALENDAR_DAY';

export interface MedicationProduct {
  id: string;
  medicationId: CanonicalIngredient;
  brandName?: string;
  registrationNumber?: string; // e.g. NPRA/KKM MAL number from the product label
  activeIngredient: CanonicalIngredient;
  formulation: Formulation;
  concentrationMg: number;
  concentrationVolumeMl: number;
  measurementIncrementMl: number;
  archived: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ConfigStatus = 'DRAFT' | 'VERIFIED' | 'ACTIVE' | 'RETIRED';
export type VerificationMethod = 'LEAFLET_ATTESTATION' | 'PROFESSIONAL_REVIEW';

export interface ClinicalMedicationConfig {
  id: string;
  version: string;
  medicationId: CanonicalIngredient;
  productId: string;
  productName: string;
  activeIngredient: CanonicalIngredient;
  formulation: Formulation;
  concentrationMg: number;
  concentrationVolumeMl: number;
  measurementIncrementMl: number;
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
  verifiedBy?: string;
  verifiedAt?: string;
  verificationMethod?: VerificationMethod;
  status: ConfigStatus;
  supersedesId?: string;
  supersededById?: string;
  createdAt: string;
  updatedAt: string;
}

export type MedicationRecordStatus =
  | 'CALCULATED'
  | 'ADMINISTERED'
  | 'NOT_ADMINISTERED'
  | 'CANCELLED';

export interface MedicationRecord {
  id: string;
  childId: string;
  medicationId: CanonicalIngredient;
  productId?: string;
  productName: string;
  activeIngredient: CanonicalIngredient;
  concentrationMg: number;
  concentrationVolumeMl: number;
  weightKg?: number;
  weightMeasuredAt?: string;
  ageMonths: number;
  calculatedDoseMg?: number;
  calculatedDoseMgUnrounded?: number;
  calculatedVolumeMl?: number;
  calculatedVolumeMlUnrounded?: number;
  administeredDoseMg?: number;
  administeredVolumeMl?: number;
  status: MedicationRecordStatus;
  calculatedAt: string;
  administeredAt?: string;
  administeredRecordedAt?: string;
  clinicalConfigId?: string;
  clinicalConfigVersion?: string;
  doseRuleSnapshot?: string;
  episodeId?: string;
  correctedFromId?: string;
  supersededById?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface IllnessEpisode {
  id: string;
  childId: string;
  startDate: string;
  endDate?: string;
  symptoms?: string[];
  notes?: string;
  createdAt: string;
}

export type AuditAction =
  | 'CREATE'
  | 'UPDATE'
  | 'ARCHIVE'
  | 'RESTORE'
  | 'DELETE'
  | 'VERIFY'
  | 'ACTIVATE'
  | 'RETIRE';

export interface AuditEvent {
  id: string;
  entityType: string;
  entityId: string;
  action: AuditAction;
  previousValue?: unknown;
  newValue?: unknown;
  timestamp: string;
}

export const APP_NAME = 'ChildCare Growth & Medication Tracker';
export const APP_VERSION = '2.0.0';
export const DB_SCHEMA_VERSION = 1;

export interface BackupData {
  children: Child[];
  growthRecords: GrowthRecord[];
  medicationProducts: MedicationProduct[];
  clinicalConfigs: ClinicalMedicationConfig[];
  medicationRecords: MedicationRecord[];
  illnessEpisodes: IllnessEpisode[];
  auditEvents: AuditEvent[];
}

export interface BackupEnvelope {
  appName: string;
  appVersion: string;
  schemaVersion: number;
  exportedAt: string;
  checksum: string;
  data: BackupData;
}
