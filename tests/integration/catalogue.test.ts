import { beforeEach, describe, expect, it } from 'vitest';

import { db } from '@/database/db';
import { getActiveConfigForProduct } from '@/database/repositories/clinicalConfig.repo';
import { listProducts } from '@/database/repositories/products.repo';
import {
  CATALOGUE_FORMAT,
  CATALOGUE_VERSION,
  catalogueTemplate,
  importCatalogue,
  parseCatalogueText,
} from '@/services/catalogue.service';
import { clearAllData } from '@/services/backup.service';

beforeEach(async () => {
  await clearAllData();
});

function makeCatalogue(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    format: CATALOGUE_FORMAT,
    version: CATALOGUE_VERSION,
    notes: 'SYNTHETIC_TEST_ONLY catalogue for tests',
    products: [
      {
        medicationId: 'PARACETAMOL',
        brandName: 'Catalogue Synthetic A',
        registrationNumber: 'MAL_SYNTHETIC_TEST_001',
        formulation: 'ORAL_SUSPENSION',
        concentrationMg: 120,
        concentrationVolumeMl: 5,
        measurementIncrementMl: 0.25,
      },
      {
        medicationId: 'IBUPROFEN',
        brandName: 'Catalogue Synthetic B',
        formulation: 'ORAL_SUSPENSION',
        concentrationMg: 100,
        concentrationVolumeMl: 5,
        measurementIncrementMl: 0.25,
      },
    ],
    draftConfigs: [
      {
        productIndex: 0,
        doseRule: { type: 'FIXED', doseMg: 5 },
        minimumAgeMonths: 3,
        maximumAgeMonths: 144,
        maximumSingleDoseMg: 10,
        maximumDailyDoseMg: 20,
        cumulativeWindow: 'ROLLING_24H',
        minimumIntervalHours: 6,
        maximumAdministrationsPerDay: 2,
        contraindications: [{ code: 'liver_disease', label: 'Liver disease', severity: 'BLOCK' }],
        clinicalReference: 'SYNTHETIC_TEST_ONLY catalogue reference',
        referenceVersion: 'test-1',
      },
    ],
    ...overrides,
  };
}

describe('product catalogue JSON import', () => {
  it('parses a catalogue and imports products with DRAFT-only configurations', async () => {
    const preview = parseCatalogueText(JSON.stringify(makeCatalogue()));
    expect(preview.summary).toEqual({ products: 2, draftConfigs: 1 });
    expect(preview.catalogue.notes).toContain('SYNTHETIC_TEST_ONLY');

    const result = await importCatalogue(preview.catalogue);
    expect(result.productsCreated).toBe(2);
    expect(result.productsSkipped).toBe(0);
    expect(result.draftConfigsCreated).toBe(1);
    expect(result.errors).toEqual([]);

    const products = await listProducts(true);
    expect(products).toHaveLength(2);
    const paracetamol = products.find((product) => product.medicationId === 'PARACETAMOL');
    expect(paracetamol?.registrationNumber).toBe('MAL_SYNTHETIC_TEST_001');

    const configs = await db.clinicalConfigs.toArray();
    expect(configs).toHaveLength(1);
    expect(configs[0].status).toBe('DRAFT');
    expect(configs[0].verifiedBy).toBeUndefined();
    expect(configs[0].version).toBe('1.0.0');
    expect(configs[0].productId).toBe(paracetamol?.id);
    expect(configs[0].concentrationMg).toBe(120);
    expect(configs[0].doseRule).toEqual({ type: 'FIXED', doseMg: 5 });

    // Nothing imported can calculate: no product has an ACTIVE configuration.
    expect(await getActiveConfigForProduct(paracetamol!.id)).toBeUndefined();
  });

  it('skips existing duplicate products and identical draft configurations, but creates a new draft when the configuration changes', async () => {
    const first = parseCatalogueText(JSON.stringify(makeCatalogue()));
    await importCatalogue(first.catalogue);

    const second = await importCatalogue(parseCatalogueText(JSON.stringify(makeCatalogue())).catalogue);
    expect(second.productsCreated).toBe(0);
    expect(second.productsSkipped).toBe(2);
    expect(second.draftConfigsCreated).toBe(0);
    expect(second.draftConfigsSkipped).toBe(1);
    expect(second.errors).toEqual([]);
    expect(await listProducts(true)).toHaveLength(2);
    expect(await db.clinicalConfigs.count()).toBe(1);

    const changed = makeCatalogue();
    changed.draftConfigs = [
      {
        ...(makeCatalogue().draftConfigs as Record<string, unknown>[])[0],
        doseRule: { type: 'FIXED', doseMg: 6 },
        referenceVersion: 'test-2',
      },
    ];
    const third = await importCatalogue(parseCatalogueText(JSON.stringify(changed)).catalogue);
    expect(third.productsCreated).toBe(0);
    expect(third.productsSkipped).toBe(2);
    expect(third.draftConfigsCreated).toBe(1);
    expect(third.draftConfigsSkipped).toBe(0);
    expect(third.errors).toEqual([]);

    // The older DRAFT from the same clinical reference is replaced by the new version;
    // no duplicate unverified drafts remain.
    const configs = await db.clinicalConfigs.toArray();
    expect(configs).toHaveLength(1);
    expect(configs[0].status).toBe('DRAFT');
    expect(configs[0].version).toBe('1.1.0');
    expect(configs[0].doseRule).toEqual({ type: 'FIXED', doseMg: 6 });
    expect(configs[0].referenceVersion).toBe('test-2');
  });

  it('rejects malformed, wrong-format, unsupported-version and invalid-index catalogues', () => {
    expect(() => parseCatalogueText('')).toThrow(/empty/i);
    expect(() => parseCatalogueText('{bad json')).toThrow(/valid JSON/i);
    expect(() => parseCatalogueText('[]')).toThrow(/expected format/i);
    expect(() =>
      parseCatalogueText(JSON.stringify(makeCatalogue({ format: 'something-else' }))),
    ).toThrow(/format/i);
    expect(() =>
      parseCatalogueText(JSON.stringify(makeCatalogue({ version: 99 }))),
    ).toThrow(/Unsupported catalogue version/i);
    expect(() =>
      parseCatalogueText(JSON.stringify(makeCatalogue({ products: [] }))),
    ).toThrow(/invalid/i);
    expect(() =>
      parseCatalogueText(
        JSON.stringify(
          makeCatalogue({
            draftConfigs: [{ ...(makeCatalogue().draftConfigs as Record<string, unknown>[])[0], productIndex: 5 }],
          }),
        ),
      ),
    ).toThrow(/productIndex 5/i);
    expect(() => parseCatalogueText('x'.repeat(1024 * 1024 + 1))).toThrow(/1 MB/i);
  });

  it('collects product and draft configuration validation errors without importing invalid rules', async () => {
    const catalogue = parseCatalogueText(
      JSON.stringify(
        makeCatalogue({
          products: [
            (makeCatalogue().products as Record<string, unknown>[])[0],
            {
              medicationId: 'IBUPROFEN',
              brandName: 'Invalid concentration product',
              formulation: 'ORAL_SUSPENSION',
              concentrationMg: 0,
              concentrationVolumeMl: 5,
              measurementIncrementMl: 0.25,
            },
          ],
          draftConfigs: [
            {
              ...(makeCatalogue().draftConfigs as Record<string, unknown>[])[0],
              productIndex: 0,
              doseRule: {
                type: 'WEIGHT_BAND',
                bands: [
                  { minWeightKg: 10, maxWeightKg: 16, doseMg: 100 },
                  { minWeightKg: 15, maxWeightKg: 20, doseMg: 150 },
                ],
              },
            },
            {
              ...(makeCatalogue().draftConfigs as Record<string, unknown>[])[0],
              productIndex: 1,
            },
          ],
        }),
      ),
    );

    const result = await importCatalogue(catalogue.catalogue);
    expect(result.productsCreated).toBe(1);
    expect(result.draftConfigsCreated).toBe(0);
    expect(result.errors.length).toBe(3);
    expect(result.errors.some((message) => /Product #2/.test(message))).toBe(true);
    expect(result.errors.some((message) => /Draft configuration #1/.test(message) && /overlap/i.test(message))).toBe(true);
    expect(result.errors.some((message) => /Draft configuration #2/.test(message) && /could not be imported/i.test(message))).toBe(true);
    expect(await listProducts(true)).toHaveLength(1);
    expect(await db.clinicalConfigs.count()).toBe(0);
  });

  it('provides a template whose structure parses as a catalogue envelope', () => {
    const parsedJson = JSON.parse(catalogueTemplate()) as Record<string, unknown>;
    expect(parsedJson.format).toBe(CATALOGUE_FORMAT);
    expect(parsedJson.version).toBe(CATALOGUE_VERSION);
    expect(Array.isArray(parsedJson.products)).toBe(true);
    expect(parsedJson.notes).toMatch(/DRAFT/i);
  });
});
