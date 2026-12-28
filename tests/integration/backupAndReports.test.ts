import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/database/db';
import { createChild, updateChild } from '@/database/repositories/children.repo';
import {
  activateConfig,
  createDraftConfig,
  verifyConfig,
} from '@/database/repositories/clinicalConfig.repo';
import { createEpisode } from '@/database/repositories/episodes.repo';
import { createGrowth } from '@/database/repositories/growth.repo';
import { createProduct } from '@/database/repositories/products.repo';
import {
  buildBackup,
  clearAllData,
  parseBackupText,
  restoreFromEnvelope,
  sha256Hex,
} from '@/services/backup.service';
import { buildReportPdf } from '@/services/report.service';
import { formatLocalDate } from '@/utils/date';
import { makeDraftInput, makeRecord } from '../fixtures/clinicalFixtures';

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

async function seedData() {
  const child = await createChild({ name: 'Backup Child', dateOfBirth: '2024-01-15' });
  await createGrowth({
    childId: child.id,
    measuredAt: pastDate(3),
    weightKg: 13,
    heightCm: 92,
    measurementType: 'STANDING_HEIGHT',
  });
  const product = await createProduct({
    medicationId: 'PARACETAMOL',
    brandName: 'Synthetic Product',
    formulation: 'ORAL_SUSPENSION',
    concentrationMg: 120,
    concentrationVolumeMl: 5,
    measurementIncrementMl: 0.25,
  });
  const draft = await createDraftConfig(product.id, makeDraftInput());
  await verifyConfig(draft.id, VERIFICATION);
  const config = await activateConfig(draft.id);
  const episode = await createEpisode({ childId: child.id, startDate: pastDate(2) });
  await db.medicationRecords.add(
    makeRecord({
      childId: child.id,
      id: 'backup-record',
      productId: product.id,
      episodeId: episode.id,
      clinicalConfigId: config.id,
      calculatedAt: new Date().toISOString(),
      administeredAt: new Date().toISOString(),
    }),
  );
  return { child, product, config, episode };
}

describe('JSON backup and restore', () => {
  it('exports a checksummed envelope and restores it in a full replace', async () => {
    const { child } = await seedData();
    const photo = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2w==';
    await updateChild(child.id, { photoDataUrl: photo });
    const envelope = await buildBackup();
    expect(envelope.data.children[0]?.photoDataUrl).toBe(photo);
    expect(envelope.schemaVersion).toBe(1);
    expect(envelope.appName).toContain('ChildCare');
    expect(envelope.checksum).toMatch(/^[a-f0-9]{64}$/);
    expect(envelope.data.children).toHaveLength(1);
    expect(envelope.data.growthRecords).toHaveLength(1);
    expect(envelope.data.medicationProducts).toHaveLength(1);
    expect(envelope.data.clinicalConfigs).toHaveLength(1);
    expect(envelope.data.medicationRecords).toHaveLength(1);
    expect(envelope.data.illnessEpisodes).toHaveLength(1);
    expect(envelope.data.auditEvents.length).toBeGreaterThan(0);

    const preview = await parseBackupText(JSON.stringify(envelope));
    expect(preview.summary).toMatchObject({
      children: 1,
      growthRecords: 1,
      medicationProducts: 1,
      clinicalConfigs: 1,
      medicationRecords: 1,
      illnessEpisodes: 1,
    });
    expect(preview.warnings).toEqual([]);

    await clearAllData();
    expect(await db.children.count()).toBe(0);

    await restoreFromEnvelope(preview.envelope);
    expect(await db.children.count()).toBe(1);
    expect((await db.children.get(child.id))?.photoDataUrl).toBe(photo);
    expect(await db.growthRecords.count()).toBe(1);
    expect(await db.medicationProducts.count()).toBe(1);
    expect(await db.clinicalConfigs.count()).toBe(1);
    expect(await db.medicationRecords.count()).toBe(1);
    expect(await db.illnessEpisodes.count()).toBe(1);
    expect((await db.medicationRecords.get('backup-record'))?.productName).toContain(
      'SYNTHETIC_TEST_ONLY',
    );
  });

  it('rejects tampered, malformed, unsupported and oversized backups without changing data', async () => {
    const { child } = await seedData();
    const envelope = await buildBackup();
    const originalText = JSON.stringify(envelope);

    const tampered = JSON.parse(originalText) as typeof envelope;
    tampered.data.children[0].name = 'Tampered name';
    await expect(parseBackupText(JSON.stringify(tampered))).rejects.toThrow(/integrity/i);

    await expect(parseBackupText('{not valid json')).rejects.toThrow(/valid JSON/i);
    await expect(parseBackupText('')).rejects.toThrow(/empty/i);
    await expect(parseBackupText('[]')).rejects.toThrow(/expected format/i);

    const unsupported = { ...envelope, schemaVersion: 99 };
    await expect(parseBackupText(JSON.stringify(unsupported))).rejects.toThrow(/Unsupported/i);

    const missingData = { ...envelope, data: undefined };
    await expect(parseBackupText(JSON.stringify(missingData))).rejects.toThrow(/missing/i);

    const huge = 'x'.repeat(21 * 1024 * 1024);
    await expect(parseBackupText(huge)).rejects.toThrow(/20 MB/i);

    // No data was changed by failed restores.
    expect((await db.children.get(child.id))?.name).toBe('Backup Child');
  });

  it('rejects duplicate IDs and broken relationships when the checksum is valid', async () => {
    await seedData();
    const base = await buildBackup();

    const duplicateData = structuredClone(base.data);
    duplicateData.children.push({ ...duplicateData.children[0] });
    const duplicateEnvelope = {
      ...base,
      checksum: await sha256Hex(JSON.stringify(duplicateData)),
      data: duplicateData,
    };
    await expect(parseBackupText(JSON.stringify(duplicateEnvelope))).rejects.toThrow(/duplicate/i);

    const brokenData = structuredClone(base.data);
    brokenData.growthRecords[0].childId = 'missing-child';
    const brokenEnvelope = {
      ...base,
      checksum: await sha256Hex(JSON.stringify(brokenData)),
      data: brokenData,
    };
    await expect(parseBackupText(JSON.stringify(brokenEnvelope))).rejects.toThrow(/invalid/i);

    const missingProductData = structuredClone(base.data);
    missingProductData.clinicalConfigs[0].productId = 'missing-product';
    const missingProductEnvelope = {
      ...base,
      checksum: await sha256Hex(JSON.stringify(missingProductData)),
      data: missingProductData,
    };
    await expect(parseBackupText(JSON.stringify(missingProductEnvelope))).rejects.toThrow(
      /invalid/i,
    );
  });
});

describe('PDF report generation', () => {
  it('builds valid PDF documents for profile, growth and medication reports', async () => {
    const { child } = await seedData();
    const growthRecords = await db.growthRecords.toArray();
    const medicationRecords = await db.medicationRecords.toArray();

    for (const type of ['profile', 'growth', 'medication'] as const) {
      const { doc, filename } = buildReportPdf({
        type,
        child,
        growthRecords,
        medicationRecords,
        generatedAt: new Date(2026, 2, 10),
      });
      expect(filename).toMatch(
        new RegExp(`^childcare-${type}-backup-child-2026-03-10\\.pdf$`),
      );
      expect(doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
      const pdfText = doc.output('datauristring');
      expect(pdfText.startsWith('data:application/pdf')).toBe(true);
    }
  });

  it('supports date-filtered reports and empty record sets', async () => {
    const { child } = await seedData();
    const growthRecords = await db.growthRecords.toArray();
    const medicationRecords = await db.medicationRecords.toArray();

    const filtered = buildReportPdf({
      type: 'growth',
      child,
      growthRecords,
      medicationRecords,
      fromDate: '2000-01-01',
      toDate: '2000-12-31',
    });
    expect(filtered.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);

    const empty = buildReportPdf({
      type: 'medication',
      child,
      growthRecords: [],
      medicationRecords: [],
    });
    expect(empty.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
  });
});
