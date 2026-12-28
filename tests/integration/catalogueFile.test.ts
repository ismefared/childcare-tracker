import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/database/db';
import { createChild } from '@/database/repositories/children.repo';
import {
  activateConfig,
  getActiveConfigForProduct,
  verifyConfig,
} from '@/database/repositories/clinicalConfig.repo';
import { createGrowth } from '@/database/repositories/growth.repo';
import { createProduct, listProducts } from '@/database/repositories/products.repo';
import { calculateMedication } from '@/services/medication.service';
import { formatLocalDate, todayLocalDate } from '@/utils/date';
import { clearAllData } from '@/services/backup.service';
import { validateConfigForActivation } from '@/engine/clinical-config/validation';
import {
  importCatalogue,
  parseCatalogueText,
} from '@/services/catalogue.service';
import {
  getBundledCataloguePreview,
  importBundledCatalogue,
  seedBundledCatalogueOnFirstRun,
} from '@/services/bundledCatalogue.service';

const cataloguePath = path.resolve(
  process.cwd(),
  'catalogues/ubat_kanak_kanak_malaysia.json',
);

beforeEach(async () => {
  await clearAllData();
});

describe('bundled Malaysian oral-liquid product catalogue', () => {
  it('parses and imports all 99 products with 99 curated DRAFT configurations only', async () => {
    const preview = parseCatalogueText(readFileSync(cataloguePath, 'utf8'));
    expect(preview.summary).toEqual({ products: 99, draftConfigs: 99 });

    const countByMed = (med: string) =>
      preview.catalogue.products.filter((item) => item.medicationId === med).length;
    expect(countByMed('PARACETAMOL')).toBe(69);
    expect(countByMed('IBUPROFEN')).toBe(14);
    expect(countByMed('CETIRIZINE')).toBe(16);

    for (const item of preview.catalogue.products) {
      expect(item.brandName?.trim()).toBeTruthy();
      expect(item.registrationNumber).toMatch(/^MAL\w+$/);
      expect(item.concentrationMg).toBeGreaterThan(0);
      expect(item.concentrationVolumeMl).toBeGreaterThan(0);
      expect(item.measurementIncrementMl).toBeGreaterThan(0);
    }

    const zyrtec = preview.catalogue.products.find(
      (item) => item.registrationNumber === 'MAL20000739ARZ',
    );
    expect(zyrtec).toMatchObject({
      medicationId: 'CETIRIZINE',
      brandName: 'ZYRTEC 1MG/ML ORAL SOLUTION',
      formulation: 'ORAL_SOLUTION',
      concentrationMg: 1,
      concentrationVolumeMl: 1,
    });

    const result = await importCatalogue(preview.catalogue);
    expect(result.productsCreated).toBe(99);
    expect(result.draftConfigsCreated).toBe(99);
    expect(result.draftConfigsSkipped).toBe(0);
    expect(result.errors).toEqual([]);
    expect(await listProducts(true)).toHaveLength(99);

    const products = await listProducts(true);
    const panadol = products.find((item) => item.registrationNumber === 'MAL20086020XZ');
    expect(panadol).toMatchObject({
      medicationId: 'PARACETAMOL',
      brandName: 'Panadol Children Suspension 250mg/5ml',
      formulation: 'ORAL_SUSPENSION',
      concentrationMg: 250,
      concentrationVolumeMl: 5,
    });

    const configs = await db.clinicalConfigs.toArray();
    expect(configs).toHaveLength(99);
    expect(new Set(configs.map((config) => config.productId)).size).toBe(99);
    expect(configs.every((config) => config.status === 'DRAFT')).toBe(true);
    expect(configs.every((config) => config.verifiedBy === undefined)).toBe(true);
    expect(configs.every((config) => config.cumulativeWindow === 'ROLLING_24H')).toBe(true);
    expect(configs.every((config) => config.clinicalReference.trim().length > 0)).toBe(true);
    expect(configs.every((config) => config.referenceVersion.trim().length > 0)).toBe(true);

    const ruleCounts: Record<string, number> = {};
    for (const config of configs) {
      ruleCounts[config.doseRule.type] = (ruleCounts[config.doseRule.type] ?? 0) + 1;
    }
    expect(ruleCounts).toEqual({
      MG_PER_KG: 69,
      AGE_BAND: 25,
      WEIGHT_BAND: 1,
      PRESCRIBED_ONLY: 2,
      FIXED: 2,
    });

    const panadolConfig = configs.find((config) => config.productId === panadol!.id)!;
    expect(panadolConfig.doseRule).toEqual({ type: 'MG_PER_KG', doseMgPerKg: 15 });
    expect(panadolConfig.minimumAgeMonths).toBe(3);
    expect(panadolConfig.maximumSingleDoseMgPerKg).toBe(15);
    expect(panadolConfig.maximumDailyDoseMgPerKg).toBe(60);
    expect(panadolConfig.minimumIntervalHours).toBe(4);
    expect(panadolConfig.maximumAdministrationsPerDay).toBe(4);

    // Every DRAFT is complete enough to pass activation validation once a human
    // supplies verification metadata; nothing is verified or active after import.
    for (const config of configs) {
      const asVerified = {
        ...config,
        status: 'VERIFIED' as const,
        verifiedBy: 'Synthetic Tester',
        verifiedAt: '2026-12-28',
        verificationMethod: 'LEAFLET_ATTESTATION' as const,
      };
      expect(validateConfigForActivation(asVerified), config.productName).toEqual([]);
    }
    await expect(getActiveConfigForProduct(panadol!.id)).resolves.toBeUndefined();
    expect(configs.filter((config) => config.status === 'ACTIVE')).toHaveLength(0);
  });


  it('calculates Panadol using the Omni method after human verification and activation', async () => {
    await importBundledCatalogue();
    const panadol = (await listProducts(true)).find(
      (item) => item.registrationNumber === 'MAL20086020XZ',
    )!;
    const draft = (await db.clinicalConfigs.toArray()).find(
      (config) => config.productId === panadol.id,
    )!;
    await verifyConfig(draft.id, {
      verifiedBy: 'Synthetic Tester',
      verifiedAt: '2026-12-24',
      verificationMethod: 'LEAFLET_ATTESTATION',
      clinicalReference: draft.clinicalReference,
      referenceVersion: draft.referenceVersion,
    });
    await activateConfig(draft.id);

    const child = await createChild({ name: 'Omni Child', dateOfBirth: '2022-01-15' });
    await createGrowth({
      childId: child.id,
      measuredAt: todayLocalDate(),
      weightKg: 20,
      heightCm: 105,
      measurementType: 'STANDING_HEIGHT',
    });
    const calculation = await calculateMedication({ childId: child.id, productId: panadol.id });
    expect(calculation.result.ok).toBe(true);
    if (!calculation.result.ok) return;
    // Omni method: 20 kg x 15 mg/kg = 300 mg; 250 mg/5 mL => 6 mL; daily max 1200 mg.
    expect(calculation.result.doseMg).toBe(300);
    expect(calculation.result.volumeMl).toBe(6);
    expect(calculation.result.maxSingleDoseMg).toBe(300);
    expect(calculation.result.dailyLimitMg).toBe(1200);

    // Reported case: 28.5 kg x 15 mg/kg = 427.5 mg; / 50 mg/mL = 8.55 mL exact.
    const heavierChild = await createChild({
      name: 'Omni Heavier Child',
      dateOfBirth: '2018-05-01',
    });
    await createGrowth({
      childId: heavierChild.id,
      measuredAt: todayLocalDate(),
      weightKg: 28.5,
      heightCm: 135,
      measurementType: 'STANDING_HEIGHT',
    });
    const heavier = await calculateMedication({
      childId: heavierChild.id,
      productId: panadol.id,
    });
    expect(heavier.result.ok).toBe(true);
    if (!heavier.result.ok) return;
    expect(heavier.result.doseMg).toBe(427.5);
    expect(heavier.result.volumeMl).toBe(8.55);
    expect(heavier.result.volumeMlUnrounded).toBe(8.55);
    expect(heavier.result.maxSingleDoseMg).toBe(427.5);
    expect(heavier.result.dailyLimitMg).toBe(1710);
  });


  it('activates and calculates representative age-band, weight-band and prescribed-only products', async () => {
    await importBundledCatalogue();
    const products = await listProducts(true);
    const configs = await db.clinicalConfigs.toArray();
    const productByMal = (mal: string) => products.find((item) => item.registrationNumber === mal)!;
    const configForMal = (mal: string) =>
      configs.find((config) => config.productId === productByMal(mal).id)!;
    async function activate(mal: string) {
      const draft = configForMal(mal);
      await verifyConfig(draft.id, {
        verifiedBy: 'Synthetic Tester',
        verifiedAt: todayLocalDate(),
        verificationMethod: 'LEAFLET_ATTESTATION',
        clinicalReference: draft.clinicalReference,
        referenceVersion: draft.referenceVersion,
      });
      await activateConfig(draft.id);
    }
    const yearsAgoDate = (years: number) => {
      const now = new Date();
      return formatLocalDate(new Date(now.getFullYear() - years, now.getMonth(), now.getDate()));
    };

    // Cetirizine age band: 4-year-old Zyrtec 1 mg/mL -> 2.5 mg / 2.5 mL.
    await activate('MAL20000739ARZ');
    const zyrtecChild = await createChild({ name: 'Zyrtec Child', dateOfBirth: yearsAgoDate(4) });
    const zyrtec = await calculateMedication({
      childId: zyrtecChild.id,
      productId: productByMal('MAL20000739ARZ').id,
    });
    expect(zyrtec.result.ok).toBe(true);
    if (zyrtec.result.ok) {
      expect(zyrtec.result.doseMg).toBe(2.5);
      expect(zyrtec.result.volumeMl).toBe(2.5);
    }

    // Ibuprofen weight band: 8-year-old 25 kg Nurofen 200 mg/5 mL -> 200 mg / 5 mL.
    await activate('MAL18121001AZ');
    const nurofenChild = await createChild({ name: 'Nurofen Child', dateOfBirth: yearsAgoDate(8) });
    await createGrowth({
      childId: nurofenChild.id,
      measuredAt: todayLocalDate(),
      weightKg: 25,
      heightCm: 125,
      measurementType: 'STANDING_HEIGHT',
    });
    const nurofen = await calculateMedication({
      childId: nurofenChild.id,
      productId: productByMal('MAL18121001AZ').id,
    });
    expect(nurofen.result.ok).toBe(true);
    if (nurofen.result.ok) {
      expect(nurofen.result.doseMg).toBe(200);
      expect(nurofen.result.volumeMl).toBe(5);
    }

    // PRESCRIBED_ONLY: activates after human verification but never calculates.
    await activate('MAL04125482AZ');
    const yspChild = await createChild({ name: 'YSP Child', dateOfBirth: yearsAgoDate(4) });
    const ysp = await calculateMedication({
      childId: yspChild.id,
      productId: productByMal('MAL04125482AZ').id,
    });
    expect(ysp.result.ok).toBe(false);
    if (!ysp.result.ok) expect(ysp.result.code).toBe('PRESCRIBED_ONLY');
  });

  it('imports the bundled catalogue directly and skips duplicates on repeat', async () => {
    const preview = getBundledCataloguePreview();
    expect(preview.summary).toEqual({ products: 99, draftConfigs: 99 });

    const first = await importBundledCatalogue();
    expect(first.productsCreated).toBe(99);
    expect(first.draftConfigsCreated).toBe(99);
    expect(first.draftConfigsSkipped).toBe(0);
    expect(first.errors).toEqual([]);

    const second = await importBundledCatalogue();
    expect(second.productsCreated).toBe(0);
    expect(second.productsSkipped).toBe(99);
    expect(second.draftConfigsCreated).toBe(0);
    expect(second.draftConfigsSkipped).toBe(99);
    expect(await listProducts(true)).toHaveLength(99);
    expect(await db.clinicalConfigs.count()).toBe(99);

    // First-run seeding is disabled under the test environment.
    expect(await seedBundledCatalogueOnFirstRun()).toBeNull();
  });

  it('upgrades legacy 0.25 mL placeholder increments on existing bundled products', async () => {
    await createProduct({
      medicationId: 'PARACETAMOL',
      brandName: 'Panadol Children Suspension 250mg/5ml',
      registrationNumber: 'MAL20086020XZ',
      formulation: 'ORAL_SUSPENSION',
      concentrationMg: 250,
      concentrationVolumeMl: 5,
      measurementIncrementMl: 0.25,
    });
    await importBundledCatalogue();
    const products = await listProducts(true);
    expect(products).toHaveLength(99);
    const panadol = products.find((item) => item.registrationNumber === 'MAL20086020XZ')!;
    expect(panadol.measurementIncrementMl).toBe(0.01);
    const configs = await db.clinicalConfigs.toArray();
    expect(configs).toHaveLength(99);
    const panadolConfigs = configs.filter((config) => config.productId === panadol.id);
    expect(panadolConfigs).toHaveLength(1);
    expect(panadolConfigs[0].measurementIncrementMl).toBe(0.01);
  });
});
