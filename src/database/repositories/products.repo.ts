import { db } from '@/database/db';
import {
  CANONICAL_INGREDIENTS,
  FORMULATIONS,
  MEDICATION_LABELS,
  type CanonicalIngredient,
  type Formulation,
  type MedicationProduct,
} from '@/types/domain';
import { AppError } from '@/utils/errors';
import { newId, nowIso } from '@/utils/ids';
import { recordAudit } from './audit.repo';

export interface ProductInput {
  medicationId: CanonicalIngredient;
  brandName?: string;
  registrationNumber?: string;
  formulation: Formulation;
  concentrationMg: number;
  concentrationVolumeMl: number;
  measurementIncrementMl: number;
}

function validateProduct(input: ProductInput): void {
  if (!CANONICAL_INGREDIENTS.includes(input.medicationId)) {
    throw new AppError('VALIDATION', 'Medication must be paracetamol, ibuprofen or cetirizine.');
  }
  if (!FORMULATIONS.includes(input.formulation)) {
    throw new AppError('VALIDATION', 'Formulation selection is invalid.');
  }
  if (!Number.isFinite(input.concentrationMg) || input.concentrationMg <= 0) {
    throw new AppError('VALIDATION', 'Concentration (mg) must be a positive number.');
  }
  if (!Number.isFinite(input.concentrationVolumeMl) || input.concentrationVolumeMl <= 0) {
    throw new AppError('VALIDATION', 'Concentration volume (ml) must be a positive number.');
  }
  if (
    !Number.isFinite(input.measurementIncrementMl) ||
    input.measurementIncrementMl <= 0
  ) {
    throw new AppError('VALIDATION', 'Measurement increment (ml) must be a positive number.');
  }
}

export async function listProducts(includeArchived = false): Promise<MedicationProduct[]> {
  const products = await db.medicationProducts.toArray();
  return products
    .filter((product) => includeArchived || !product.archived)
    .sort(
      (a, b) =>
        a.medicationId.localeCompare(b.medicationId) ||
        (a.brandName ?? '').localeCompare(b.brandName ?? ''),
    );
}

export async function getProduct(id: string): Promise<MedicationProduct> {
  const product = await db.medicationProducts.get(id);
  if (!product) throw new AppError('PRODUCT_NOT_FOUND', 'Medication product could not be found.');
  return product;
}

export async function createProduct(input: ProductInput): Promise<MedicationProduct> {
  validateProduct(input);
  const timestamp = nowIso();
  const product: MedicationProduct = {
    id: newId('product'),
    medicationId: input.medicationId,
    activeIngredient: input.medicationId,
    brandName: input.brandName?.trim() || undefined,
    registrationNumber: input.registrationNumber?.trim() || undefined,
    formulation: input.formulation,
    concentrationMg: input.concentrationMg,
    concentrationVolumeMl: input.concentrationVolumeMl,
    measurementIncrementMl: input.measurementIncrementMl,
    archived: false,
    createdAt: timestamp,
    updatedAt: timestamp,
  };
  await db.transaction('rw', db.medicationProducts, db.auditEvents, async () => {
    await db.medicationProducts.add(product);
    await recordAudit({
      entityType: 'medicationProduct',
      entityId: product.id,
      action: 'CREATE',
      newValue: {
        medicationId: product.medicationId,
        brandName: product.brandName,
        registrationNumber: product.registrationNumber,
        formulation: product.formulation,
        concentrationMg: product.concentrationMg,
        concentrationVolumeMl: product.concentrationVolumeMl,
        measurementIncrementMl: product.measurementIncrementMl,
      },
    });
  });
  return product;
}

export async function updateProduct(
  id: string,
  patch: Partial<Omit<ProductInput, 'medicationId'>>,
): Promise<MedicationProduct> {
  return db.transaction('rw', db.medicationProducts, db.auditEvents, async () => {
    const existing = await db.medicationProducts.get(id);
    if (!existing) throw new AppError('PRODUCT_NOT_FOUND', 'Medication product could not be found.');
    const merged: ProductInput = {
      medicationId: existing.medicationId,
      brandName: patch.brandName !== undefined ? patch.brandName : existing.brandName,
      registrationNumber:
        patch.registrationNumber !== undefined
          ? patch.registrationNumber
          : existing.registrationNumber,
      formulation: patch.formulation ?? existing.formulation,
      concentrationMg: patch.concentrationMg ?? existing.concentrationMg,
      concentrationVolumeMl: patch.concentrationVolumeMl ?? existing.concentrationVolumeMl,
      measurementIncrementMl: patch.measurementIncrementMl ?? existing.measurementIncrementMl,
    };
    validateProduct(merged);
    const updated: MedicationProduct = {
      ...existing,
      ...merged,
      brandName: merged.brandName?.trim() || undefined,
      registrationNumber: merged.registrationNumber?.trim() || undefined,
      updatedAt: nowIso(),
    };
    await db.medicationProducts.put(updated);
    await recordAudit({
      entityType: 'medicationProduct',
      entityId: id,
      action: 'UPDATE',
      previousValue: {
        brandName: existing.brandName,
        registrationNumber: existing.registrationNumber,
        formulation: existing.formulation,
        concentrationMg: existing.concentrationMg,
        concentrationVolumeMl: existing.concentrationVolumeMl,
        measurementIncrementMl: existing.measurementIncrementMl,
      },
      newValue: {
        brandName: updated.brandName,
        registrationNumber: updated.registrationNumber,
        formulation: updated.formulation,
        concentrationMg: updated.concentrationMg,
        concentrationVolumeMl: updated.concentrationVolumeMl,
        measurementIncrementMl: updated.measurementIncrementMl,
      },
    });
    return updated;
  });
}

export async function archiveProduct(id: string): Promise<MedicationProduct> {
  return db.transaction('rw', db.medicationProducts, db.auditEvents, async () => {
    const existing = await db.medicationProducts.get(id);
    if (!existing) throw new AppError('PRODUCT_NOT_FOUND', 'Medication product could not be found.');
    if (existing.archived) return existing;
    const updated: MedicationProduct = { ...existing, archived: true, updatedAt: nowIso() };
    await db.medicationProducts.put(updated);
    await recordAudit({
      entityType: 'medicationProduct',
      entityId: id,
      action: 'ARCHIVE',
      previousValue: { archived: false },
      newValue: { archived: true },
    });
    return updated;
  });
}

export function productDisplayName(
  product: Pick<MedicationProduct, 'brandName' | 'medicationId'>,
): string {
  return product.brandName?.trim()
    ? `${product.brandName.trim()} (${MEDICATION_LABELS[product.medicationId]})`
    : `${MEDICATION_LABELS[product.medicationId]} product`;
}
