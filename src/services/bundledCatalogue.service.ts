import bundledCatalogueJson from '../../catalogues/ubat_kanak_kanak_malaysia.json';
import {
  listProducts,
  updateProduct,
} from '@/database/repositories/products.repo';
import {
  importCatalogue,
  parseCatalogueText,
  type CatalogueImportResult,
  type CataloguePreview,
} from './catalogue.service';

const BUNDLED_CATALOGUE_REVISION_KEY = 'childcare.bundledCatalogueRevision';
const BUNDLED_CATALOGUE_TEXT = JSON.stringify(bundledCatalogueJson);

function hashText(text: string): string {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    hash ^= text.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }
  return `${(hash >>> 0).toString(16)}-${text.length}`;
}

const BUNDLED_CATALOGUE_REVISION = hashText(BUNDLED_CATALOGUE_TEXT);

// The original bundled catalogue used a 0.25 ml placeholder increment. When a newer
// bundle ships a different placeholder (0.01 ml), update only existing products that
// still carry the old placeholder and match the bundled MAL number.
const LEGACY_PLACEHOLDER_INCREMENT_ML = 0.25;

export function getBundledCataloguePreview(): CataloguePreview {
  return parseCatalogueText(BUNDLED_CATALOGUE_TEXT);
}

async function syncLegacyPlaceholderIncrements(preview: CataloguePreview): Promise<void> {
  const existing = await listProducts(true);
  const byRegistration = new Map<string, (typeof existing)[number]>();
  for (const product of existing) {
    if (product.registrationNumber) {
      byRegistration.set(product.registrationNumber.trim().toUpperCase(), product);
    }
  }
  for (const input of preview.catalogue.products) {
    const registration = input.registrationNumber?.trim().toUpperCase();
    if (!registration) continue;
    const product = byRegistration.get(registration);
    if (
      product &&
      product.measurementIncrementMl === LEGACY_PLACEHOLDER_INCREMENT_ML &&
      input.measurementIncrementMl !== product.measurementIncrementMl
    ) {
      await updateProduct(product.id, { measurementIncrementMl: input.measurementIncrementMl });
    }
  }
}

/**
 * Imports the bundled Malaysian oral-liquid product catalogue together with its
 * curated DRAFT-only configuration(s). Safe to call repeatedly: existing products
 * and identical draft configurations are skipped and reused.
 */
export async function importBundledCatalogue(): Promise<CatalogueImportResult> {
  const preview = getBundledCataloguePreview();
  await syncLegacyPlaceholderIncrements(preview);
  return importCatalogue(preview.catalogue);
}

/**
 * Imports the bundled catalogue whenever its content revision changes (first run
 * and after catalogue updates). Products and DRAFT configurations that were
 * already imported are skipped. Never creates child records, dosing rules beyond
 * the bundled curated DRAFT entries, verified configurations or ACTIVE configs.
 */
export async function seedBundledCatalogueOnFirstRun(): Promise<CatalogueImportResult | null> {
  if (import.meta.env.MODE === 'test') return null;
  try {
    if (window.localStorage.getItem(BUNDLED_CATALOGUE_REVISION_KEY) === BUNDLED_CATALOGUE_REVISION) {
      return null;
    }
    const result = await importBundledCatalogue();
    window.localStorage.setItem(BUNDLED_CATALOGUE_REVISION_KEY, BUNDLED_CATALOGUE_REVISION);
    return result;
  } catch {
    // Seeding is best-effort; the user can still import the catalogue manually.
    return null;
  }
}
