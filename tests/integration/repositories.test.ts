import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/database/db';
import {
  archiveChild,
  createChild,
  deleteChild,
  getChild,
  listChildren,
  restoreChild,
  updateChild,
} from '@/database/repositories/children.repo';
import {
  activateConfig,
  createDraftConfig,
  deleteDraftConfig,
  duplicateConfig,
  getActiveConfigForProduct,
  getClinicalConfig,
  getConfigsByProduct,
  listClinicalConfigs,
  retireConfig,
  revertToDraft,
  updateDraftConfig,
  verifyConfig,
} from '@/database/repositories/clinicalConfig.repo';
import { createEpisode, deleteEpisode, listEpisodes } from '@/database/repositories/episodes.repo';
import {
  createGrowth,
  getLatestGrowth,
  listGrowthByChild,
  updateGrowth,
} from '@/database/repositories/growth.repo';
import {
  archiveProduct,
  createProduct,
  listProducts,
  updateProduct,
} from '@/database/repositories/products.repo';
import { listAuditEvents } from '@/database/repositories/audit.repo';
import { listMedicationRecords } from '@/database/repositories/medication.repo';
import { clearAllData } from '@/services/backup.service';
import { formatLocalDate } from '@/utils/date';
import { makeDraftInput, makeRecord, makeActiveConfig } from '../fixtures/clinicalFixtures';

const VERIFICATION = {
  verifiedBy: 'Synthetic Tester',
  verifiedAt: '2026-01-01',
  verificationMethod: 'LEAFLET_ATTESTATION' as const,
  clinicalReference: 'SYNTHETIC_TEST_ONLY reference',
  referenceVersion: 'test-1',
};

function pastDate(daysAgo = 1): string {
  const date = new Date();
  date.setDate(date.getDate() - daysAgo);
  return formatLocalDate(date);
}

beforeEach(async () => {
  await clearAllData();
});

describe('children repository', () => {
  it('creates, updates, archives and restores a child with audit events', async () => {
    const child = await createChild({
      name: '  Aisyah  ',
      dateOfBirth: '2024-01-15',
      gender: 'FEMALE',
      allergies: ['peanuts', ' '],
    });
    expect(child.name).toBe('Aisyah');
    expect(child.allergies).toEqual(['peanuts']);
    expect(await listChildren()).toHaveLength(1);

    const updated = await updateChild(child.id, { name: 'Aisyah updated' });
    expect(updated.name).toBe('Aisyah updated');

    const archived = await archiveChild(child.id);
    expect(archived.archived).toBe(true);
    expect(await listChildren()).toHaveLength(0);
    expect(await listChildren(true)).toHaveLength(1);

    const restored = await restoreChild(child.id);
    expect(restored.archived).toBe(false);

    const audits = await listAuditEvents({ entityId: child.id });
    expect(audits.map((event) => event.action).sort()).toEqual(
      ['ARCHIVE', 'CREATE', 'RESTORE', 'UPDATE'].sort(),
    );
  });

  it('stores, updates and removes a child profile photo and rejects invalid data', async () => {
    const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==';
    const child = await createChild({
      name: 'Photo Child',
      dateOfBirth: '2024-01-15',
      photoDataUrl: photo,
    });
    expect((await getChild(child.id)).photoDataUrl).toBe(photo);

    const replacement = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    const updated = await updateChild(child.id, { photoDataUrl: replacement });
    expect(updated.photoDataUrl).toBe(replacement);

    const removed = await updateChild(child.id, { photoDataUrl: null });
    expect(removed.photoDataUrl).toBeUndefined();

    await expect(
      createChild({
        name: 'Bad Photo',
        dateOfBirth: '2024-01-15',
        photoDataUrl: 'https://example.com/photo.jpg',
      }),
    ).rejects.toThrow();
  });

  it('rejects invalid child input', async () => {
    await expect(createChild({ name: '   ', dateOfBirth: '2024-01-15' })).rejects.toThrow();
    await expect(createChild({ name: 'Test', dateOfBirth: '2999-01-01' })).rejects.toThrow();
    await expect(createChild({ name: 'Test', dateOfBirth: '2024-02-31' })).rejects.toThrow();
  });

  it('deletes child and all associated records and audit events in one transaction', async () => {
    const child = await createChild({ name: 'To delete', dateOfBirth: '2024-01-15' });
    const other = await createChild({ name: 'Keep me', dateOfBirth: '2023-05-05' });
    const growth = await createGrowth({
      childId: child.id,
      measuredAt: pastDate(),
      weightKg: 12,
      heightCm: 85,
      measurementType: 'STANDING_HEIGHT',
    });
    const episode = await createEpisode({ childId: child.id, startDate: pastDate() });
    await db.medicationRecords.add(
      makeRecord({
        id: 'med_child_delete',
        childId: child.id,
        episodeId: episode.id,
      }),
    );
    await createGrowth({
      childId: other.id,
      measuredAt: pastDate(),
      weightKg: 15,
      measurementType: 'STANDING_HEIGHT',
    });

    await deleteChild(child.id);

    expect(await db.children.get(child.id)).toBeUndefined();
    expect(await db.growthRecords.where('childId').equals(child.id).count()).toBe(0);
    expect(await db.medicationRecords.where('childId').equals(child.id).count()).toBe(0);
    expect(await db.illnessEpisodes.where('childId').equals(child.id).count()).toBe(0);

    const remainingAudits = await db.auditEvents.toArray();
    expect(remainingAudits.some((event) => event.entityId === child.id)).toBe(false);
    expect(remainingAudits.some((event) => event.entityId === growth.id)).toBe(false);
    expect(remainingAudits.some((event) => event.entityId === episode.id)).toBe(false);
    expect(remainingAudits.some((event) => event.entityId === 'med_child_delete')).toBe(false);

    expect(await listChildren()).toHaveLength(1);
    expect((await listChildren())[0].id).toBe(other.id);
  });
});

describe('growth repository', () => {
  it('creates growth records, returns the latest measurement and records corrections in audit', async () => {
    const child = await createChild({ name: 'Growth child', dateOfBirth: '2024-01-15' });
    const older = await createGrowth({
      childId: child.id,
      measuredAt: pastDate(10),
      weightKg: 12.5,
      heightCm: 84,
      measurementType: 'RECUMBENT_LENGTH',
    });
    const latest = await createGrowth({
      childId: child.id,
      measuredAt: pastDate(1),
      weightKg: 13.1,
      heightCm: 86.5,
      measurementType: 'STANDING_HEIGHT',
    });
    expect(older.id).not.toBe(latest.id);
    expect((await getLatestGrowth(child.id))?.id).toBe(latest.id);
    expect(await listGrowthByChild(child.id)).toHaveLength(2);

    const corrected = await updateGrowth(latest.id, { weightKg: 13.2, notes: 'Scale re-read' });
    expect(corrected.weightKg).toBe(13.2);
    const audits = await listAuditEvents({ entityId: latest.id });
    expect(audits.some((event) => event.action === 'UPDATE')).toBe(true);
  });

  it('rejects future dates and invalid measurements', async () => {
    const child = await createChild({ name: 'Growth child', dateOfBirth: '2024-01-15' });
    await expect(
      createGrowth({
        childId: child.id,
        measuredAt: '2999-01-01',
        weightKg: 12,
        measurementType: 'STANDING_HEIGHT',
      }),
    ).rejects.toThrow();
    await expect(
      createGrowth({
        childId: child.id,
        measuredAt: pastDate(),
        weightKg: 0,
        measurementType: 'STANDING_HEIGHT',
      }),
    ).rejects.toThrow();
    await expect(
      createGrowth({
        childId: child.id,
        measuredAt: pastDate(),
        weightKg: 12,
        heightCm: -1,
        measurementType: 'STANDING_HEIGHT',
      }),
    ).rejects.toThrow();
    await expect(
      createGrowth({
        childId: 'missing_child',
        measuredAt: pastDate(),
        weightKg: 12,
        measurementType: 'STANDING_HEIGHT',
      }),
    ).rejects.toThrow();
  });
});

describe('medication products repository', () => {
  it('creates, validates, edits and archives products', async () => {
    const product = await createProduct({
      medicationId: 'IBUPROFEN',
      brandName: 'Test brand',
      formulation: 'ORAL_SUSPENSION',
      concentrationMg: 100,
      concentrationVolumeMl: 5,
      measurementIncrementMl: 0.25,
    });
    expect(product.activeIngredient).toBe('IBUPROFEN');
    expect(product.archived).toBe(false);

    const updated = await updateProduct(product.id, { concentrationMg: 100.0, brandName: 'Renamed' });
    expect(updated.brandName).toBe('Renamed');

    const archived = await archiveProduct(product.id);
    expect(archived.archived).toBe(true);
    expect(await listProducts(false)).toHaveLength(0);
    expect(await listProducts(true)).toHaveLength(1);

    await expect(
      createProduct({
        medicationId: 'PARACETAMOL',
        formulation: 'ORAL_SUSPENSION',
        concentrationMg: 0,
        concentrationVolumeMl: 5,
        measurementIncrementMl: 0.25,
      }),
    ).rejects.toThrow();
  });
});

describe('clinical configuration workflow', () => {
  async function product() {
    return createProduct({
      medicationId: 'PARACETAMOL',
      brandName: 'Synthetic product',
      formulation: 'ORAL_SUSPENSION',
      concentrationMg: 120,
      concentrationVolumeMl: 5,
      measurementIncrementMl: 0.25,
    });
  }

  it('enforces DRAFT → VERIFIED → ACTIVE → RETIRED and snapshots the product', async () => {
    const medProduct = await product();
    const draft = await createDraftConfig(medProduct.id, makeDraftInput());
    expect(draft.status).toBe('DRAFT');
    expect(draft.version).toBe('1.0.0');
    expect(draft.concentrationMg).toBe(120);
    expect(draft.measurementIncrementMl).toBeCloseTo(0.25);

    // Cannot activate before verification.
    await expect(activateConfig(draft.id)).rejects.toThrow(/VERIFIED/i);
    // Verification requires metadata.
    await expect(
      verifyConfig(draft.id, { ...VERIFICATION, verifiedBy: '' }),
    ).rejects.toThrow();
    // Draft can be edited.
    const edited = await updateDraftConfig(draft.id, { maximumDailyDoseMg: 1500 });
    expect(edited.maximumDailyDoseMg).toBe(1500);

    const verified = await verifyConfig(draft.id, VERIFICATION);
    expect(verified.status).toBe('VERIFIED');
    await expect(
      updateDraftConfig(draft.id, { maximumDailyDoseMg: 1000 }),
    ).rejects.toThrow(/DRAFT/i);

    // VERIFIED can return to draft, then be re-verified.
    const backToDraft = await revertToDraft(draft.id);
    expect(backToDraft.status).toBe('DRAFT');
    await verifyConfig(draft.id, VERIFICATION);

    const active = await activateConfig(draft.id);
    expect(active.status).toBe('ACTIVE');
    expect((await getActiveConfigForProduct(medProduct.id))?.id).toBe(draft.id);

    // Editing the product must not change the ACTIVE snapshot.
    await updateProduct(medProduct.id, {
      concentrationMg: 250,
      concentrationVolumeMl: 5,
    });
    const unchanged = await getClinicalConfig(draft.id);
    expect(unchanged.concentrationMg).toBe(120);
    expect(unchanged.status).toBe('ACTIVE');

    // A new version requires duplication, verification and activation.
    const newDraft = await duplicateConfig(draft.id);
    expect(newDraft.status).toBe('DRAFT');
    expect(newDraft.version).toBe('1.1.0');
    expect(newDraft.concentrationMg).toBe(120);
    await verifyConfig(newDraft.id, VERIFICATION);
    const newActive = await activateConfig(newDraft.id);
    expect(newActive.status).toBe('ACTIVE');
    expect(newActive.supersedesId).toBe(draft.id);

    const old = await getClinicalConfig(draft.id);
    expect(old.status).toBe('RETIRED');
    expect(old.supersededById).toBe(newDraft.id);

    const all = await getConfigsByProduct(medProduct.id);
    expect(all.filter((config) => config.status === 'ACTIVE')).toHaveLength(1);

    const auditActions = (await listAuditEvents({ entityId: newDraft.id })).map(
      (event) => event.action,
    );
    expect(auditActions).toContain('VERIFY');
    expect(auditActions).toContain('ACTIVATE');
    expect(
      (await listAuditEvents({ entityId: draft.id })).some((event) => event.action === 'RETIRE'),
    ).toBe(true);

    const retired = await retireConfig(newDraft.id);
    expect(retired.status).toBe('RETIRED');
    await expect(retireConfig(newDraft.id)).rejects.toThrow();
  });

  it('only allows DRAFT deletion and protects configurations referenced by records', async () => {
    const medProduct = await product();
    const draft = await createDraftConfig(medProduct.id, makeDraftInput());

    await db.medicationRecords.add(
      makeRecord({
        id: 'referencing-record',
        clinicalConfigId: draft.id,
      }),
    );
    await expect(deleteDraftConfig(draft.id)).rejects.toThrow(/referenced/i);

    await db.medicationRecords.clear();
    await deleteDraftConfig(draft.id);
    expect(await listClinicalConfigs()).toHaveLength(0);

    const second = await createDraftConfig(medProduct.id, makeDraftInput());
    await verifyConfig(second.id, VERIFICATION);
    await activateConfig(second.id);
    await expect(deleteDraftConfig(second.id)).rejects.toThrow(/DRAFT/i);
  });

  it('rejects invalid draft input and invalid verification metadata', async () => {
    const medProduct = await product();
    await expect(
      createDraftConfig(
        medProduct.id,
        makeDraftInput({
          doseRule: {
            type: 'WEIGHT_BAND',
            bands: [
              { minWeightKg: 10, maxWeightKg: 16, doseMg: 100 },
              { minWeightKg: 15, maxWeightKg: 20, doseMg: 150 },
            ],
          },
        }),
      ),
    ).rejects.toThrow(/overlap/i);

    const draft = await createDraftConfig(medProduct.id, makeDraftInput());
    await expect(
      verifyConfig(draft.id, { ...VERIFICATION, verificationMethod: undefined as never }),
    ).rejects.toThrow();
    await expect(
      verifyConfig(draft.id, { ...VERIFICATION, clinicalReference: '' }),
    ).rejects.toThrow();
  });

  it('enforces the cetirizine weight-based guard through verification', async () => {
    const cetProduct = await createProduct({
      medicationId: 'CETIRIZINE',
      brandName: 'Synthetic cetirizine',
      formulation: 'ORAL_SOLUTION',
      concentrationMg: 5,
      concentrationVolumeMl: 5,
      measurementIncrementMl: 0.5,
    });
    const draft = await createDraftConfig(
      cetProduct.id,
      makeDraftInput({
        doseRule: { type: 'MG_PER_KG', doseMgPerKg: 0.25 },
        allowWeightBasedDosing: false,
        maximumDailyDoseMg: 10,
        minimumIntervalHours: 12,
        maximumAdministrationsPerDay: 1,
        maximumSingleDoseMg: undefined,
        maximumSingleDoseMgPerKg: undefined,
      }),
    );
    await updateDraftConfig(draft.id, { maximumSingleDoseMg: 10 });
    await expect(verifyConfig(draft.id, VERIFICATION)).rejects.toThrow(/Cetirizine/i);

    await updateDraftConfig(draft.id, { allowWeightBasedDosing: true });
    await expect(
      verifyConfig(draft.id, { ...VERIFICATION, verificationMethod: 'LEAFLET_ATTESTATION' }),
    ).rejects.toThrow(/PROFESSIONAL_REVIEW/);

    const verified = await verifyConfig(draft.id, {
      ...VERIFICATION,
      verificationMethod: 'PROFESSIONAL_REVIEW',
    });
    expect(verified.status).toBe('VERIFIED');
    const active = await activateConfig(draft.id);
    expect(active.status).toBe('ACTIVE');
  });
});

describe('illness episodes repository', () => {
  it('creates episodes and unlinks medication records when deleted', async () => {
    const child = await createChild({ name: 'Episode child', dateOfBirth: '2024-01-15' });
    const episode = await createEpisode({
      childId: child.id,
      startDate: pastDate(2),
      symptoms: ['fever', ' '],
      notes: 'Synthetic note',
    });
    expect(episode.symptoms).toEqual(['fever']);
    await db.medicationRecords.add(
      makeRecord({ id: 'episode-record', childId: child.id, episodeId: episode.id }),
    );
    expect(await listEpisodes(child.id)).toHaveLength(1);

    await deleteEpisode(episode.id);
    expect(await listEpisodes(child.id)).toHaveLength(0);
    const record = await db.medicationRecords.get('episode-record');
    expect(record?.episodeId).toBeUndefined();
  });

  it('validates episode dates', async () => {
    const child = await createChild({ name: 'Episode child', dateOfBirth: '2024-01-15' });
    await expect(
      createEpisode({ childId: child.id, startDate: '2999-01-01' }),
    ).rejects.toThrow();
    await expect(
      createEpisode({
        childId: child.id,
        startDate: pastDate(1),
        endDate: pastDate(3),
      }),
    ).rejects.toThrow();
  });
});


describe('medication history queries', () => {
  it('filters by child, medication, status and date range and sorts newest first', async () => {
    await db.medicationRecords.bulkAdd([
      makeRecord({
        id: 'r1',
        childId: 'c1',
        medicationId: 'PARACETAMOL',
        activeIngredient: 'PARACETAMOL',
        status: 'ADMINISTERED',
        calculatedAt: '2026-03-10T10:00:00.000Z',
        administeredAt: '2026-03-10T10:05:00.000Z',
      }),
      makeRecord({
        id: 'r2',
        childId: 'c2',
        medicationId: 'IBUPROFEN',
        activeIngredient: 'IBUPROFEN',
        status: 'CALCULATED',
        calculatedAt: '2026-03-11T10:00:00.000Z',
        administeredAt: undefined,
        administeredDoseMg: undefined,
        administeredVolumeMl: undefined,
      }),
      makeRecord({
        id: 'r3',
        childId: 'c1',
        medicationId: 'IBUPROFEN',
        activeIngredient: 'IBUPROFEN',
        status: 'CANCELLED',
        calculatedAt: '2026-04-01T10:00:00.000Z',
        administeredAt: undefined,
        administeredDoseMg: undefined,
        administeredVolumeMl: undefined,
      }),
    ]);

    expect((await listMedicationRecords({ childId: 'c1' })).map((r) => r.id)).toEqual([
      'r3',
      'r1',
    ]);
    expect(
      await listMedicationRecords({ childId: 'c1', medicationId: 'IBUPROFEN' }),
    ).toHaveLength(1);
    expect(await listMedicationRecords({ status: 'ADMINISTERED' })).toHaveLength(1);
    expect(
      await listMedicationRecords({ fromDate: '2026-03-01', toDate: '2026-03-31' }),
    ).toHaveLength(2);
    expect((await listMedicationRecords({})).map((r) => r.id)).toEqual(['r3', 'r2', 'r1']);
  });
});

describe('child update does not mutate unrelated entities', () => {
  it('keeps medication record snapshots intact when the child profile changes', async () => {
    const child = await createChild({ name: 'Original name', dateOfBirth: '2024-01-15' });
    await db.medicationRecords.add(
      makeRecord({
        childId: child.id,
        productName: 'Synth product',
        weightKg: 14,
      }),
    );
    await updateChild(child.id, { name: 'New name' });
    const record = await db.medicationRecords.get('med_test_1');
    expect(record?.productName).toBe('Synth product');
    expect(record?.weightKg).toBe(14);
    expect((await getChild(child.id)).name).toBe('New name');
    // The synthetic config fixture is never written to the database by the app.
    expect(await db.clinicalConfigs.count()).toBe(0);
    expect(makeActiveConfig().status).toBe('ACTIVE');
  });
});
