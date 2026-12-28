import { z } from 'zod';

import {
  createDraftConfig,
  deleteDraftConfig,
  getConfigsByProduct,
  type ClinicalConfigDraftInput,
} from '@/database/repositories/clinicalConfig.repo';
import { createProduct, listProducts, type ProductInput } from '@/database/repositories/products.repo';
import {
  CANONICAL_INGREDIENTS,
  FORMULATIONS,
  type ClinicalMedicationConfig,
  type DoseRule,
  type MedicationProduct,
} from '@/types/domain';
import { AppError } from '@/utils/errors';

export const CATALOGUE_FORMAT = 'childcare-product-catalogue';
export const CATALOGUE_VERSION = 1;
export const MAX_CATALOGUE_BYTES = 1024 * 1024; // 1 MB

const doseRuleSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('MG_PER_KG'), doseMgPerKg: z.number() }),
  z.object({
    type: z.literal('WEIGHT_BAND'),
    bands: z.array(
      z.object({
        minWeightKg: z.number(),
        maxWeightKg: z.number(),
        doseMg: z.number(),
      }),
    ),
  }),
  z.object({
    type: z.literal('AGE_BAND'),
    bands: z.array(
      z.object({
        minAgeMonths: z.number(),
        maxAgeMonths: z.number(),
        doseMg: z.number(),
      }),
    ),
  }),
  z.object({ type: z.literal('FIXED'), doseMg: z.number() }),
  z.object({ type: z.literal('PRESCRIBED_ONLY') }),
]);

const productSchema = z.object({
  medicationId: z.enum(CANONICAL_INGREDIENTS),
  brandName: z.string().optional(),
  registrationNumber: z.string().optional(),
  formulation: z.enum(FORMULATIONS),
  concentrationMg: z.number(),
  concentrationVolumeMl: z.number(),
  measurementIncrementMl: z.number(),
});

const contraindicationSchema = z.object({
  code: z.string(),
  label: z.string(),
  severity: z.enum(['BLOCK', 'WARN']),
});

const draftConfigSchema = z.object({
  productIndex: z.number().int().min(0),
  doseRule: doseRuleSchema,
  allowWeightBasedDosing: z.boolean().optional(),
  minimumAgeMonths: z.number().optional(),
  maximumAgeMonths: z.number().optional(),
  minimumWeightKg: z.number().optional(),
  maximumWeightKg: z.number().optional(),
  maximumSingleDoseMg: z.number().optional(),
  maximumSingleDoseMgPerKg: z.number().optional(),
  maximumDailyDoseMg: z.number().optional(),
  maximumDailyDoseMgPerKg: z.number().optional(),
  cumulativeWindow: z.enum(['ROLLING_24H', 'CALENDAR_DAY']),
  minimumIntervalHours: z.number().optional(),
  maximumAdministrationsPerDay: z.number().optional(),
  contraindications: z.array(contraindicationSchema),
  clinicalReference: z.string(),
  referenceVersion: z.string(),
  referenceNotes: z.string().optional(),
});

const catalogueSchema = z.object({
  format: z.string(),
  version: z.number().int(),
  notes: z.string().optional(),
  products: z.array(productSchema).min(1),
  draftConfigs: z.array(draftConfigSchema).optional(),
});

export interface CatalogueDraftConfigInput extends ClinicalConfigDraftInput {
  productIndex: number;
}

export interface ParsedCatalogue {
  notes?: string;
  products: ProductInput[];
  draftConfigs: CatalogueDraftConfigInput[];
}

export interface CataloguePreview {
  catalogue: ParsedCatalogue;
  summary: { products: number; draftConfigs: number };
}

export function parseCatalogueText(text: string): CataloguePreview {
  const bytes = new TextEncoder().encode(text).length;
  if (bytes > MAX_CATALOGUE_BYTES) {
    throw new AppError('CATALOGUE_TOO_LARGE', 'Catalogue file is larger than the 1 MB limit.');
  }
  if (!text.trim()) {
    throw new AppError('CATALOGUE_INVALID_JSON', 'Catalogue file is empty.');
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new AppError('CATALOGUE_INVALID_JSON', 'Catalogue file is not valid JSON.');
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new AppError(
      'CATALOGUE_INVALID_FORMAT',
      'Catalogue file does not match the expected format.',
    );
  }
  const record = raw as Record<string, unknown>;
  if (record.format !== CATALOGUE_FORMAT) {
    throw new AppError(
      'CATALOGUE_INVALID_FORMAT',
      `Not a product catalogue file. Expected format "${CATALOGUE_FORMAT}".`,
    );
  }
  if (record.version !== CATALOGUE_VERSION) {
    throw new AppError(
      'CATALOGUE_UNSUPPORTED_VERSION',
      `Unsupported catalogue version ${String(record.version)}. This application supports version ${CATALOGUE_VERSION}.`,
    );
  }

  let parsed: z.infer<typeof catalogueSchema>;
  try {
    parsed = catalogueSchema.parse(raw);
  } catch {
    throw new AppError(
      'CATALOGUE_INVALID_FORMAT',
      'Catalogue file format or data types are invalid. No products were imported.',
    );
  }

  const products: ProductInput[] = parsed.products;
  const draftConfigs: CatalogueDraftConfigInput[] = (parsed.draftConfigs ?? []).map((item) => ({
    ...item,
    clinicalReference: item.clinicalReference.trim(),
    referenceVersion: item.referenceVersion.trim(),
    referenceNotes: item.referenceNotes?.trim() || undefined,
  }));

  const invalidIndex = draftConfigs.findIndex((item) => item.productIndex >= products.length);
  if (invalidIndex >= 0) {
    throw new AppError(
      'CATALOGUE_INVALID_FORMAT',
      `Draft configuration #${invalidIndex + 1} refers to productIndex ${
        draftConfigs[invalidIndex].productIndex
      }, which does not exist in this file.`,
    );
  }

  return {
    catalogue: { notes: parsed.notes, products, draftConfigs },
    summary: { products: products.length, draftConfigs: draftConfigs.length },
  };
}

export function catalogueTemplate(): string {
  return `${JSON.stringify(
    {
      format: CATALOGUE_FORMAT,
      version: CATALOGUE_VERSION,
      notes:
        'Fill products with exact details copied from the product carton/leaflet and verify against the official NPRA/KKM record. draftConfigs are optional and are always imported as DRAFT; verify and activate each one in the app before any calculation is possible.',
      products: [
        {
          medicationId: 'PARACETAMOL',
          brandName: '',
          registrationNumber: '',
          formulation: 'ORAL_SUSPENSION',
          concentrationMg: 0,
          concentrationVolumeMl: 0,
          measurementIncrementMl: 0,
        },
      ],
      draftConfigs: [],
    },
    null,
    2,
  )}\n`;
}

function productKey(input: ProductInput): string {
  const registration = input.registrationNumber?.trim().toLowerCase();
  if (registration) return `reg:${registration}`;
  return [
    'key',
    input.medicationId,
    input.formulation,
    input.brandName?.trim().toLowerCase() ?? '',
    input.concentrationMg,
    input.concentrationVolumeMl,
    input.measurementIncrementMl,
  ].join('|');
}

function existingProductKey(product: MedicationProduct): string {
  return productKey({
    medicationId: product.medicationId,
    brandName: product.brandName,
    registrationNumber: product.registrationNumber,
    formulation: product.formulation,
    concentrationMg: product.concentrationMg,
    concentrationVolumeMl: product.concentrationVolumeMl,
    measurementIncrementMl: product.measurementIncrementMl,
  });
}


function normalizeDoseRule(rule: DoseRule): unknown {
  switch (rule.type) {
    case 'MG_PER_KG':
      return { type: rule.type, doseMgPerKg: rule.doseMgPerKg };
    case 'FIXED':
      return { type: rule.type, doseMg: rule.doseMg };
    case 'WEIGHT_BAND':
      return {
        type: rule.type,
        bands: rule.bands.map((band) => ({
          minWeightKg: band.minWeightKg,
          maxWeightKg: band.maxWeightKg,
          doseMg: band.doseMg,
        })),
      };
    case 'AGE_BAND':
      return {
        type: rule.type,
        bands: rule.bands.map((band) => ({
          minAgeMonths: band.minAgeMonths,
          maxAgeMonths: band.maxAgeMonths,
          doseMg: band.doseMg,
        })),
      };
    case 'PRESCRIBED_ONLY':
      return { type: rule.type };
  }
}

function configSignature(input: ClinicalConfigDraftInput): string {
  return JSON.stringify({
    doseRule: normalizeDoseRule(input.doseRule),
    allowWeightBasedDosing: input.allowWeightBasedDosing ?? null,
    minimumAgeMonths: input.minimumAgeMonths ?? null,
    maximumAgeMonths: input.maximumAgeMonths ?? null,
    minimumWeightKg: input.minimumWeightKg ?? null,
    maximumWeightKg: input.maximumWeightKg ?? null,
    maximumSingleDoseMg: input.maximumSingleDoseMg ?? null,
    maximumSingleDoseMgPerKg: input.maximumSingleDoseMgPerKg ?? null,
    maximumDailyDoseMg: input.maximumDailyDoseMg ?? null,
    maximumDailyDoseMgPerKg: input.maximumDailyDoseMgPerKg ?? null,
    cumulativeWindow: input.cumulativeWindow,
    minimumIntervalHours: input.minimumIntervalHours ?? null,
    maximumAdministrationsPerDay: input.maximumAdministrationsPerDay ?? null,
    contraindications: input.contraindications.map((item) => ({
      code: item.code,
      label: item.label,
      severity: item.severity,
    })),
    clinicalReference: input.clinicalReference,
    referenceVersion: input.referenceVersion,
    referenceNotes: input.referenceNotes ?? null,
  });
}

function existingAsDraftInput(config: ClinicalMedicationConfig): ClinicalConfigDraftInput {
  return {
    doseRule: config.doseRule,
    allowWeightBasedDosing: config.allowWeightBasedDosing,
    minimumAgeMonths: config.minimumAgeMonths,
    maximumAgeMonths: config.maximumAgeMonths,
    minimumWeightKg: config.minimumWeightKg,
    maximumWeightKg: config.maximumWeightKg,
    maximumSingleDoseMg: config.maximumSingleDoseMg,
    maximumSingleDoseMgPerKg: config.maximumSingleDoseMgPerKg,
    maximumDailyDoseMg: config.maximumDailyDoseMg,
    maximumDailyDoseMgPerKg: config.maximumDailyDoseMgPerKg,
    cumulativeWindow: config.cumulativeWindow,
    minimumIntervalHours: config.minimumIntervalHours,
    maximumAdministrationsPerDay: config.maximumAdministrationsPerDay,
    contraindications: config.contraindications,
    clinicalReference: config.clinicalReference,
    referenceVersion: config.referenceVersion,
    referenceNotes: config.referenceNotes,
  };
}

export interface CatalogueImportResult {
  productsCreated: number;
  productsSkipped: number;
  draftConfigsCreated: number;
  draftConfigsSkipped: number;
  errors: string[];
  createdProducts: MedicationProduct[];
  createdConfigs: ClinicalMedicationConfig[];
}

/**
 * Imports products and optional DRAFT clinical configurations.
 * Configurations are always created as DRAFT (never ACTIVE, VERIFIED or RETIRED);
 * they must be verified and activated by the user in the app.
 */
export async function importCatalogue(catalogue: ParsedCatalogue): Promise<CatalogueImportResult> {
  const existing = await listProducts(true);
  const existingByKey = new Map<string, MedicationProduct>();
  for (const product of existing) existingByKey.set(existingProductKey(product), product);

  const result: CatalogueImportResult = {
    productsCreated: 0,
    productsSkipped: 0,
    draftConfigsCreated: 0,
    draftConfigsSkipped: 0,
    errors: [],
    createdProducts: [],
    createdConfigs: [],
  };
  const productIdByIndex: (string | undefined)[] = [];

  for (let index = 0; index < catalogue.products.length; index += 1) {
    const input = catalogue.products[index];
    const key = productKey(input);
    const duplicate = existingByKey.get(key);
    if (duplicate) {
      productIdByIndex[index] = duplicate.id;
      result.productsSkipped += 1;
      continue;
    }
    try {
      const created = await createProduct(input);
      existingByKey.set(key, created);
      productIdByIndex[index] = created.id;
      result.createdProducts.push(created);
      result.productsCreated += 1;
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown validation error';
      result.errors.push(
        `Product #${index + 1} (${input.brandName?.trim() || input.medicationId}): ${reason}`,
      );
      productIdByIndex[index] = undefined;
    }
  }

  for (let index = 0; index < catalogue.draftConfigs.length; index += 1) {
    const config = catalogue.draftConfigs[index];
    const productId = productIdByIndex[config.productIndex];
    if (!productId) {
      result.errors.push(
        `Draft configuration #${index + 1}: skipped because its product (index ${config.productIndex}) could not be imported.`,
      );
      continue;
    }
    const input: ClinicalConfigDraftInput = {
      doseRule: config.doseRule,
      allowWeightBasedDosing: config.allowWeightBasedDosing,
      minimumAgeMonths: config.minimumAgeMonths,
      maximumAgeMonths: config.maximumAgeMonths,
      minimumWeightKg: config.minimumWeightKg,
      maximumWeightKg: config.maximumWeightKg,
      maximumSingleDoseMg: config.maximumSingleDoseMg,
      maximumSingleDoseMgPerKg: config.maximumSingleDoseMgPerKg,
      maximumDailyDoseMg: config.maximumDailyDoseMg,
      maximumDailyDoseMgPerKg: config.maximumDailyDoseMgPerKg,
      cumulativeWindow: config.cumulativeWindow,
      minimumIntervalHours: config.minimumIntervalHours,
      maximumAdministrationsPerDay: config.maximumAdministrationsPerDay,
      contraindications: config.contraindications,
      clinicalReference: config.clinicalReference,
      referenceVersion: config.referenceVersion,
      referenceNotes: config.referenceNotes,
    };
    try {
      const existingConfigs = await getConfigsByProduct(productId);
      const signature = configSignature(input);
      const alreadyImported = existingConfigs.some(
        (existing) =>
          configSignature(existingAsDraftInput(existing)) === signature ||
          (existing.clinicalReference === input.clinicalReference &&
            existing.referenceVersion === input.referenceVersion),
      );
      if (alreadyImported) {
        result.draftConfigsSkipped += 1;
        continue;
      }
      const created = await createDraftConfig(productId, input);
      result.createdConfigs.push(created);
      result.draftConfigsCreated += 1;
      // A newer draft transcribed from the same clinical reference supersedes older
      // unverified DRAFTs from that reference (e.g. after a bundled catalogue correction).
      // VERIFIED/ACTIVE configurations are never touched.
      for (const existing of existingConfigs) {
        if (
          existing.status === 'DRAFT' &&
          existing.clinicalReference === input.clinicalReference &&
          existing.referenceVersion !== input.referenceVersion
        ) {
          try {
            await deleteDraftConfig(existing.id);
          } catch {
            // Keep the old draft if it is referenced by records or cannot be removed.
          }
        }
      }
    } catch (error) {
      const reason = error instanceof Error ? error.message : 'Unknown validation error';
      result.errors.push(`Draft configuration #${index + 1}: ${reason}`);
    }
  }

  return result;
}
