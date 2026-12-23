import Dexie, { type Table } from 'dexie';
import type {
  AuditEvent,
  Child,
  ClinicalMedicationConfig,
  GrowthRecord,
  IllnessEpisode,
  MedicationProduct,
  MedicationRecord,
} from '@/types/domain';

export class ChildCareDatabase extends Dexie {
  children!: Table<Child, string>;
  growthRecords!: Table<GrowthRecord, string>;
  medicationProducts!: Table<MedicationProduct, string>;
  clinicalConfigs!: Table<ClinicalMedicationConfig, string>;
  medicationRecords!: Table<MedicationRecord, string>;
  illnessEpisodes!: Table<IllnessEpisode, string>;
  auditEvents!: Table<AuditEvent, string>;

  constructor(name = 'childcare-tracker') {
    super(name);
    // Version 1 is the initial schema. Future schema changes must add
    // this.version(2).stores(...).upgrade(...) rather than editing version 1.
    this.version(1).stores({
      children: 'id, name, archived, createdAt',
      growthRecords: 'id, childId, measuredAt',
      medicationProducts: 'id, medicationId, activeIngredient, archived',
      clinicalConfigs: 'id, medicationId, productId, status, version, createdAt',
      medicationRecords:
        'id, childId, medicationId, activeIngredient, status, calculatedAt, administeredAt, episodeId, clinicalConfigId',
      illnessEpisodes: 'id, childId, startDate',
      auditEvents: 'id, entityType, entityId, timestamp',
    });
  }
}

export const db = new ChildCareDatabase();
