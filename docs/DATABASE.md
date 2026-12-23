# Database

The application uses IndexedDB through Dexie.js (`src/database/db.ts`). Database schema version is
`1` (`DB_SCHEMA_VERSION` in `src/types/domain.ts`).

## Tables and indexes

| Table | Primary key | Indexes | Notes |
|---|---|---|---|
| `children` | `id` | `name`, `archived`, `createdAt` | Profile, allergies/conditions arrays, archive flag |
| `growthRecords` | `id` | `childId`, `measuredAt` | Immutable historical measurements; corrections create audit events |
| `medicationProducts` | `id` | `medicationId`, `activeIngredient`, `archived` | Single source of concentration, formulation and measurement increment |
| `clinicalConfigs` | `id` | `medicationId`, `productId`, `status`, `version`, `createdAt` | Versioned rules with product snapshot and verification metadata |
| `medicationRecords` | `id` | `childId`, `medicationId`, `activeIngredient`, `status`, `calculatedAt`, `administeredAt`, `episodeId`, `clinicalConfigId` | Calculation/administration snapshots |
| `illnessEpisodes` | `id` | `childId`, `startDate` | Optional grouping for medication records |
| `auditEvents` | `id` | `entityType`, `entityId`, `timestamp` | CREATE/UPDATE/ARCHIVE/RESTORE/DELETE/VERIFY/ACTIVATE/RETIRE |

## Migrations

`ChildCareDatabase` defines `version(1).stores(...)`. Future schema changes must add
`this.version(2).stores(...).upgrade(...)`; version 1 must not be edited. Failed migrations surface
as friendly errors through `getErrorMessage`.

## Repository conventions

- All mutations that span multiple tables run inside a Dexie `rw` transaction.
- Foreign-key style relationships are validated in repositories/services: growth, episodes and
  medication records require an existing child; configurations require an existing product.
- Audit events are written in the same transaction as the mutation. Audit payloads contain only the
  fields needed to explain the change (no full duplicates of sensitive notes).
- Historical integrity: updates never overwrite dose/concentration/timestamp snapshots in place.

## Important operations

- **Child delete** (`deleteChild`): one transaction deletes the child, growth records, medication
  records, episodes and all audit events whose `entityId` belongs to the child or those records.
- **Clinical configuration lifecycle** (`clinicalConfig.repo.ts`):
  - `createDraftConfig(productId, input)` snapshots product values and computes the next semver
    minor version (`1.0.0`, `1.1.0`, …). DRAFT saving does not enforce the cetirizine guard so the
    draft can be prepared; verification does.
  - `verifyConfig` requires `VERIFIED` transition from `DRAFT` and complete verification metadata.
  - `activateConfig` requires `VERIFIED`, runs full activation validation (daily limit, single-dose
    cap for MG_PER_KG, interval or administration limit, guard rules), retires any existing ACTIVE
    config for the same product in the same transaction, and writes audit events.
  - `updateDraftConfig` only accepts DRAFT; an ACTIVE/VERIFIED configuration is immutable.
  - `deleteDraftConfig` only deletes DRAFT and refuses if any medication record references it.
  - `duplicateConfig` copies a configuration into a new DRAFT version with fresh verification
    fields.
- **Medication administration** (`medication.service.ts`): `CALCULATED` → `ADMINISTERED` requires
  explicit confirmation, rejects future `administeredAt`, and requires acknowledgement plus notes
  when the administered dose/volume differs from the calculation. Corrections create a new linked
  record and set `supersededById` on the original.

## Backup envelope

```ts
interface BackupEnvelope {
  appName: string;
  appVersion: string;
  schemaVersion: number;
  exportedAt: string;
  checksum: string; // SHA-256 hex of JSON.stringify(data)
  data: {
    children: Child[];
    growthRecords: GrowthRecord[];
    medicationProducts: MedicationProduct[];
    clinicalConfigs: ClinicalMedicationConfig[];
    medicationRecords: MedicationRecord[];
    illnessEpisodes: IllnessEpisode[];
    auditEvents: AuditEvent[];
  };
}
```

Validation order in `parseBackupText`:

1. Size limit (20 MB) and non-empty text.
2. JSON parsing.
3. Envelope object and schema version check (must equal `DB_SCHEMA_VERSION`).
4. Checksum recomputation and comparison.
5. Full Zod validation of every entity and enum.
6. Duplicate-ID detection per table.
7. Relationship validation: child references, product references for configurations, episode and
   child references; warnings for missing product/config/episode references on historical records
   (snapshots are still preserved).

Restore is **full replace only** in v1.0 and runs in one transaction after a summary preview and
explicit confirmation. Merge restore is out of scope (see DECISIONS.md).

## Backup contents and private data

Backups contain personal child data (including optional notes, allergies and medical conditions).
They are unencrypted JSON in v1.0; store them securely. The UI warns about this.
